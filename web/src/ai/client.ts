// Page-side API for on-device AI: indexing at upload, query embedding, and
// model-download status. Text extraction (plain text, PDF) happens here on
// the page; embedding happens in the worker.

import { downloadFile, getNetworkConfig, type DriveCategories, type SearchEntry } from '@0gdrive/core'
import { t } from '../i18n'
import {
  describeModelStatus,
  modelErrorReason,
  modelEta,
  type ModelStatus,
} from '../SearchBox'
import type { AiMessage, AiRequest, PageReply } from './ai.worker'
import type { CatFile, Grouping, TopicVecs } from './categories'
import type { DiscoverFile, Found } from './discover'
import { TEXT_MODEL_ON_0G, type FileOn0g } from './modelOn0g'
import type { QueryVectors } from './engine'
import { loadPdfjs } from '../pdfjs'
import { isSvgMime, normalizeMime } from '../previewSanitize'
import { pdfTitle, type PdfItem } from './subject'

export { describeModelStatus, modelErrorReason, modelEta, type ModelStatus, type QueryVectors }

// ─── Setting ──────────────────────────────────────────────────────────

const SETTING_KEY = '0gdrive:smart-search'

/**
 * A phone: touch screen, small. The text model needs about 600 MB of memory
 * (1.1 GB before it was trimmed to English and Chinese, modelOn0g.ts) —
 * still past what some phones and wallet apps' browsers give a page — so
 * smart search starts off there; it can still be turned on.
 */
export function isPhone(): boolean {
  try {
    return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600
  } catch {
    return false
  }
}

export function phoneMemoryWarning(): string {
  return t('search.phoneMemoryWarning')
}

export function smartSearchEnabled(): boolean {
  try {
    const v = localStorage.getItem(SETTING_KEY)
    return v === null ? !isPhone() : v !== 'off'
  } catch {
    return !isPhone()
  }
}

export function setSmartSearchEnabled(on: boolean) {
  try {
    localStorage.setItem(SETTING_KEY, on ? 'on' : 'off')
  } catch {
    // per-browser preference only
  }
}

// ─── Worker plumbing ──────────────────────────────────────────────────

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void }

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, Pending>()
const listeners = new Set<(s: ModelStatus) => void>()
const fileProgress = new Map<string, number>()
let net: { loaded: number; total: number; bytesPerSec: number; active: number; route: string; reconnecting: boolean } | null = null
let warmInFlight = false
let lastError: string | undefined
let status: ModelStatus = { loading: false }

function recompute() {
  const loading = warmInFlight || (net?.active ?? 0) > 0 || fileProgress.size > 0
  const s: ModelStatus = { loading, error: loading ? undefined : lastError }
  if (loading && net && net.total > 0 && net.loaded < net.total) {
    s.loadedBytes = net.loaded
    s.totalBytes = net.total
    s.percent = Math.min(99, Math.floor((net.loaded / net.total) * 100))
    s.bytesPerSec = net.bytesPerSec
    s.reconnecting = net.reconnecting
    s.viaServer = net.route === 'server'
  }
  status = s
  listeners.forEach((l) => {
    l(s)
  })
}

export function getModelStatus(): ModelStatus {
  return status
}

export function subscribeModelStatus(cb: (s: ModelStatus) => void): () => void {
  listeners.add(cb)
  cb(status)
  return () => listeners.delete(cb)
}

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' })
  const targetWorker = worker
  worker.onmessage = (e: MessageEvent<AiMessage>) => {
    const m = e.data
    if (m.type === 'fetch0g') {
      fetchFrom0g(targetWorker, m.id, m.file)
      return
    }
    if (m.type === 'net') {
      net = m
      recompute()
      return
    }
    if (m.type === 'progress') {
      // transformers.js lifecycle: covers loading outside a warm-up
      // (byte counts come from 'net'; per-chunk events would only re-render)
      const key = `${m.model}/${m.file ?? ''}`
      const before = fileProgress.size
      if (m.status === 'initiate' || m.status === 'download') fileProgress.set(key, 0)
      if (m.status === 'done') fileProgress.delete(key)
      if (m.status === 'ready') fileProgress.clear()
      if (fileProgress.size !== before) recompute()
      return
    }
    const p = pending.get(m.id)
    if (!p) return
    pending.delete(m.id)
    if (m.type === 'result') p.resolve(m.result)
    else p.reject(new Error(m.error))
  }
  worker.onerror = (e) => {
    const err = new Error(e.message || 'AI worker failed')
    pending.forEach((p) => {
      p.reject(err)
    })
    pending.clear()
    restartWorker()
    lastError = err.message
    recompute()
  }
  return worker
}

