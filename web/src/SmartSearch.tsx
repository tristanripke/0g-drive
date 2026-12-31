// Phase 1 AI in the UI: drive-wide search, background indexing of files
// that have no search entry, and organize suggestions. Everything is
// computed on this device; the only chain writes are the (batched)
// folder-manifest updates the user approves.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { newerSearch, type DriveState, type DriveStore, type FileMeta, type SearchEntry } from '@0gdrive/core'
import {
  embedSearchQuery,
  embedTexts,
  indexFile,
  isPhone,
  needsContent,
  phoneMemoryWarning,
  setSmartSearchEnabled,
  smartSearchEnabled,
  subscribeModelStatus,
  prefetchPhotoModels,
  terminateAiWorker,
} from './ai/client'
import { outdatedSearch, rank, suggestMoves, type MoveSuggestion } from './ai/searchcore'
import { showMoved, type Change, type Queued } from './changes'
import { addPendingSearch, pendingSearch, prunePendingSearch, subscribePendingSearch } from './searchPending'
import { askConfirm } from './AskDialog'
import { t, tp } from './i18n'
import { modelErrorReason, SearchBox, type ModelStatus } from './SearchBox'
import type { ToastMsg } from './Toast'

export { SearchBox }

export interface FileHit {
  meta: FileMeta
  folder: string
  score: number
}

type BytesLoader = (meta: FileMeta) => Promise<Uint8Array>

interface Deps {
  drive: DriveState | null
  storeRef: React.MutableRefObject<DriveStore | null>
  currentPath: string
  loadBytes: BytesLoader
  reloadDrive: () => Promise<void>
  changesAdd?: (c: Change) => Queued
  showToast?: (msg: ToastMsg) => void
  log: (msg: string) => void
  setBusy: (msg: string | null) => void
  /** a drive opened with its recovery password: nothing can be saved */
  readOnly: boolean
  /** something else is using the network or the wallet (an upload, a preview, a change) */
  paused: boolean
}

const lastSegment = (path: string) => path.split('/').pop() ?? path

/** A file's search entry: its saved one, else one made on this device and not saved yet. */
function searchOf(meta: FileMeta): SearchEntry | undefined {
  const p = pendingSearch().get(meta.id)
  const made = p && p.name === meta.name ? p.entry : undefined
  return made && newerSearch(made, meta.search) ? made : meta.search
}

/** Every file in the drive (not the trash), with this device's unsaved search entries filled in. */
export function allFiles(drive: DriveState): { meta: FileMeta; folder: string }[] {
  const out: { meta: FileMeta; folder: string }[] = []
  for (const [path, folder] of drive.folders) {
    for (const meta of folder?.files ?? []) {
      const search = searchOf(meta)
      out.push({ meta: search === meta.search ? meta : { ...meta, search }, folder: path })
    }
  }
  return out
}

/** Indexed by name only, though its content is what search is for (couldn't be read or had no text). */
const nameOnly = (meta: FileMeta, e: SearchEntry) => !e.t && !e.c && needsContent(meta.name, meta.mime, meta.size)

/** Between background-indexed files, so the page stays responsive. */
const INDEX_GAP_MS = 400

