import { memo, useEffect, useRef, useState, type ReactNode } from 'react'
import type { FileMeta } from '@0gdrive/core'
import { useI18n } from './i18n'
import { loadPdfjs } from './pdfjs'
import { getSavedThumb, saveThumb, thumbKey } from './thumbStore'

// ─── Thumbnails ───────────────────────────────────────────────────────
//
// Thumbnails live inside the (encrypted) folder manifest, so they must stay
// small: every manifest version re-uploads all of them. ~96px WebP/JPEG at
// moderate quality is typically 2–6 KB.

const THUMB_MAX_DIM = 96
const THUMB_MAX_LEN = 9000 // characters of data URL
const THUMB_MAX_IMAGE_BYTES = 40 * 1024 * 1024

function canvasToDataUrl(canvas: HTMLCanvasElement): string | undefined {
  for (const q of [0.62, 0.45, 0.3]) {
    let url = canvas.toDataURL('image/webp', q)
    // Safari can't encode WebP and silently returns PNG — use JPEG there
    if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', q)
    if (url.length <= THUMB_MAX_LEN) return url
  }
  return undefined
}

function drawScaled(
  source: CanvasImageSource,
  w: number,
  h: number
): string | undefined {
  if (!w || !h) return undefined
  const scale = Math.min(1, THUMB_MAX_DIM / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return undefined
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvasToDataUrl(canvas)
}

interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  close(): void
}

const SVG_MIME = 'image/svg+xml'
const SVG_DEFAULT_DIM = 512 // drawn size when an SVG states no size at all

/**
 * An SVG's drawing size: its width/height, else its viewBox, else a square.
 * Browsers report 0 (or a 300×150 default) for SVGs without width/height.
 */
async function svgSize(blob: Blob, img: HTMLImageElement): Promise<[number, number]> {
  const head = (await blob.slice(0, 4096).text()).match(/<svg\b[^>]*>/i)?.[0] ?? ''
  const attr = (name: string) => head.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i'))?.[1]
  const box = attr('viewBox')?.trim().split(/[\s,]+/).map(Number)
  const vb = box?.length === 4 && box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : null
  if (attr('width') && attr('height') && img.naturalWidth > 0 && img.naturalHeight > 0) {
    return [img.naturalWidth, img.naturalHeight]
  }
  if (vb) {
    const scale = SVG_DEFAULT_DIM / Math.max(vb[0], vb[1])
    return [vb[0] * scale, vb[1] * scale]
  }
  return [SVG_DEFAULT_DIM, SVG_DEFAULT_DIM]
}

/**
 * Decode an image for drawing onto a canvas. SVGs go through an <img>:
 * as an image, an SVG runs no script and loads nothing outside itself,
 * and only its rasterized pixels leave this function.
 */
async function decodeImage(blob: Blob, mime: string): Promise<Decoded> {
  if (mime !== SVG_MIME) {
    const bmp = await createImageBitmap(blob)
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
  }
  const url = URL.createObjectURL(new Blob([blob], { type: SVG_MIME }))
  const img = new Image()
  try {
    img.src = url
    await withTimeout(img.decode(), 8000)
    const [width, height] = await svgSize(blob, img)
    return { source: img, width, height, close: () => URL.revokeObjectURL(url) }
  } catch (err) {
    URL.revokeObjectURL(url)
    throw err
  }
}

async function imageThumb(blob: Blob, mime: string): Promise<string | undefined> {
  if (blob.size > THUMB_MAX_IMAGE_BYTES) return undefined
  const img = await decodeImage(blob, mime)
  // an SVG stating a small size (an icon) is still drawn at full thumbnail size
  const f = mime === SVG_MIME ? THUMB_MAX_DIM / Math.max(img.width, img.height) : 1
  try {
    return drawScaled(img.source, img.width * f, img.height * f)
  } finally {
    img.close()
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms)
  })
  return Promise.race([p, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer)
  })
}