/**
 * A model file from 0G Storage, for the worker (which can't run the storage
 * client): progress as it arrives, then the bytes, handed over (no copy).
 * The worker checks them against the pinned SHA-256.
 */
function fetchFrom0g(targetWorker: Worker, id: number, file: FileOn0g): void {
  const reply = (m: PageReply, transfer: Transferable[] = []) => {
    if (worker === targetWorker) targetWorker.postMessage(m, transfer)
  }
  downloadFile([file.root], getNetworkConfig(TEXT_MODEL_ON_0G.network, 'turbo'), {
    txSeqs: [file.txSeq],
    onProgress: (_msg, percent) => {
      if (percent !== undefined) reply({ type: 'fetch0gProgress', id, bytes: Math.round((file.size * percent) / 100) })
    },
  }).then(
    ({ data }) => {
      const bytes = data.byteOffset === 0 && data.byteLength === data.buffer.byteLength ? data.buffer : data.slice().buffer
      reply({ type: 'fetch0gResult', id, bytes: bytes as ArrayBuffer }, [bytes as ArrayBuffer])
    },
    (err) => reply({ type: 'fetch0gResult', id, error: (err as Error).message ?? String(err) })
  )
}

/** Drop the worker (and all it allocated); the next call starts a fresh one. */
function restartWorker(): void {
  worker?.terminate()
  worker = null
  fileProgress.clear()
}

/** Terminate the AI worker and release its WASM/ONNX memory when smart search is disabled. */
export function terminateAiWorker(): void {
  const err = new Error('AI worker stopped')
  pending.forEach((p) => {
    p.reject(err)
  })
  pending.clear()
  restartWorker()
  warming = null
  warmed = false
  photoPrefetch = null
  prefetchInFlight = false
  warmInFlight = false
  net = null
  lastError = undefined
  recompute()
}

type Req = AiRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never

function call<T>(req: Req): Promise<T> {
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject })
    getWorker().postMessage({ ...req, id })
  })
}

// ─── Text extraction ──────────────────────────────────────────────────

const TEXT_EXTS = new Set([
  'txt', 'md', 'csv', 'json', 'log', 'yml', 'yaml', 'toml', 'xml', 'ini',
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'py', 'rs', 'go', 'c', 'h', 'cpp', 'java',
  'sh', 'css', 'html', 'sql', 'sol', 'tex', 'rtf',
])
/** Bytes of a text file read for indexing: what it's about is picked from the opening, and pieces from all of it (subject.ts, D43). */
const TEXT_READ_BYTES = 256 * 1024
const PDF_MAX_BYTES = 50 * 1024 * 1024
/** Pages of a PDF read for indexing: the first for its title and abstract, all of them (up to this) for pieces of the whole (D43). */
const PDF_PAGES = 30
export const PHOTO_MAX_BYTES = 40 * 1024 * 1024

const ext = (name: string) => name.split('.').pop()?.toLowerCase() ?? ''

export function isTextLike(name: string, mime: string): boolean {
  const m = normalizeMime(mime)
  return m.startsWith('text/') || m.includes('json') || TEXT_EXTS.has(ext(name))
}

export function isPdf(name: string, mime: string): boolean {
  return normalizeMime(mime) === 'application/pdf' || ext(name) === 'pdf'
}

export function isPhoto(mime: string): boolean {
  const m = normalizeMime(mime)
  return m.startsWith('image/') && !isSvgMime(m)
}