export function useSmartDrive({ drive, storeRef, currentPath, loadBytes, reloadDrive, changesAdd, showToast, log, setBusy, readOnly, paused }: Deps) {
  const [enabled, setEnabled] = useState(smartSearchEnabled)
  const [model, setModel] = useState<ModelStatus>({ loading: false })
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FileHit[] | null>(null)
  /** the query `results` belong to (the box may already show a newer one) */
  const [resultsQuery, setResultsQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [suggestions, setSuggestions] = useState<MoveSuggestion<FileMeta>[] | null>(null)
  const [suggesting, setSuggesting] = useState(false)
  const searchSeq = useRef(0)
  /** bumped when this device's unsaved search entries change */
  const [pendingTick, setPendingTick] = useState(0)
  useEffect(() => subscribePendingSearch(() => setPendingTick((t) => t + 1)), [])

  useEffect(() => subscribeModelStatus(setModel), [])
  // a load failure, in Activity too: readable on phones, which show no tooltips
  const loggedModelErrorRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!model.error) {
      loggedModelErrorRef.current = undefined
      return
    }
    if (enabled && loggedModelErrorRef.current !== model.error) {
      loggedModelErrorRef.current = model.error
      log(t('search.modelsFailedLog', { reason: modelErrorReason(model.error) }))
    }
  }, [model.error, enabled, log])

  // start the one-time model download as soon as a drive is open
  const driveOpen = drive !== null
  // (the text model, then the photo models' files: downloaded, not loaded)
  useEffect(() => {
    if (enabled && driveOpen) prefetchPhotoModels()
  }, [enabled, driveOpen])

  const toggle = useCallback(async (on: boolean) => {
    if (on && isPhone() && !(await askConfirm({ title: t('search.turnOnTitle'), message: phoneMemoryWarning(), action: t('search.turnOnAction') }))) return
    setSmartSearchEnabled(on)
    setEnabled(on)
    if (!on) terminateAiWorker()
  }, [])

  // ─── Search ─────────────────────────────────────────────────────────

  const search = useCallback(
    async (text: string) => {
      const q = text.trim()
      const seq = ++searchSeq.current
      if (!q || !drive) {
        setResults(null)
        setSearching(false)
        return
      }
      const files = allFiles(drive)
      const hasPhotos = files.some((f) => f.meta.search?.c)
      setSearching(true)
      try {
        const vecs = enabled
          ? await embedSearchQuery(q, hasPhotos)
          : { vec: new Float32Array(0), clip: undefined }
        if (seq !== searchSeq.current) return // a newer query superseded this one
        const hits = rank({ text: q, vec: vecs.vec, clip: vecs.clip }, files, (f) => ({
          name: f.meta.name,
          search: enabled ? f.meta.search : f.meta.search && { v: 1, t: f.meta.search.t },
        }))
        setResults(hits.map((h) => ({ meta: h.item.meta, folder: h.item.folder, score: h.score })))
        setResultsQuery(q)
      } catch (err) {
        log(t('search.failedLog', { message: (err as Error).message }))
      } finally {
        if (seq === searchSeq.current) setSearching(false)
      }
    },
    [drive, enabled, log]
  )

  // debounce typing; results read as "searching" until the new query lands
  useEffect(() => {
    const trimmed = query.trim()
    if (!trimmed) {
      setResults(null)
      setSearching(false)
      return
    }
    setSearching((prev) => (prev ? prev : true))
    const timer = setTimeout(() => void search(query), 350)
    return () => clearTimeout(timer)
  }, [query, search])

  const clearSearch = useCallback(() => {
    setQuery('')
    setResults(null)
  }, [])

  // ─── Background indexing ────────────────────────────────────────────
  //
  // Files with no search entry anywhere in the drive (uploaded with smart
  // search off, before the models were ready, or from another device) are
  // indexed here one at a time while nothing else runs. The entries are
  // kept on this device (searchPending.ts) and search uses them at once;
  // they're saved with the next change the user approves, or with Save.

  // what the drive as loaded already has drops out
  useEffect(() => {
    if (drive) prunePendingSearch(drive)
  }, [drive])

  /** files that couldn't be indexed this visit (not retried until a drive change or reload) */
  const failed = useRef(new Set<string>())
  const prevDriveTreeRef = useRef<DriveState['tree'] | null>(null)
  useEffect(() => {
    const tree = drive?.tree ?? null
    if (prevDriveTreeRef.current !== null && prevDriveTreeRef.current !== tree) {
      failed.current.clear()
    }
    prevDriveTreeRef.current = tree
  }, [drive])
  const [indexing, setIndexing] = useState<string | null>(null)
  const [indexTick, setIndexTick] = useState(0)
  const modelsOk = !model.loading && !model.error
  const runIndexer = enabled && !readOnly && !paused && modelsOk && drive !== null

  useEffect(() => {
    if (!runIndexer || !drive || indexTick < 0) return
    const pending = pendingSearch()
    // no entry, or one made the old way from its text (v1: indexed again, D41)
    const next = allFiles(drive).find(
      (f) => (!f.meta.search || outdatedSearch(f.meta.search)) && !pending.has(f.meta.id) && !failed.current.has(f.meta.id)
    )
    if (!next) return
    let alive = true
    const timer = setTimeout(async () => {
      if (!alive) return
      const { meta, folder } = next
      setIndexing(meta.name)
      try {
        let blob = new Blob([])
        if (needsContent(meta.name, meta.mime, meta.size)) {
          try {
            const bytes = await loadBytes(meta)
            if (!alive) return
            blob = new Blob([bytes as unknown as BlobPart], { type: meta.mime })
          } catch {
            if (!alive) return
            // unreadable now: its name only, like an upload that couldn't be read
            blob = new Blob([])
          }
        }
        const entry = await indexFile(blob, meta.name, meta.mime, meta.thumb)
        if (!alive) return
        const id = folder === '' ? '' : drive.tree.idOf(folder)
        if (entry && id !== null) addPendingSearch(meta.id, { entry, name: meta.name, folder: id })
        else failed.current.add(meta.id)
      } catch {
        if (alive) failed.current.add(meta.id)
      } finally {
        if (alive) {
          setIndexing(null)
          setIndexTick((tk) => tk + 1)
        }
      }
    }, INDEX_GAP_MS)
    return () => {
      alive = false
      clearTimeout(timer)
      setIndexing(null)
    }
  }, [runIndexer, drive, indexTick, loadBytes])

  const index = useMemo(() => {
    const counts = { unsaved: 0, remaining: 0, nameOnly: 0, working: indexing }
    if (pendingTick < 0) return counts
    for (const folder of drive?.folders.values() ?? []) {
      for (const f of folder?.files ?? []) {
        const e = searchOf(f)
        if (e && e !== f.search) counts.unsaved++ // indexed on this device, not saved in the drive yet
        if ((!e || outdatedSearch(e)) && enabled && !failed.current.has(f.id)) counts.remaining++ // the indexer works through these
        if (e && nameOnly(f, e)) counts.nameOnly++
      }
    }
    return counts
  }, [drive, enabled, pendingTick, indexing])

  const [saving, setSaving] = useState(false)
  const saveIndex = useCallback(async () => {
    const store = storeRef.current
    if (!store) return
    const n = pendingSearch().size
    setSaving(true)
    setBusy(t('search.savingIndex'))
    log(tp('search.savingIndexFor', n))
    try {
      await store.saveSearchEntries()
      await reloadDrive()
      log(t('search.indexSaved'))
    } catch (err) {
      log(t('search.indexSaveFailed', { message: (err as Error).message }))
    } finally {
      setSaving(false)
      setBusy(null)
    }
  }, [storeRef, reloadDrive, log, setBusy])

  // ─── Organize suggestions ───────────────────────────────────────────

  const suggestSeq = useRef(0)

  const findSuggestions = useCallback(async () => {
    if (!drive) return
    const seq = ++suggestSeq.current
    setSuggesting(true)
    try {
      const paths = [...drive.folders.keys()]
      const named = paths.filter((p) => p !== '')
      const nameVecs = named.length ? await embedTexts(named.map(lastSegment)) : []
      if (seq !== suggestSeq.current) return
      const vecByPath = new Map<string, Float32Array>()
      for (let i = 0; i < named.length; i++) vecByPath.set(named[i], nameVecs[i])
      const filesByFolder = new Map<string, FileMeta[]>()
      for (const f of allFiles(drive)) {
        let list = filesByFolder.get(f.folder)
        if (!list) {
          list = []
          filesByFolder.set(f.folder, list)
        }
        list.push(f.meta)
      }
      const folders = paths.map((path) => ({
        path,
        files: filesByFolder.get(path) ?? [],
        nameVec: path === '' ? undefined : vecByPath.get(path),
      }))
      setSuggestions(suggestMoves(folders, currentPath, (m) => m))
    } catch (err) {
      if (seq === suggestSeq.current) {
        log(t('search.suggestionsFailed', { message: (err as Error).message }))
      }
    } finally {
      if (seq === suggestSeq.current) setSuggesting(false)
    }
  }, [drive, currentPath, log])

  // suggestions belong to one folder's state
  useEffect(() => {
    suggestSeq.current++
    if (currentPath !== undefined || drive !== undefined) setSuggestions(null)
  }, [currentPath, drive])

  const applySuggestions = useCallback(
    async (chosen: MoveSuggestion<FileMeta>[]) => {
      const store = storeRef.current
      if (!store || chosen.length === 0) return
      const byDest = new Map<string, FileMeta[]>()
      for (const c of chosen) {
        const list = byDest.get(c.to) ?? []
        list.push(c.item)
        byDest.set(c.to, list)
      }
      const from = currentPath
      setSuggestions(null)
      const movedText = tp('search.movedFileCount', chosen.length)
      log(tp('search.movingFileCount', chosen.length))
      if (changesAdd) {
        changesAdd({
          label: t('search.movingFiles'),
          shows: (d) => [...byDest.entries()].reduce((acc, [to, metas]) => showMoved(acc, from, metas, to), d),
          run: async () => {
            await store.moveRecords(from, chosen.map((c) => ({ id: c.item.id, to: c.to })))
            log(movedText)
          },
          failed: (err) => {
            log(t('search.moveFailed', { message: err.message }))
          },
        }).done.catch(() => undefined)
        showToast?.({ kind: 'confirm', text: movedText })
        return
      }
      setBusy(t('search.movingFiles'))
      try {
        await store.moveRecords(from, chosen.map((c) => ({ id: c.item.id, to: c.to })))
        await reloadDrive()
        log(movedText)
        showToast?.({ kind: 'confirm', text: movedText })
      } catch (err) {
        log(t('search.moveFailed', { message: (err as Error).message }))
      } finally {
        setBusy(null)
      }
    },
    [storeRef, currentPath, reloadDrive, changesAdd, showToast, log, setBusy]
  )

  return {
    enabled,
    toggle,
    model,
    query,
    setQuery,
    results,
    resultsQuery,
    searching,
    clearSearch,
    index,
    saving,
    saveIndex,
    suggestions,
    suggesting,
    findSuggestions,
    applySuggestions,
    dismissSuggestions: useCallback(() => setSuggestions(null), []),
    retryModels: () => prefetchPhotoModels(),
  }
}
