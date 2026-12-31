/// <reference lib="webworker" />
// AI Web Worker: all model work runs here, off the UI thread. Plaintext
// arrives from the page (already decrypted locally) and never leaves the
// device — the only network traffic is the one-time model download.

import './wasmMemory' // before ONNX Runtime creates its memory
import { RawImage, env } from '@huggingface/transformers'
import type { DriveCategories, SearchEntry } from '@0gdrive/core'
import { embedQuery, embedTexts, indexPhoto, indexText, onModelProgress, prefetchPhotoModels, renameEntry, warmUp } from './engine'
import { groupFiles, type CatFile, type TopicVecs } from './categories'
import { discover, SimilarityMatrixCache, type DiscoverFile } from './discover'
import { modelFetch, onNetStats, planDownloads, setPageFetch0g, type NetStats } from './netfetch'
import type { FileOn0g } from './modelOn0g'

env.allowLocalModels = false // weights come from the HF CDN, then the browser cache
env.useBrowserCache = true
env.fetch = modelFetch // progress in bytes, stall recovery via the app's server
// One thread. The page isn't cross-origin isolated, so ONNX Runtime can't
// run threads anyway. (Its memory is set up as for threads all the same:
// wasmMemory.ts caps what that reserves.)
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1

export type AiRequest =
  | { id: number; op: 'indexPhoto'; name: string; image: Blob }
  | { id: number; op: 'indexText'; name: string; text?: string; title?: string }
  | { id: number; op: 'renameEntry'; name: string; entry: SearchEntry }
  | { id: number; op: 'query'; text: string; photos: boolean }
  | { id: number; op: 'embed'; texts: string[] }
  | { id: number; op: 'warm' }
  | { id: number; op: 'prefetchPhotos' }
  | {
      id: number
      op: 'discover'
      files: DiscoverFile[]
      inCategory: Record<string, string[]>
      catSizes: Record<string, number>
      dismissed: string[]
    }
  | {
      id: number
      op: 'groupFiles'
      files: CatFile[]
      categories: DriveCategories | null | undefined
      topicVecs: TopicVecs | null
      ownVecs: [string, Float32Array][] | null
    }
  | {
      id: number
      op: 'checkSuggestions'
      files: CatFile[]
      categories: DriveCategories | null | undefined
      topicVecs: TopicVecs | null
      ownVecs: [string, Float32Array][] | null
      dismissed: string[]
    }

/** The page's answers to fetch0g (see setPageFetch0g below). */
export type PageReply =
  | { type: 'fetch0gProgress'; id: number; bytes: number }
  | { type: 'fetch0gResult'; id: number; bytes?: ArrayBuffer; error?: string }

export type AiMessage =
  | { type: 'fetch0g'; id: number; file: FileOn0g }
  | { type: 'result'; id: number; result: unknown }
  | { type: 'error'; id: number; error: string }
  | { type: 'progress'; model: string; file?: string; progress?: number; status: string }
  | ({ type: 'net' } & NetStats)

const post = (m: AiMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m)

// 0G downloads go through the page, which has the storage client
const fetches = new Map<number, { resolve: (b: ArrayBuffer) => void; reject: (e: Error) => void; onBytes: (n: number) => void }>()
let nextFetch = 0
setPageFetch0g(
  (file, onBytes) =>
    new Promise((resolve, reject) => {
      const id = nextFetch++
      fetches.set(id, { resolve, reject, onBytes })
      post({ type: 'fetch0g', id, file })
    })
)
function pageReply(m: PageReply): void {
  const f = fetches.get(m.id)
  if (!f) return
  if (m.type === 'fetch0gProgress') {
    f.onBytes(m.bytes)
    return
  }
  fetches.delete(m.id)
  if (m.bytes) f.resolve(m.bytes)
  else f.reject(new Error(m.error ?? '0G download failed'))
}

onModelProgress((p) => post({ type: 'progress', ...p }))
onNetStats((s) => post({ type: 'net', ...s }))

// CLIP center-crops to 224 px; decoding a 12 MP photo at full size would
// only waste memory, so scale it down first.
const MAX_IMAGE_EDGE = 448