async function videoThumb(blob: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'metadata'
  try {
    video.src = url
    await withTimeout(
      new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve()
        video.onerror = () => reject(new Error('video decode failed'))
      }),
      8000
    )
    const t = Number.isFinite(video.duration) ? Math.min(1, video.duration / 10) : 0
    if (t > 0) {
      video.currentTime = t
      await withTimeout(
        new Promise<void>((resolve) => {
          video.onseeked = () => resolve()
        }),
        8000
      )
    }
    return drawScaled(video, video.videoWidth, video.videoHeight)
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

// A PDF's thumbnail is its first page, drawn with pdf.js onto white (pages
// with no background would otherwise turn black). PDF scripting is off in
// pdf.js's display API; only the canvas pixels are kept.
const PDF_RENDER_TIMEOUT_MS = 15_000

function isPdfFile(mime: string, name: string): boolean {
  return mime === 'application/pdf' || name.split('.').pop()?.toLowerCase() === 'pdf'
}

const MAX_PAGE_PIXELS = 1_000_000

/**
 * Page 1 of a PDF on a canvas, scaled so its longer side is `side` (with
 * `fill`, its shorter side), and never past MAX_PAGE_PIXELS.
 */
async function drawPdfPage(blob: Blob, side: number, fill: boolean): Promise<HTMLCanvasElement> {
  const data = new Uint8Array(await blob.arrayBuffer())
  if (new TextDecoder().decode(data.subarray(0, 5)) !== '%PDF-') throw new Error('not a PDF')
  const pdfjs = await loadPdfjs()
  const task = pdfjs.getDocument({ data })
  try {
    return await withTimeout(
      (async () => {
        const page = await (await task.promise).getPage(1)
        const vp1 = page.getViewport({ scale: 1 })
        const scale = side / (fill ? Math.min(vp1.width, vp1.height) : Math.max(vp1.width, vp1.height))
        const viewport = page.getViewport({ scale: Math.min(scale, Math.sqrt(MAX_PAGE_PIXELS / (vp1.width * vp1.height))) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        await page.render({ canvas, viewport, background: '#ffffff' }).promise
        return canvas
      })(),
      PDF_RENDER_TIMEOUT_MS
    )
  } finally {
    void task.destroy()
  }
}

async function pdfThumb(blob: Blob): Promise<string | undefined> {
  if (blob.size > THUMB_MAX_IMAGE_BYTES) return undefined
  const canvas = await drawPdfPage(blob, THUMB_MAX_DIM, false)
  return canvasToDataUrl(canvas)
}

/** Images we can draw a thumbnail of (raster formats, and SVG via decodeImage). */
function isThumbImage(mime: string): boolean {
  return mime.startsWith('image/')
}

/** Files that get a drawn thumbnail when they have none: images and PDFs. */
function isDrawable(meta: FileMeta): boolean {
  return isThumbImage(meta.mime) || isPdfFile(meta.mime, meta.name)
}

/** Best-effort thumbnail for an upload; undefined when not applicable. */
export async function makeThumbnail(file: Blob, mime: string, name = ''): Promise<string | undefined> {
  try {
    if (isThumbImage(mime)) return await imageThumb(file, mime)
    if (mime.startsWith('video/')) return await videoThumb(file)
    if (isPdfFile(mime, name)) return await pdfThumb(file)
  } catch {
    // unsupported codec/format — the file just keeps its type icon
  }
  return undefined
}

/** Only ever render our own raster data URLs. */
function isSafeThumb(t: string | undefined): t is string {
  return !!t && /^data:image\/(webp|jpeg|png);base64,/.test(t)
}

// Bounded concurrency pool so cold Grid View thumbnails decode in parallel (4-way)
// while skipping cancelled tasks immediately when fast scrolling unmounts tiles.
function createThumbPool(maxConcurrent: number) {
  let active = 0
  const queue: Array<() => void> = []
  const pump = () => {
    while (active < maxConcurrent && queue.length > 0) {
      const next = queue.shift()
      if (!next) break
      active++
      next()
    }
  }
  return (run: () => Promise<void>) => {
    queue.push(() => {
      void run().finally(() => {
        active--
        pump()
      })
    })
    pump()
  }
}

const THUMB_POOL_CONCURRENCY = 4
const thumbPool = createThumbPool(THUMB_POOL_CONCURRENCY)

// Legacy files (uploaded before thumbnails existed): images up to 25 MB get a
// thumbnail generated lazily, viewport-gated, and saved on this device.
const LEGACY_MAX_BYTES = 25 * 1024 * 1024
const LEGACY_CACHE_MAX = 500
const legacyCache = new Map<string, string | null>()

function rememberLegacy(id: string, url: string | null) {
  legacyCache.delete(id)
  legacyCache.set(id, url)
  if (legacyCache.size > LEGACY_CACHE_MAX) {
    const oldId = legacyCache.keys().next().value as string | undefined
    if (oldId !== undefined) legacyCache.delete(oldId)
  }
}

export type BytesLoader = (
  meta: FileMeta,
  onProgress?: (msg: string, pct?: number) => void
) => Promise<Uint8Array>

// Grid tiles are far larger than the 96px manifest thumbnail, so visible
// image tiles also get a sharper local preview decoded from the file itself.
// Saved on this device (thumbStore.ts), never uploaded. Mounted tiles hold a
// refcount so LRU eviction past HIRES_CACHE_MAX never revokes an in-use URL.
const HIRES_DIM = 480
const HIRES_MAX_BYTES = 25 * 1024 * 1024
const HIRES_CACHE_MAX = 300
const hiresCache = new Map<string, string | null>()
const hiresRefs = new Map<string, number>()
let cacheEpoch = 0

function retainHires(id: string): void {
  hiresRefs.set(id, (hiresRefs.get(id) ?? 0) + 1)
}

function releaseHires(id: string): void {
  const n = (hiresRefs.get(id) ?? 0) - 1
  if (n <= 0) hiresRefs.delete(id)
  else hiresRefs.set(id, n)
  evictUnusedHires()
}

function evictUnusedHires(protectedId?: string): void {
  if (hiresCache.size <= HIRES_CACHE_MAX) return
  for (const [oldId, oldUrl] of hiresCache) {
    if (hiresCache.size <= HIRES_CACHE_MAX) break
    if (oldId === protectedId || (hiresRefs.get(oldId) ?? 0) > 0) continue
    hiresCache.delete(oldId)
    if (oldUrl) URL.revokeObjectURL(oldUrl)
  }
}

/** Clear and revoke all cached thumbnail object URLs on sign-out or drive switch. */
export function clearThumbCaches(): void {
  cacheEpoch++
  for (const url of hiresCache.values()) {
    if (url) URL.revokeObjectURL(url)
  }
  hiresCache.clear()
  hiresRefs.clear()
  legacyCache.clear()
}

async function hiresThumb(blob: Blob, mime: string, name: string): Promise<Blob | null> {
  if (isPdfFile(mime, name)) {
    const page = await drawPdfPage(blob, HIRES_DIM, true)
    return new Promise<Blob | null>((r) => page.toBlob(r, 'image/jpeg', 0.85))
  }
  const svg = mime === SVG_MIME
  const probe = await decodeImage(blob, mime)
  try {
    // vector art is drawn at the target size (it may state a tiny one)
    const scale = svg
      ? HIRES_DIM / Math.min(probe.width, probe.height)
      : Math.min(1, HIRES_DIM / Math.min(probe.width, probe.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(probe.width * scale))
    canvas.height = Math.max(1, Math.round(probe.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(probe.source, 0, 0, canvas.width, canvas.height)
    // PNG keeps an SVG's transparent background (JPEG would turn it black)
    return svg
      ? new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
      : new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85))
  } finally {
    probe.close()
  }
}

function rememberHires(id: string, url: string | null) {
  const prev = hiresCache.get(id)
  if (prev && prev !== url && (hiresRefs.get(id) ?? 0) === 0) {
    URL.revokeObjectURL(prev)
  }
  hiresCache.delete(id)
  hiresCache.set(id, url)
  evictUnusedHires(id)
}

// Single shared IntersectionObserver for all grid tile sharp previews.
const thumbCallbacks = new WeakMap<Element, () => void>()
let sharedThumbObserver: IntersectionObserver | null = null

function observeThumb(el: Element, onVisible: () => void): () => void {
  if (!sharedThumbObserver) {
    sharedThumbObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const cb = thumbCallbacks.get(entry.target)
          if (cb) {
            thumbCallbacks.delete(entry.target)
            sharedThumbObserver?.unobserve(entry.target)
            cb()
          }
        }
      },
      { rootMargin: '200px' }
    )
  }
  thumbCallbacks.set(el, onVisible)
  sharedThumbObserver.observe(el)
  return () => {
    thumbCallbacks.delete(el)
    sharedThumbObserver?.unobserve(el)
  }
}

