// Drive grouping and suggested tag discovery hooks (D35, D37, D38).
// Runs on demand for Tags/TagPicker, offloading embedding-based grouping to ai.worker.ts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DriveCategories, DriveState, FileMeta } from '@0gdrive/core'
import {
  checkSuggestionsInWorker,
  discoverGroupsInWorker,
  embedTexts,
  groupFilesInWorker,
} from './ai/client'
import {
  groupFiles,
  topicPhrases,
  type CatFile,
  type Grouping,
  type TopicVecs,
} from './ai/categories'
import { groupable, nameFrom, PEOPLE, type DiscoverFile } from './ai/discover'
import { t } from './i18n'
import { allFiles } from './SmartSearch'
import { subscribePendingSearch } from './searchPending'

export interface DriveGrouping {
  grouping: Grouping | null
  /** every file in the drive, by id, with the folder it's in */
  files: Map<string, { meta: FileMeta; folder: string }>
  /** topics need the text model: false while it loads, or with smart search off */
  topics: boolean
  /** raw inputs used by worker-side background suggestion checks when grouping is deferred */
  categories: DriveCategories | null | undefined
  topicVecs: TopicVecs | null
  ownVecs: [string, Float32Array][] | null
}

const PENDING_REGROUP_MS = 2000

/** Strip heavy manifest fields (thumbs, rootHashes, wrappedKeys) before posting to the worker. */
function toCatFiles(files: Map<string, { meta: FileMeta; folder: string }>, includeSearch: boolean): CatFile[] {
  const out: CatFile[] = []
  for (const { meta } of files.values()) {
    out.push({
      id: meta.id,
      name: meta.name,
      mime: meta.mime,
      uploadedAt: meta.uploadedAt,
      search: includeSearch ? meta.search : undefined,
    })
  }
  return out
}

function toDiscoverFiles(files: Map<string, { meta: FileMeta; folder: string }>): DiscoverFile[] {
  const out: DiscoverFile[] = []
  for (const { meta } of files.values()) {
    out.push({
      id: meta.id,
      name: meta.name,
      uploadedAt: meta.uploadedAt,
      search: meta.search,
    })
  }
  return out
}

/**
 * The drive grouped: types always; topics and own categories by their
 * names once the text model is ready (smart search on); pins always.
 * When `active` is false (outside Tags view and tag picker), `groupFiles`
 * is skipped and deferred to demand or the AI worker.
 */
