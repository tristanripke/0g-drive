import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FileMeta } from '@0gdrive/core'
import { PdfPages } from './PdfPages'
import { HtmlPreview } from './HtmlPreview'
import { MarkdownPreview } from './MarkdownPreview'
import { closeOnBackdrop } from './backdrop'
import { fmtDay, fmtSize, shortHash } from './format'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { loadPdfjs } from './pdfjs'
import { PREVIEW_MAX_BYTES, previewKind, type BytesLoader } from './Preview'
import { isSvgMime, normalizeMime, SVG_PREVIEW_CSP, inertSvgDocument } from './previewSanitize'
import { useModalLayer } from './useModalLayer'

export function PreviewModal({
  meta,
  load,
  onDownload,
  onDirectDownload,
  onShare,
  onClose,
}: {
  meta: FileMeta
  load: BytesLoader
  onDownload: (data: Uint8Array) => void
  onDirectDownload?: (meta: FileMeta) => void
  onShare?: (meta: FileMeta) => void
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  useModalLayer(dialogRef, { active: true })

  const [data, setData] = useState<Uint8Array | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progressMsg, setProgressMsg] = useState<string | null>(null)
  const [progressPct, setProgressPct] = useState<number | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [text, setText] = useState<string | null>(null)
  const tooBig = meta.size > PREVIEW_MAX_BYTES
  const initialKind = previewKind(meta)
  const unpreviewable = !tooBig && initialKind === 'none'

  useEffect(() => {
    setData(null)
    setError(null)
    setUrl(null)
    setText(null)
    setProgressMsg(null)
    setProgressPct(null)
    if (tooBig || unpreviewable) return
    if (initialKind === 'pdf') {
      void loadPdfjs().catch(() => undefined)
    }
    let alive = true
    load(meta, (msg, pct) => {
      if (!alive) return
      if (pct !== undefined) {
        setProgressPct(pct)
        setProgressMsg(null)
      } else {
        setProgressPct(null)
        setProgressMsg(msg)
      }
    })
      .then((bytes) => {
        if (alive) setData(bytes)
      })
      .catch((err) => {
        if (alive) setError((err as Error).message)
      })
    return () => {
      alive = false
    }
  }, [meta, load, tooBig, unpreviewable, initialKind])

  const kind = data ? previewKind(meta, data) : initialKind

  useEffect(() => {
    if (!data) return
    if (kind === 'text' || kind === 'html' || kind === 'markdown' || kind === 'svg') {
      setText(new TextDecoder('utf-8', { fatal: false }).decode(data))
      setUrl(null)
      return
    }
    if (kind === 'none' || kind === 'pdf') return
    // HTML, SVG, and PDF never receive same-origin blob: URLs: HTML/SVG render in
    // sandbox="" srcDoc iframes and PDFs render onto canvas pages via PdfPages.
    const type = normalizeMime(meta.mime)
    if (isSvgMime(type)) return
    const u = URL.createObjectURL(new Blob([data as unknown as BlobPart], { type }))
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [data, kind, meta.mime])

  const svgDoc = useMemo(
    () => (kind === 'svg' && text !== null ? inertSvgDocument(text) : null),
    [kind, text]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  let body: ReactNode
  if (tooBig) {
    body = <p className="preview-note">{t('preview.tooBig', { size: fmtSize(meta.size) })}</p>
  } else if (unpreviewable) {
    body = <p className="preview-note">{t('preview.unsupported')}</p>
  } else if (error) {
    body = <p className="error-text"><Icon name="alert" />{error}</p>
  } else if (!data) {
    const progressLabel =
      progressPct !== null
        ? t('preview.loadingPercent', { percent: formatNumber(progressPct) })
        : progressMsg ?? t('preview.loading')
    body = (
      <div className="preview-loading">
        <span className="spinner" aria-hidden="true" />
        <span>{progressLabel}</span>
      </div>
    )
  } else if (kind === 'text' && text !== null) {
    body = <pre className="preview-text">{text}</pre>
  } else if (kind === 'html' && text !== null) {
    body = <HtmlPreview source={text} name={meta.name} />
  } else if (kind === 'markdown' && text !== null) {
    body = <MarkdownPreview source={text} name={meta.name} />
  } else if (kind === 'svg' && svgDoc !== null) {
    body = (
      <iframe
        className="preview-svg"
        title={meta.name}
        sandbox=""
        srcDoc={svgDoc}
        referrerPolicy="no-referrer"
        {...{ csp: SVG_PREVIEW_CSP }}
      />
    )
  } else if (kind === 'pdf') {
    body = <PdfPages data={data} name={meta.name} />
  } else if (kind === 'none' || !url) {
    body = <p className="preview-note">{t('preview.unsupportedShort')}</p>
  } else if (kind === 'image') {
    body = <img className="preview-media" src={url} alt={meta.name} />
  } else if (kind === 'video') {
    body = (
      <video className="preview-media" src={url} controls autoPlay={false}>
        <track kind="captions" />
      </video>
    )
  } else if (kind === 'audio') {
    body = (
      <audio className="preview-audio" src={url} controls>
        <track kind="captions" />
      </audio>
    )
  } else {
    body = <p className="preview-note">{t('preview.unsupportedShort')}</p>
  }

  const root = meta.rootHashes[0] ?? ''
  const metaLine = [fmtSize(meta.size), fmtDay(meta.uploadedAt), root ? t('preview.rootHash', { hash: shortHash(root) }) : ''].filter(Boolean).join(' · ')
  const canDownload = Boolean(data) || ((tooBig || unpreviewable) && Boolean(onDirectDownload))

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(onClose)}>
      <div
        ref={dialogRef}
        className="modal preview-modal"
        role="dialog"
        aria-modal="true"
        aria-label={meta.name}
        tabIndex={-1}
      >
        <div className="preview-head">
          <div className="preview-title">
            <span className="preview-name" title={meta.name}>
              {meta.name}
            </span>
            <span className="muted preview-meta" title={root ? t('preview.rootHash', { hash: root }) : metaLine}>
              {metaLine}
            </span>
          </div>
          <div className="preview-actions">
            <button
              className="btn small"
              type="button"
              disabled={!canDownload}
              onClick={() => {
                if (data) onDownload(data)
                else onDirectDownload?.(meta)
              }}
              aria-label={t('common.download')}
              title={t('common.download')}
            >
              <Icon name="download" />
              <span className="label">{t('common.download')}</span>
            </button>
            {onShare && (
              <button
                className="btn small"
                type="button"
                disabled={!meta.wrappedKey}
                onClick={() => onShare(meta)}
                aria-label={t('common.share')}
                title={t('common.share')}
              >
                <Icon name="share" />
                <span className="label">{t('common.share')}</span>
              </button>
            )}
            <button
              className="btn small icon-only"
              type="button"
              onClick={onClose}
              aria-label={t('preview.close')}
              title={t('preview.close')}
            >
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div className="preview-body">{body}</div>
      </div>
    </div>
  )
}

export default PreviewModal