async function pdfText(blob: Blob): Promise<{ text?: string; title?: string }> {
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) })
  const doc = await task.promise
  try {
    const parts: string[] = []
    let title: string | undefined
    for (let p = 1; p <= Math.min(PDF_PAGES, doc.numPages); p++) {
      const page = await doc.getPage(p)
      const content = await page.getTextContent()
      const items = content.items.filter((i): i is typeof i & PdfItem => 'str' in i)
      if (p === 1) title = pdfTitle(items)
      parts.push(items.map((i) => i.str).join(' '))
    }
    const text = parts.join('\n').replace(/\s+/g, ' ').trim()
    return { text: text || undefined, title }
  } finally {
    void task.destroy()
  }
}

async function extractText(blob: Blob, name: string, mime: string): Promise<{ text?: string; title?: string }> {
  if (isTextLike(name, mime)) {
    const head = await blob.slice(0, TEXT_READ_BYTES).text()
    return { text: head.trim() || undefined }
  }
  if (isPdf(name, mime) && blob.size <= PDF_MAX_BYTES) {
    const head = new Uint8Array(await blob.slice(0, 5).arrayBuffer())
    if (new TextDecoder().decode(head) !== '%PDF-') return {}
    return pdfText(blob)
  }
  return {}
}

function dataUrlToBlob(url: string): Blob {
  const [head, b64] = url.split(',', 2)
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

// ─── Public API ───────────────────────────────────────────────────────

/**
 * Build the search entry for a file (best-effort: undefined on failure, so
 * an indexing problem never blocks an upload). `thumb` stands in for the
 * picture of a video.
 */
export async function indexFile(
  blob: Blob,
  name: string,
  mime: string,
  thumb?: string
): Promise<SearchEntry | undefined> {
  try {
    try {
      if (isPhoto(mime) && blob.size <= PHOTO_MAX_BYTES) {
        return await call<SearchEntry>({ op: 'indexPhoto', name, image: blob })
      }
      if (mime.startsWith('video/') && thumb) {
        return await call<SearchEntry>({ op: 'indexPhoto', name, image: dataUrlToBlob(thumb) })
      }
    } catch (err) {
      // a picture this browser can't decode (e.g. HEIC in Chrome): index
      // its name instead, so it doesn't stay "unindexed" forever
      console.warn('photo indexing failed for', name, '— indexing its name only', err)
      return await call<SearchEntry>({ op: 'indexText', name, text: undefined })
    }
    const { text, title } = await extractText(blob, name, mime).catch(() => ({ text: undefined, title: undefined }))
    return await call<SearchEntry>({ op: 'indexText', name, text, title })
  } catch (err) {
    console.warn('indexing failed for', name, err)
    return undefined
  }
}

/**
 * A file's search entry after a rename. Only redone when on-device AI is
 * on and its models are already loaded (a rename never starts a model
 * download); otherwise, or on failure, the old entry is kept — name search
 * uses the record's name anyway.
 */
export async function entryForRename(entry: SearchEntry | undefined, name: string): Promise<SearchEntry | undefined> {
  if (!entry || !smartSearchEnabled() || !warmed || status.error) return entry
  try {
    return await call<SearchEntry>({ op: 'renameEntry', name, entry })
  } catch (err) {
    console.warn('search entry not updated for', name, err)
    return entry
  }
}

/** Whether indexing this file needs its content (vs. name only). */
export function needsContent(name: string, mime: string, size: number): boolean {
  return (
    (isPhoto(mime) && size <= PHOTO_MAX_BYTES) ||
    (isTextLike(name, mime) && size <= 20 * 1024 * 1024) ||
    (isPdf(name, mime) && size <= PDF_MAX_BYTES)
  )
}

let warming: Promise<unknown> | null = null
let warmed = false
/**
 * Start downloading/initializing the models in the background (once per
 * page). Called when a drive opens with smart search on, so models are
 * usually ready before the first upload needs them.
 */

export function warmUpModels(): Promise<unknown> {
  if (!warming) {
    warmInFlight = true
    lastError = undefined
    recompute()
    warming = call<true>({ op: 'warm' })
      .catch((err) => {
        // out of memory: a fresh worker starts with nothing allocated — once
        if (!/out of memory/i.test((err as Error).message ?? '')) throw err
        restartWorker()
        return new Promise((r) => setTimeout(r, 1000)).then(() => call<true>({ op: 'warm' }))
      })
      .then(() => {
        warmed = true
        keepModelCache()
      })
      .catch((err) => {
        warming = null // allow a retry later
        lastError = (err as Error).message ?? String(err)
        console.warn('model warm-up failed', err)
      })
      .finally(() => {
        warmInFlight = false
        fileProgress.clear()
        recompute()
      })
  }
  return warming
}

let photoPrefetch: Promise<unknown> | null = null
let prefetchInFlight = false
/**
 * After the text model, download the photo models (CLIP, ~150 MB) into the
 * model cache — download only: they load into memory on first use (a
 * photo upload or photo search), from the cache, in seconds. Once per page
 * load, wherever smart search is on (phones included: a download costs
 * data, not memory).
 */

export function prefetchPhotoModels(): void {
  if (photoPrefetch) return
  photoPrefetch = warmUpModels()
    .then(() => {
      if (!warmed) {
        photoPrefetch = null
        return null
      }
      prefetchInFlight = true
      return call<true>({ op: 'prefetchPhotos' })
    })
    .catch((err) => {
      photoPrefetch = null // a later drive load tries again
      console.warn('photo model download failed', err)
    })
    .finally(() => {
      prefetchInFlight = false
      recompute()
    })
}

/**
 * Ask the browser not to evict the model cache (~320 MB) under storage
 * pressure. Chrome decides silently (it favours sites in use); Firefox may
 * prompt once. A refusal just means a re-download if the cache is evicted.
 */
function keepModelCache() {
  const storage = navigator.storage
  if (!storage?.persist) return
  storage
    .persisted()
    .then((already) => (already ? true : storage.persist()))
    .then((granted) => {
      if (!granted) console.info('[models] persistent storage not granted; the cache may be evicted when disk is low')
    })
    .catch(() => {})
}

/**
 * True while the warm-up is still running — including its first moments,
 * before the worker has reported any download progress.
 */
export function modelsLoading(photos = false): boolean {
  // the background photo download only matters to uploads with photos
  return warmInFlight || (status.loading && (photos || !prefetchInFlight))
}

/** Resolves once a warm-up is complete (immediately if none is running). */
export function modelsReady(): Promise<unknown> {
  return warming ?? Promise.resolve()
}

export function embedSearchQuery(text: string, photos: boolean): Promise<QueryVectors> {
  return call<QueryVectors>({ op: 'query', text, photos })
}

/** Text embeddings for short strings (folder names, for suggestions). */
export function embedTexts(texts: string[]): Promise<Float32Array[]> {
  return call<Float32Array[]>({ op: 'embed', texts })
}

/** Compute drive grouping (topics, own categories, growJoins, and pins) off the main thread. */
export function groupFilesInWorker(
  files: CatFile[],
  categories: DriveCategories | null | undefined,
  topicVecs: TopicVecs | null,
  ownVecs: [string, Float32Array][] | null
): Promise<Grouping> {
  return call<Grouping>({ op: 'groupFiles', files, categories, topicVecs, ownVecs })
}

/** Run suggested-tag clustering in the AI worker off the main thread. */
export function discoverGroupsInWorker(
  files: DiscoverFile[],
  inCategory: Record<string, string[]>,
  catSizes: Record<string, number>,
  dismissed: string[]
): Promise<Found[]> {
  return call<Found[]>({ op: 'discover', files, inCategory, catSizes, dismissed })
}

/** Compute grouping + suggested-tag keys in the AI worker so background rechecks never block the main thread. */
export function checkSuggestionsInWorker(
  files: CatFile[],
  categories: DriveCategories | null | undefined,
  topicVecs: TopicVecs | null,
  ownVecs: [string, Float32Array][] | null,
  dismissed: string[]
): Promise<string[]> {
  return call<string[]>({ op: 'checkSuggestions', files, categories, topicVecs, ownVecs, dismissed })
}