export function useCategories(
  drive: DriveState | null,
  smartOn: boolean,
  modelReady: boolean,
  active = true
): DriveGrouping | null {
  const [topicVecs, setTopicVecs] = useState<TopicVecs | null>(null)
  // vectors are made while the model is ready; once made they stay in use
  // (the status reads "loading" again while the photo models load)
  const canEmbed = smartOn && modelReady
  const ready = smartOn
  const [pendingTick, setPendingTick] = useState(0)
  // entries indexed on this device count before they're saved (allFiles): regroup as they come,
  // at most every PENDING_REGROUP_MS while a batch is indexed (growth compares every file pair) (D42)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = subscribePendingSearch(() => {
      timer ??= setTimeout(() => {
        timer = undefined
        setPendingTick((tk) => tk + 1)
      }, PENDING_REGROUP_MS)
    })
    return () => {
      off()
      clearTimeout(timer)
    }
  }, [])
  useEffect(() => {
    if (!canEmbed || topicVecs) return
    let alive = true
    embedTexts(topicPhrases()).then((v) => alive && setTopicVecs(v), () => undefined)
    return () => {
      alive = false
    }
  }, [canEmbed, topicVecs])

  // own categories' names, embedded once each
  const nameVecs = useRef(new Map<string, Float32Array>())
  const [namesTick, setNamesTick] = useState(0)
  const ownNames = (drive?.categories?.own ?? []).map((c) => c.name)
  const missing = ownNames.filter((n) => !nameVecs.current.has(n))
  const missingKey = missing.join('\n')
  useEffect(() => {
    if (!canEmbed || !missingKey) return
    let alive = true
    const names = missingKey.split('\n')
    embedTexts(names).then(
      (vecs) => {
        names.forEach((n, i) => {
          nameVecs.current.set(n, vecs[i])
        })
        if (alive) setNamesTick((tk) => tk + 1)
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [canEmbed, missingKey])

  const files = useMemo(() => {
    if (!drive || pendingTick < 0) return null
    return new Map(allFiles(drive).map((f) => [f.meta.id, f]))
  }, [drive, pendingTick])

  const ownEntries = useMemo<[string, Float32Array][] | null>(() => {
    if (!drive || !ready || namesTick < 0) return null
    return (drive.categories?.own ?? []).flatMap((c) => {
      const v = nameVecs.current.get(c.name)
      return v ? [[c.id, v] as [string, Float32Array]] : []
    })
  }, [drive, ready, namesTick])

  const activeTopics = ready ? topicVecs : null
  const useWorkerGrouping = active && Boolean(files) && ready && activeTopics !== null

  // Synchronous lightweight grouping when smart search / topic vectors are off (types + pins only, <1 ms).
  const syncGrouping = useMemo<Grouping | null>(() => {
    if (!drive || !files || !active || useWorkerGrouping) return null
    const catFiles = toCatFiles(files, false)
    return groupFiles(catFiles, drive.categories, null, null)
  }, [drive, files, active, useWorkerGrouping])

  const [workerGrouping, setWorkerGrouping] = useState<Grouping | null>(null)
  const workerSeq = useRef(0)

  useEffect(() => {
    if (!useWorkerGrouping || !drive || !files) {
      setWorkerGrouping(null)
      return
    }
    const seq = ++workerSeq.current
    const catFiles = toCatFiles(files, true)
    void groupFilesInWorker(catFiles, drive.categories, activeTopics, ownEntries).then(
      (g) => {
        if (seq === workerSeq.current) setWorkerGrouping(g)
      },
      () => undefined
    )
  }, [useWorkerGrouping, drive, files, activeTopics, ownEntries])

  return useMemo(() => {
    if (!drive || !files) return null
    const grouping = !active
      ? null
      : useWorkerGrouping
        ? workerGrouping ?? groupFiles(toCatFiles(files, false), drive.categories, null, null)
        : syncGrouping
    return {
      grouping,
      files,
      topics: ready && topicVecs !== null,
      categories: drive.categories,
      topicVecs: activeTopics,
      ownVecs: ownEntries,
    }
  }, [drive, files, active, useWorkerGrouping, workerGrouping, syncGrouping, ready, topicVecs, activeTopics, ownEntries])
}

// Suggested categories (D37)

export interface Suggestion {
  key: string
  name: string
  fileIds: string[]
}

/** Run suggested-tag discovery off the main thread in the AI worker. */
async function findGroupsAsync(data: DriveGrouping, dismissed: Set<string>) {
  const { files } = data
  const grouping =
    data.grouping ??
    (await groupFilesInWorker(
      toCatFiles(files, true),
      data.categories,
      data.topicVecs,
      data.ownVecs
    ))
  const inCategory: Record<string, string[]> = {}
  for (const [id, cats] of grouping.of) inCategory[id] = cats.filter((c) => !c.startsWith('type:'))
  const catSizes: Record<string, number> = {}
  for (const [c, list] of grouping.files) catSizes[c] = list.length
  return discoverGroupsInWorker(toDiscoverFiles(files), inCategory, catSizes, [...dismissed])
}

/** After a change, the drive is looked at again this long after (a batch of uploads lands as one). */
const RECHECK_MS = 1500

/**
 * Categories found in the files themselves: groups of files close in
 * meaning (ai/discover.ts) that no category holds yet, each named by its
 * most distinctive words. Nothing is stored until one is kept. Looked for
 * on request, and again (quietly, in the AI worker) when the files change
 * (D38): groups new or grown since the user last looked are counted in
 * `fresh`, and an open list is refreshed in place. The groups there when
 * the drive opened count as seen.
 */
export function useSuggestions(data: DriveGrouping | null) {
  const [list, setList] = useState<Suggestion[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState(0)
  /** groups the user has seen (or that were there when the drive opened); null until the first look */
  const seen = useRef<Set<string> | null>(null)
  /** groups dismissed this visit */
  const dismissed = useRef(new Set<string>())
  /** PEOPLE as the model reads them (embedded on the first look) */
  const peopleVecs = useRef<Float32Array[] | null>(null)
  const open = useRef(false)
  open.current = list !== null

  const run = async () => {
    if (!data) return
    setBusy(true)
    setError(null)
    try {
      const found = await findGroupsAsync(data, dismissed.current)
      // every group's name candidates in one call to the model (what a person's name reads like, once)
      const all = found.flatMap((g) => g.candidates)
      if (all.length && !peopleVecs.current) peopleVecs.current = await embedTexts(PEOPLE)
      const vecs = all.length ? await embedTexts(all) : []
      let at = 0
      setList(
        found.map((g) => {
          const nextAt = at + g.candidates.length
          const mine = vecs.slice(at, nextAt)
          at = nextAt
          return { key: g.key, name: nameFrom(g, mine, peopleVecs.current ?? []), fileIds: g.fileIds }
        })
      )
      seen.current = new Set([...(seen.current ?? []), ...found.map((g) => g.key)])
      setFresh(0)
    } catch (err) {
      setError(t('tags.suggested.error', { message: (err as Error).message }))
    } finally {
      setBusy(false)
    }
  }

  // the files that can be grouped, as they are now: a change here is worth another look
  const shape = useMemo(() => {
    if (!data?.topics || !data.topicVecs) return null
    return [...data.files.values()]
      .filter(({ meta }) => groupable(meta))
      .map(({ meta }) => `${meta.id}:${(meta.search?.e ?? '').slice(0, 12)}`)
      .sort()
      .join(',')
  }, [data])
  const latest = useRef(data)
  latest.current = data
  const runRef = useRef(run)
  runRef.current = run
  useEffect(() => {
    if (shape === null) return
    let alive = true
    const timer = setTimeout(() => {
      const d = latest.current
      if (!d?.topics || !d.topicVecs) return
      const catFiles = toCatFiles(d.files, true)
      void checkSuggestionsInWorker(catFiles, d.categories, d.topicVecs, d.ownVecs, [...dismissed.current]).then(
        (keys) => {
          if (!alive) return
          if (seen.current === null) {
            seen.current = new Set(keys) // the drive as opened: nothing is new
            return
          }
          if (open.current) return void runRef.current()
          const seenSet = seen.current
          setFresh(keys.filter((k) => !seenSet.has(k)).length)
        },
        () => undefined
      )
    }, RECHECK_MS)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [shape])

  const drop = useCallback((key: string) => {
    dismissed.current.add(key)
    setList((l) => {
      if (!l) return null
      const next = l.filter((s) => s.key !== key)
      return next.length === 0 ? null : next
    })
  }, [])

  const kept = useCallback((key: string) => {
    setList((l) => {
      if (!l) return null
      const next = l.filter((s) => s.key !== key)
      return next.length === 0 ? null : next
    })
  }, [])

  const close = useCallback(() => {
    setList(null)
    setError(null)
  }, [])

  return {
    list,
    busy,
    error,
    /** groups new or grown since the user last looked */
    fresh,
    run,
    drop,
    /** a group kept: it isn't new any more */
    kept,
    close,
  }
}
