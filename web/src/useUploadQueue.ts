import { useCallback, useRef, useState } from 'react'
import {
  generateFileKey,
  hexToBytes,
  timed,
  uniqueName,
  wrapFileKey,
  type DriveState,
  type DriveStore,
  type FileMeta,
  type Standing,
} from '@0gdrive/core'
import {
  getModelStatus,
  indexFile,
  isPhoto,
  modelEta,
  modelsLoading,
  smartSearchEnabled,
  subscribeModelStatus,
} from './ai/client'
import type { DupChoice, DupItem } from './DriveModals'
import { useI18n, type MessageParams, type PlainMessageKey } from './i18n'
import type { IconName } from './icons'
import { makeThumbnail } from './Preview'
import type { NavView } from './Sidebar'
import type { QueueItem } from './UploadDrawer'
import { isShortfall, stoppedWords, storageRefusal, V2_RECORD_NETWORK } from './v2drive'
import type { WalletState } from './wallet'

export type RecordActivityFn = (
  entry:
    | {
        icon: IconName
        text: string
        itemName?: string
        itemFolder?: string
        failed?: boolean
        detail?: string
        action?: 'add-funds'
      }
    | {
        icon: IconName
        messageKey: PlainMessageKey
        messageParams?: MessageParams
        itemName: string
        itemFolder?: string
        failed?: boolean
        detail?: string
        action?: 'add-funds'
      }
) => void