async function toRawImage(blob: Blob): Promise<RawImage> {
  const probe = await createImageBitmap(blob)
  try {
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(probe.width, probe.height))
    const w = Math.max(1, Math.round(probe.width * scale))
    const h = Math.max(1, Math.round(probe.height * scale))
    const canvas = new OffscreenCanvas(w, h)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no 2d context')
    ctx.drawImage(probe, 0, 0, w, h)
    const { data } = ctx.getImageData(0, 0, w, h)
    return new RawImage(data, w, h, 4)
  } finally {
    probe.close()
  }
}

// Persistent flat Float32Array similarity matrix shared across groupFiles,
// discover, and checkSuggestions so incremental file updates avoid O(N^2) rebuilds.
const simCache = new SimilarityMatrixCache()

// One request at a time: models are single-threaded anyway, and a queue
// keeps memory flat when a batch of uploads arrives at once.
let chain: Promise<unknown> = Promise.resolve()

self.onmessage = (e: MessageEvent<AiRequest | PageReply>) => {
  if ('type' in e.data) return pageReply(e.data)
  const req = e.data
  if (req.op === 'groupFiles') {
    try {
      const own = req.ownVecs ? new Map(req.ownVecs) : null
      const result = groupFiles(req.files, req.categories, req.topicVecs, own, simCache)
      post({ type: 'result', id: req.id, result })
    } catch (err) {
      post({ type: 'error', id: req.id, error: (err as Error).message ?? String(err) })
    }
    return
  }
  if (req.op === 'discover') {
    try {
      const dismissed = new Set(req.dismissed)
      const result = discover(
        req.files,
        (id) => req.inCategory[id] ?? [],
        (c) => req.catSizes[c] ?? 0,
        simCache
      ).filter((g) => !dismissed.has(g.key))
      post({ type: 'result', id: req.id, result })
    } catch (err) {
      post({ type: 'error', id: req.id, error: (err as Error).message ?? String(err) })
    }
    return
  }
  if (req.op === 'checkSuggestions') {
    try {
      const own = req.ownVecs ? new Map(req.ownVecs) : null
      const grouping = groupFiles(req.files, req.categories, req.topicVecs, own, simCache)
      const dismissed = new Set(req.dismissed)
      const inCategory = (id: string) => (grouping.of.get(id) ?? []).filter((c) => !c.startsWith('type:'))
      const result = discover(req.files, inCategory, (c) => grouping.files.get(c)?.length ?? 0, simCache)
        .filter((g) => !dismissed.has(g.key))
        .map((g) => g.key)
      post({ type: 'result', id: req.id, result })
    } catch (err) {
      post({ type: 'error', id: req.id, error: (err as Error).message ?? String(err) })
    }
    return
  }
  if (req.op === 'prefetchPhotos') {
    // a download, no model work: runs beside the queue, not in it, so
    // searches don't wait for it
    planDownloads(env.cacheKey, ['clipImage', 'clipText'])
      .then(() => prefetchPhotoModels())
      .then(
        () => post({ type: 'result', id: req.id, result: true }),
        (err) => post({ type: 'error', id: req.id, error: (err as Error).message ?? String(err) })
      )
    return
  }
  chain = chain.then(async () => {
    try {
      let result: unknown
      switch (req.op) {
        case 'indexPhoto':
          await planDownloads(env.cacheKey, ['clipImage', 'clipText'])
          result = await indexPhoto(req.name, await toRawImage(req.image))
          break
        case 'indexText':
          result = await indexText(req.name, req.text, req.title)
          break
        case 'renameEntry':
          result = await renameEntry(req.name, req.entry)
          break
        case 'query':
          if (req.photos) await planDownloads(env.cacheKey, ['clipText'])
          result = await embedQuery(req.text, req.photos)
          break
        case 'warm':
          await planDownloads(env.cacheKey, ['text'])
          result = await warmUp()
          break
        case 'embed': {
          const out: Float32Array[] = []
          const batchSize = 16
          for (let i = 0; i < req.texts.length; i += batchSize) {
            const batch = await embedTexts(req.texts.slice(i, i + batchSize))
            out.push(...batch)
          }
          result = out
          break
        }
      }
      post({ type: 'result', id: req.id, result })
    } catch (err) {
      post({ type: 'error', id: req.id, error: (err as Error).message ?? String(err) })
    }
  })
}
