import { memo, useEffect, useState } from 'react'
import { formatNumber, t, useI18n } from './i18n'

export interface ModelStatus {
  /** true while model files download or initialize */
  loading: boolean
  /** 0–100 by bytes across this session's downloads; only goes up */
  percent?: number
  loadedBytes?: number
  totalBytes?: number
  bytesPerSec?: number
  /** a stalled download is being resumed */
  reconnecting?: boolean
  /** downloads currently go through the app's server */
  viaServer?: boolean
  /** the last load failed; search falls back to names */
  error?: string
}

/**
 * Why the models didn't load, in words a user can act on — shown on the
 * page and in Activity, not only in a tooltip (phones show no tooltips).
 * The raw reason is kept after a known cause, for reports.
 */
export function modelErrorReason(raw: string): string {
  const r = raw.trim()
  const known: [RegExp, () => string][] = [
    [/out of memory|\boom\b|memory access out of bounds|could not allocate|allocation failed|cannot allocate|array buffer allocation|wasm memory/i, () => t('search.err.memory')],
    [/quota|storage.*full|no space/i, () => t('search.err.storage')],
    [/failed to fetch|networkerror|network error|load failed|timed? ?out|status (4|5)\d\d|\b(404|429|502|503|504)\b|could not download|download/i, () => t('search.err.download')],
    [/webassembly|wasm|simd|instantiate/i, () => t('search.err.wasm')],
  ]
  for (const [re, says] of known) if (re.test(r)) return t('search.err.withDetail', { cause: says(), detail: r.slice(0, 120) })
  return r ? r.slice(0, 160) : t('search.err.unknown')
}

const mb = (b: number) =>
  formatNumber(b / 1048576, {
    minimumFractionDigits: b / 1048576 >= 100 ? 0 : 1,
    maximumFractionDigits: b / 1048576 >= 100 ? 0 : 1,
  })

/** Seconds until the model download finishes, if it can be estimated. */
export function modelEta(s: ModelStatus): number | undefined {
  if (!s.totalBytes || s.loadedBytes === undefined || !s.bytesPerSec) return undefined
  return (s.totalBytes - s.loadedBytes) / s.bytesPerSec
}

/** "AI models 42% · 133 / 318 MB · 2.1 MB/s" (short: "AI 42%"). */
export function describeModelStatus(s: ModelStatus, short = false): string {
  if (!s.loading) return s.error ? t('search.aiOffline') : ''
  if (s.percent === undefined) return short ? t('search.aiShortLoading') : t('search.aiPreparing')
  if (short) return t('search.aiShortPercent', { percent: formatNumber(s.percent) })
  const baseParams = {
    percent: formatNumber(s.percent),
    loaded: mb(s.loadedBytes ?? 0),
    total: mb(s.totalBytes ?? 0),
  }
  if (s.reconnecting) return t('search.aiProgressReconnecting', baseParams)
  if (s.bytesPerSec) {
    if (s.bytesPerSec >= 1048576) return t('search.aiProgressSpeedMb', { ...baseParams, speed: mb(s.bytesPerSec) })
    return t('search.aiProgressSpeedKb', { ...baseParams, speed: formatNumber(Math.round(s.bytesPerSec / 1024)) })
  }
  return t('search.aiProgress', baseParams)
}

export const SearchBox = memo(function SearchBox({
  value,
  onChange,
  onClear,
  searching,
  model,
  onRetry,
}: {
  value: string
  onChange: (v: string) => void
  onClear: () => void
  searching: boolean
  model: ModelStatus
  onRetry?: () => void
}) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  return (
    <div className="searchbox">
      <svg className="searchbox-ico" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M11 4a7 7 0 105.2 11.7L20 19.5M16.2 15.7A7 7 0 0011 4" />
      </svg>
      <input
        type="search"
        placeholder={t('header.searchDrive')}
        value={draft}
        onChange={(e) => {
          const next = e.target.value
          setDraft(next)
          onChange(next)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft('')
            onClear()
          }
        }}
        aria-label={t('header.searchDrive')}
      />
      {model.loading ? (
        <span className="searchbox-status" title={t('search.modelsTooltip')}>
          <span className="spinner" aria-hidden="true" />
          <span className="sb-long">{describeModelStatus(model)}</span>
          <span className="sb-short">{describeModelStatus(model, true)}</span>
        </span>
      ) : searching ? (
        <span className="searchbox-status" title={t('search.searching')}>
          <span className="spinner" aria-hidden="true" />
        </span>
      ) : model.error && onRetry ? (
        <button
          type="button"
          className="searchbox-retry"
          onClick={onRetry}
          title={t('search.modelsFailed', { reason: modelErrorReason(model.error) })}
        >
          {t('search.offlineRetry')}
        </button>
      ) : null}
    </div>
  )
})
