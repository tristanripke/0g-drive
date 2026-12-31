import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { useI18n } from './i18n'

export type ToastKind = 'undo' | 'confirm' | 'download' | 'save' | 'error' | 'copy'

export interface ToastMsg {
  kind?: ToastKind
  text: string
  error?: boolean
  progress?: number
  /** a button on it, e.g. Undo; the toast closes when it's pressed */
  action?: { label: string; run: () => void }
  /** how long it shows, if not the usual */
  ms?: number
}

export interface ActiveToast extends ToastMsg {
  id: number
  kind: ToastKind
}

const SHOW_MS = 12_000
const ERROR_MS = 12_000
const MAX_TOASTS = 2

export function useToast() {
  const [toasts, setToasts] = useState<ActiveToast[]>([])
  const nextId = useRef(0)

  const show = useCallback((t: ToastMsg) => {
    const kind: ToastKind = t.kind ?? (t.error ? 'error' : t.action ? 'undo' : 'confirm')
    const id = ++nextId.current
    setToasts((prev) => {
      const rest = prev.filter((item) => item.kind !== kind)
      return [...rest, { ...t, id, kind }].slice(-MAX_TOASTS)
    })
    return id
  }, [])

  const close = useCallback((id?: number) => {
    setToasts((prev) => (id === undefined ? [] : prev.filter((item) => item.id !== id)))
  }, [])

  const closeKind = useCallback((kind: ToastKind) => {
    setToasts((prev) => prev.filter((item) => item.kind !== kind))
  }, [])

  return { toasts, show, close, closeKind }
}

function ToastItem({
  toast,
  onClose,
}: {
  toast: ActiveToast
  onClose: (id: number) => void
}) {
  const { t } = useI18n()
  const [paused, setPaused] = useState(false)
  const itemRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = itemRef.current
    if (!el) return
    const pause = () => setPaused(true)
    const resume = () => setPaused(false)
    const onFocusOut = (e: FocusEvent) => {
      if (!el.contains(e.relatedTarget as Node | null)) setPaused(false)
    }
    el.addEventListener('mouseenter', pause)
    el.addEventListener('mouseleave', resume)
    el.addEventListener('focusin', pause)
    el.addEventListener('focusout', onFocusOut)
    return () => {
      el.removeEventListener('mouseenter', pause)
      el.removeEventListener('mouseleave', resume)
      el.removeEventListener('focusin', pause)
      el.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  useEffect(() => {
    if (paused || toast.progress !== undefined) return
    const ms = toast.ms ?? (toast.error ? ERROR_MS : SHOW_MS)
    const timer = setTimeout(() => onClose(toast.id), ms)
    return () => clearTimeout(timer)
  }, [toast, paused, onClose])

  return (
    <div ref={itemRef} className={`toast${toast.error ? ' error' : ''}`}>
      {toast.error && (
        <svg className="toast-icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7.5v5.5M12 16.5v.01" />
        </svg>
      )}
      <span className="toast-text">
        {toast.text}
        {toast.progress !== undefined && (
          <span className="upload-progress" aria-hidden="true">
            <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, toast.progress)) / 100})` }} />
          </span>
        )}
      </span>
      <span className="toast-acts">
        {toast.action && (
          <button
            className="toast-btn"
            type="button"
            onClick={() => {
              onClose(toast.id)
              toast.action?.run()
            }}
          >
            {toast.action.label}
          </button>
        )}
        <button className="toast-close" type="button" onClick={() => onClose(toast.id)} aria-label={t('common.dismiss')}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </span>
    </div>
  )
}

export const ToastStack = memo(function ToastStack({
  toasts,
  onClose,
}: {
  toasts: ActiveToast[]
  onClose: (id: number) => void
}) {
  const latestRef = useRef(toasts)
  latestRef.current = toasts

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.key.toLowerCase() !== 'z') return
      const actionable = latestRef.current.findLast((t) => t.action)
      if (!actionable?.action) return
      e.preventDefault()
      onClose(actionable.id)
      actionable.action.run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const polite = toasts.filter((toast) => !toast.error)
  const assertive = toasts.filter((toast) => toast.error)

  return (
    <div className={toasts.length > 0 ? 'toast-stack has-items' : 'toast-stack'}>
      <div className="toast-stack-region" role="status" aria-live="polite" aria-atomic="false">
        {polite.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={onClose} />
        ))}
      </div>
      <div className="toast-stack-region" role="alert" aria-live="assertive" aria-atomic="false">
        {assertive.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={onClose} />
        ))}
      </div>
    </div>
  )
})