export function useUploadQueue({
  wallet,
  masterKeyHex,
  readOnly,
  standing,
  view,
  currentPath,
  drive,
  storeRef,
  recordActivity,
  reloadDrive,
  refreshStanding,
  onClearDismissedNotice,
}: {
  wallet: WalletState | null
  masterKeyHex: string | null
  readOnly: boolean
  standing: Standing | null | undefined
  view: NavView
  currentPath: string
  drive: DriveState | null
  storeRef: React.MutableRefObject<DriveStore | null>
  recordActivity: RecordActivityFn
  reloadDrive: () => Promise<boolean>
  refreshStanding: (masterKey: Uint8Array) => void
  onClearDismissedNotice: () => void
}) {
  const { t } = useI18n()
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [drawerOpen, setDrawerOpen] = useState(true)
  const [dupAsk, setDupAsk] = useState<{ items: DupItem[]; taken: Set<string>; resolve: (c: DupChoice) => void } | null>(null)
  const [dupNames, setDupNames] = useState<string[]>([])
  const uploadChain = useRef<Promise<void>>(Promise.resolve())

  const uploadBatched = useCallback(
    async (store: DriveStore, path: string, items: QueueItem[], files: File[], replace: string[]) => {
      if (!wallet || !masterKeyHex) return
      const n = files.length
      const where = path === '' ? t('common.myDrive') : path
      const setItem = (i: number, patch: Partial<QueueItem>) =>
        setQueue((q) => q.map((x) => (x.id === items[i].id ? { ...x, ...patch } : x)))
      const setAll = (patch: Partial<QueueItem>, only?: (i: number) => boolean) =>
        setQueue((q) =>
          q.map((x) => {
            const i = items.findIndex((it) => it.id === x.id)
            return i >= 0 && (!only || only(i)) ? { ...x, ...patch } : x
          })
        )

      const prep: { fileKey: Uint8Array; wrappedKey: string; thumb?: string; mime: string; search: Promise<FileMeta['search']> }[] = []
      for (let i = 0; i < n; i++) {
        setItem(i, { state: 'uploading', percent: 0, phase: 'preparing', message: t('upload.state.preparing') })
        const file = files[i]
        const mime = file.type || 'application/octet-stream'
        const thumb = await makeThumbnail(file, mime, file.name)
        const fileKey = generateFileKey()
        prep.push({
          fileKey,
          wrappedKey: await wrapFileKey(hexToBytes(masterKeyHex), fileKey),
          thumb,
          mime,
          search: smartSearchEnabled() ? indexFile(file, file.name, mime, thumb) : Promise.resolve(undefined),
        })
      }

      let metas: FileMeta[] = []
      const ids = files.map(() => `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`)
      const timeout = (ms: number) => new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))
      const awaitSearches = async () => {
        if (!smartSearchEnabled()) return prep.map(() => undefined)
        const started = Date.now()
        const photos = files.some((f) => isPhoto(f.type))
        if (modelsLoading(photos)) {
          const unsub = subscribeModelStatus((st) => {
            if (!st.loading) return
            setAll({
              state: 'uploading',
              percent: undefined,
              message: t('upload.state.waitingModels'),
            })
          })
          const worthWaiting = () => {
            const st = getModelStatus()
            const elapsed = Date.now() - started
            if (!st.loading || st.error || elapsed > 180_000) return false
            const eta = modelEta(st)
            if (eta === undefined) return elapsed < 30_000
            return elapsed < 8_000 || eta <= 90
          }
          while (worthWaiting()) await timeout(1000)
          unsub()
          if (modelsLoading(photos)) return prep.map(() => undefined)
        }
        const left = Math.max(5_000, Math.min(15_000, 195_000 - (Date.now() - started)))
        return Promise.all(prep.map((p) => Promise.race([p.search, timeout(left)])))
      }

      try {
        const lastPct = new Int16Array(n).fill(-1)
        const lastPhase: string[] = new Array(n).fill('')
        const res = await store.backend.uploadFiles(
          files.map((file, i) => ({ data: file, encryption: { type: 'aes256' as const, key: prep[i].fileKey } })),
          {
            onItemProgress: (i, phase, f) => {
              const pct = Math.min(99, Math.round(f * 100))
              const mappedPhase = phase === 'hashing' ? 'hashing' : 'storing'
              if (lastPct[i] === pct && lastPhase[i] === mappedPhase) return
              lastPct[i] = pct
              lastPhase[i] = mappedPhase
              setItem(i, {
                percent: pct,
                phase: mappedPhase,
                message: mappedPhase === 'hashing' ? t('upload.state.hashing') : t('upload.state.storing'),
              })
            },
            finalize: async (refs) => {
              const searches = await timed('indexing', awaitSearches())
              metas = files.map((file, i) => ({
                id: ids[i],
                name: file.name,
                size: file.size,
                mime: prep[i].mime,
                uploadedAt: Date.now(),
                encryption: 'aes256',
                ...refs[i],
                wrappedKey: prep[i].wrappedKey,
                network: V2_RECORD_NETWORK,
                ...(prep[i].thumb ? { thumb: prep[i].thumb } : {}),
                ...(searches[i] ? { search: searches[i] } : {}),
              }))
              const records = await store.prepareFileRecords(path, metas, replace)
              return { records, extras: await store.searchSaveItems(records).catch(() => []) }
            },
            onItem: (i, phase, msg) => {
              if (i >= n) {
                if (phase === 'uploading' || phase === 'sealing') {
                  setAll({ state: 'registering', message: t('upload.state.registering'), percent: undefined })
                }
                return
              }
              if (phase === 'uploading') setItem(i, { state: 'uploading', phase: 'storing', message: t('upload.state.storing') })
              else if (phase === 'sealing') setItem(i, { state: 'sealing', message: t('upload.state.sealing'), percent: undefined })
              else if (phase === 'done') setItem(i, { state: 'registering', message: t('upload.state.registering'), percent: undefined })
              else if (phase === 'error') setItem(i, { state: 'error', message: msg ?? t('upload.state.failed') })
            },
          }
        )

        const okIdx = res.files.map((r, i) => (r.ok ? i : -1)).filter((i) => i >= 0)
        res.files.forEach((r, i) => {
          if (!r.ok) {
            const fundable = isShortfall(r.error)
            const msg = storageRefusal(r.error) ?? String(r.error)
            setItem(i, { state: 'error', message: msg, fundable, percent: undefined })
            recordActivity({
              icon: 'alert',
              failed: true,
              itemName: files[i].name,
              itemFolder: path,
              messageKey: fundable ? 'app.upload.failedFunds' : 'app.upload.failedReason',
              messageParams: fundable ? undefined : { message: msg },
              action: fundable ? 'add-funds' : undefined,
            })
          }
        })
        if (res.recordsStored) {
          setAll({ state: 'done', message: t('upload.state.uploaded'), percent: undefined }, (i) => okIdx.includes(i))
          for (const i of okIdx) {
            recordActivity({
              icon: 'check',
              itemName: files[i].name,
              itemFolder: path,
              messageKey: 'app.upload.uploadedTo',
              messageParams: { where },
            })
          }
        } else if (okIdx.length > 0) {
          setAll({ state: 'registering', message: t('upload.state.registering'), percent: undefined }, (i) => okIdx.includes(i))
          const stored = okIdx.map((i) => {
            const r = res.files[i]
            return r.ok ? { ...metas[i], ...r.ref } : metas[i]
          })
          await store.putFileRecords(path, stored, replace)
          setAll({ state: 'done', message: t('upload.state.uploaded'), percent: undefined }, (i) => okIdx.includes(i))
          for (const i of okIdx) {
            recordActivity({
              icon: 'check',
              itemName: files[i].name,
              itemFolder: path,
              messageKey: 'app.upload.uploadedTo',
              messageParams: { where },
            })
          }
        }
        await reloadDrive()
        refreshStanding(hexToBytes(masterKeyHex))
      } catch (err) {
        const fundable = isShortfall(err)
        const msg = storageRefusal(err) ?? (err as Error).message
        setAll({ state: 'error', message: msg, fundable, percent: undefined })
        recordActivity({
          icon: 'alert',
          failed: true,
          text: t('app.upload.failedLog', { message: msg }),
          action: fundable ? 'add-funds' : undefined,
        })
      }
    },
    [wallet, masterKeyHex, recordActivity, reloadDrive, refreshStanding, t]
  )

  const runUpload = useCallback(
    async (store: DriveStore, path: string, items: QueueItem[], files: File[], replace: string[]) => {
      if (!wallet || !masterKeyHex) return
      if (standing?.verdict === 'stop') {
        const ids = new Set(items.map((i) => i.id))
        const words = stoppedWords(standing)
        setQueue((q) =>
          q.map((x) =>
            ids.has(x.id)
              ? { ...x, state: 'error', message: words.title, fundable: words.fundable, percent: undefined }
              : x
          )
        )
        recordActivity({
          icon: 'alert',
          failed: true,
          text: t('app.upload.pausedLog', { title: words.title }),
          action: words.fundable ? 'add-funds' : undefined,
          detail: words.fundable ? undefined : words.detail,
        })
        onClearDismissedNotice()
        return
      }
      await uploadBatched(store, path, items, files, replace)
    },
    [wallet, masterKeyHex, uploadBatched, standing, recordActivity, onClearDismissedNotice, t]
  )

  const startUpload = useCallback(
    (files: File[], path: string, replace: string[]) => {
      const store = storeRef.current
      if (!wallet || !store || !masterKeyHex) return
      const items: QueueItem[] = files.map((f) => ({
        id: `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
        name: f.name,
        path,
        size: f.size,
        state: 'queued',
      }))
      setQueue((q) => [...q, ...items])
      setDrawerOpen(true)
      uploadChain.current = uploadChain.current
        .then(() => runUpload(store, path, items, files, replace))
        .catch((err) =>
          recordActivity({ icon: 'alert', failed: true, text: t('app.upload.failedLog', { message: (err as Error).message }) })
        )
    },
    [wallet, masterKeyHex, storeRef, runUpload, recordActivity, t]
  )

  const pickFilesForUpload = useCallback(
    async (fileList: FileList | File[]) => {
      const store = storeRef.current
      if (!wallet || !store || !masterKeyHex || readOnly || standing?.verdict === 'stop') return
      const path = view === 'drive' ? currentPath : ''
      const picked = Array.from(fileList)
      if (picked.length === 0) return

      const lower = (n: string) => n.toLowerCase()
      const existing = new Map((drive?.folders.get(path)?.files ?? []).map((f) => [lower(f.name), f]))
      const queuedNames = queue
        .filter((q) => q.path === path && q.state !== 'done' && q.state !== 'error')
        .map((q) => lower(q.name))
      const pendingNames = new Set(queuedNames)
      const clashing: number[] = []
      const free = new Set<string>()
      picked.forEach((f, i) => {
        const k = lower(f.name)
        if (existing.has(k) || pendingNames.has(k) || free.has(k)) clashing.push(i)
        else free.add(k)
      })
      let files = picked
      const replace: string[] = []
      if (clashing.length > 0) {
        const taken = new Set([...existing.keys(), ...pendingNames, ...free])
        const suggested = new Set<string>()
        const replacing = new Set<string>()
        const items: DupItem[] = clashing.map((i) => {
          const name = picked[i].name
          const k = lower(name)
          const suggestion = uniqueName(name, new Set([...taken, ...suggested]))
          suggested.add(lower(suggestion))
          const replaceable = existing.has(k) && !pendingNames.has(k) && !replacing.has(k)
          if (replaceable) replacing.add(k)
          return { name, suggestion, replaceable }
        })
        setDupNames(items.map((it) => it.suggestion))
        const choice = await new Promise<DupChoice>((resolve) => setDupAsk({ items, taken, resolve }))
        setDupAsk(null)
        if (choice.kind === 'cancel') return
        files = picked.filter((_, i) => !clashing.includes(i))
        if (choice.kind === 'keep' || choice.kind === 'replace') {
          clashing.forEach((i, j) => {
            const f = picked[i]
            const existingFile = existing.get(lower(f.name))
            if (choice.kind === 'replace' && items[j].replaceable && existingFile) {
              replace.push(existingFile.id)
              files.push(f)
            } else {
              files.push(new File([f], choice.names[j], { type: f.type, lastModified: f.lastModified }))
            }
          })
        }
        if (files.length === 0) return
      }

      startUpload(files, path, replace)
    },
    [wallet, masterKeyHex, readOnly, standing, view, currentPath, drive, queue, storeRef, startUpload]
  )

  const toggleDrawer = useCallback(() => setDrawerOpen((o) => !o), [])
  const clearQueue = useCallback(() => setQueue([]), [])
  const uploading = queue.some((q) => q.state !== 'done' && q.state !== 'error')

  return {
    queue,
    drawerOpen,
    toggleDrawer,
    clearQueue,
    uploading,
    dupAsk,
    dupNames,
    setDupNames,
    pickFilesForUpload,
  }
}