export const FileThumb = memo(function FileThumb({
  meta,
  load,
  fallback,
  className = 'fthumb',
  hiRes = false,
}: {
  meta: FileMeta
  load: BytesLoader
  fallback: ReactNode
  className?: string
  /** also render a sharp preview from the file itself (grid tiles) */
  hiRes?: boolean
}) {
  const { t } = useI18n()
  const [lazy, setLazy] = useState<string | null | undefined>(() => legacyCache.get(meta.id))
  const [sharp, setSharp] = useState<string | null | undefined>(() => hiresCache.get(meta.id))
  const imgRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    setLazy(legacyCache.get(meta.id))
    setSharp(hiresCache.get(meta.id))
  }, [meta.id])

  // Retain the blob URL while this tile is displaying it so LRU eviction never revokes it mid-render.
  useEffect(() => {
    if (!sharp) return
    const id = meta.id
    retainHires(id)
    return () => releaseHires(id)
  }, [meta.id, sharp])

  const wantSharp =
    hiRes && isDrawable(meta) && meta.size <= HIRES_MAX_BYTES && sharp === undefined
  const wantLegacy =
    !wantSharp &&
    !isSafeThumb(meta.thumb) &&
    !legacyCache.has(meta.id) &&
    isDrawable(meta) &&
    meta.size <= LEGACY_MAX_BYTES &&
    !(hiRes && meta.size <= HIRES_MAX_BYTES) &&
    lazy === undefined

  useEffect(() => {
    const el = imgRef.current
    if (!wantSharp || !el) return
    let alive = true
    const epoch = cacheEpoch
    const unobserve = observeThumb(el, () => {
      const key = thumbKey('sharp', meta.rootHashes)
      // saved on this device: no download, and no waiting behind one
      void getSavedThumb(key).then((saved) => {
        if (!alive || epoch !== cacheEpoch) return
        if (saved instanceof Blob) {
          if (!hiresCache.has(meta.id)) rememberHires(meta.id, URL.createObjectURL(saved))
          setSharp(hiresCache.get(meta.id) ?? null)
          return
        }
        thumbPool(async () => {
          if (!alive || epoch !== cacheEpoch) return
          if (!hiresCache.has(meta.id)) {
            let url: string | null = null
            try {
              const bytes = await load(meta)
              if (!alive || epoch !== cacheEpoch) return
              const out = await hiresThumb(new Blob([bytes as unknown as BlobPart], { type: meta.mime }), meta.mime, meta.name)
              if (!alive || epoch !== cacheEpoch) return
              if (out) {
                url = URL.createObjectURL(out)
                void saveThumb(key, out)
              }
            } catch (err) {
              if (!alive || epoch !== cacheEpoch) return
              console.warn(`[thumbs] sharp preview failed for ${meta.name} (${meta.mime}, ${meta.size} B):`, err)
              url = null
            }
            if (!alive || epoch !== cacheEpoch) {
              if (url) URL.revokeObjectURL(url)
              return
            }
            rememberHires(meta.id, url)
          }
          if (alive && epoch === cacheEpoch) setSharp(hiresCache.get(meta.id) ?? null)
        })
      })
    })
    return () => {
      alive = false
      unobserve()
    }
  }, [wantSharp, meta, load])

  useEffect(() => {
    const el = imgRef.current
    if (!wantLegacy || !el) return
    let alive = true
    const epoch = cacheEpoch
    const unobserve = observeThumb(el, () => {
      const key = thumbKey('small', meta.rootHashes)
      void getSavedThumb(key).then((saved) => {
        if (!alive || epoch !== cacheEpoch) return
        if (typeof saved === 'string' && isSafeThumb(saved)) {
          rememberLegacy(meta.id, saved)
          setLazy(saved)
          return
        }
        thumbPool(async () => {
          if (!alive || epoch !== cacheEpoch || legacyCache.has(meta.id)) return
          let thumbUrl: string | null = null
          try {
            const bytes = await load(meta)
            if (!alive || epoch !== cacheEpoch) return
            const blob = new Blob([bytes as unknown as BlobPart], { type: meta.mime })
            thumbUrl = (isPdfFile(meta.mime, meta.name) ? await pdfThumb(blob) : await imageThumb(blob, meta.mime)) ?? null
            if (!alive || epoch !== cacheEpoch) return
            if (thumbUrl) void saveThumb(key, thumbUrl)
          } catch (err) {
            if (!alive || epoch !== cacheEpoch) return
            console.warn(`[thumbs] thumbnail failed for ${meta.name} (${meta.mime}, ${meta.size} B):`, err)
            thumbUrl = null
          }
          if (!alive || epoch !== cacheEpoch) return
          rememberLegacy(meta.id, thumbUrl)
          setLazy(thumbUrl)
        })
      })
    })
    return () => {
      alive = false
      unobserve()
    }
  }, [wantLegacy, meta, load])

  // a PDF's page is shown from its top (the title), and a grid tile says it's a PDF
  const pdf = isPdfFile(meta.mime, meta.name)
  const cls = pdf ? `${className} thumb-page` : className
  const badge = pdf && hiRes ? <span className="tile-badge tile-badge-pdf" aria-hidden="true">{t('format.mime.pdf')}</span> : null
  if (sharp) return <><img className={cls} src={sharp} alt="" draggable={false} />{badge}</>
  const src = isSafeThumb(meta.thumb) ? meta.thumb : lazy ?? undefined
  if (!isSafeThumb(src)) {
    return wantSharp || wantLegacy ? <span ref={imgRef} className="thumb-pending">{fallback}</span> : fallback
  }
  return <><img ref={(el) => { imgRef.current = el }} className={cls} src={src} alt="" loading="lazy" draggable={false} />{badge}</>
})

// ─── Preview classification ───────────────────────────────────────────

export const PREVIEW_MAX_BYTES = 100 * 1024 * 1024
const TEXT_MAX_BYTES = 2 * 1024 * 1024
const TEXT_EXTS = [
  'txt', 'md', 'csv', 'json', 'log', 'yml', 'yaml', 'toml', 'xml', 'ini',
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'py', 'rs', 'go', 'c', 'h', 'cpp', 'java',
  'sh', 'css', 'sql', 'sol',
]
const HTML_EXTS = ['html', 'htm', 'xhtml']
const MARKDOWN_EXTS = ['md', 'markdown']

export type PreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'html' | 'markdown' | 'text' | 'none'

export function previewKind(meta: FileMeta, data?: Uint8Array): PreviewKind {
  const ext = meta.name.split('.').pop()?.toLowerCase() ?? ''
  const m = meta.mime
  if (m.startsWith('image/')) return 'image'
  if (m.startsWith('video/')) return 'video'
  if (m.startsWith('audio/')) return 'audio'
  if (m === 'application/pdf' || ext === 'pdf') {
    // only hand bytes to the PDF viewer if they really are a PDF
    if (!data) return 'pdf'
    const head = new TextDecoder().decode(data.subarray(0, 5))
    return head === '%PDF-' ? 'pdf' : 'none'
  }
  if ((m === 'text/html' || HTML_EXTS.includes(ext)) && meta.size <= TEXT_MAX_BYTES) return 'html'
  if ((m === 'text/markdown' || MARKDOWN_EXTS.includes(ext)) && meta.size <= TEXT_MAX_BYTES) return 'markdown'
  if ((m.startsWith('text/') || m.includes('json') || TEXT_EXTS.includes(ext)) && meta.size <= TEXT_MAX_BYTES) {
    return 'text'
  }
  return 'none'
}

/** Can this file be previewed at all (before downloading it)? */
export function canPreview(meta: FileMeta): boolean {
  return meta.size <= PREVIEW_MAX_BYTES && previewKind(meta) !== 'none'
}
