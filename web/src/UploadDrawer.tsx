import { memo, useCallback, useEffect, useRef } from 'react'
import { drawerMotionTiming, prefersReducedMotion } from './dockMotion'
import { useI18n, type PlainMessageKey } from './i18n'
import { Icon } from './icons'
import { classifyUploadQueue, TrayTimer, type UploadItemState } from './trayTimer'

export interface QueueItem {
  id: string
  name: string
  path?: string
  size: number
  state: UploadItemState
  message?: string
  percent?: number
  // what a running upload does while it counts its percent
  phase?: 'preparing' | 'hashing' | 'storing'
  fundable?: boolean
}

const PHASE_PERCENT: Record<NonNullable<QueueItem['phase']>, PlainMessageKey> = {
  preparing: 'upload.state.preparingPercent',
  hashing: 'upload.state.hashingPercent',
  storing: 'upload.state.storingPercent',
}

const HOLDING_PARTS = '.bottom-dock :is(.selection-bar, .upload-drawer)'
const COVERING_SHEET = ':is(.assist-panel, .suggest-panel)[aria-modal="true"]'

function focusFileListControl(): void {
  const candidates = document.querySelectorAll<HTMLElement>(
    '.files-pane :is(.fname-btn, .folder-open, .tile-media, input[type="checkbox"]), [data-focus-place]'
  )
  for (const el of candidates) {
    if (el.getClientRects().length > 0 && !el.closest('[inert]') && !el.matches(':disabled')) {
      el.focus({ preventScroll: true })
      return
    }
  }
}

export const UploadDrawer = memo(function UploadDrawer({
  queue,
  open,
  coveringSheet = false,
  onToggleOpen,
  onClear,
  onAddFunds,
  onAnnounce,
}: {
  queue: QueueItem[]
  open: boolean
  coveringSheet?: boolean
  onToggleOpen: () => void
  onClear: () => void
  onAddFunds: () => void
  onAnnounce?: (message: string) => void
}) {
  const { t, tp, renderWithSlots, formatNumber } = useI18n()
  const drawerRef = useRef<HTMLElement>(null)
  const summary = classifyUploadQueue(queue)
  const { total, doneCount, failedCount, finished, succeeded } = summary

  // Announce start, completion, and failure via the page's outer status region so the
  // completion announcement persists after the drawer auto-dismisses.
  const lastAnnouncedKeyRef = useRef<string | null>(null)
  useEffect(() => {
    if (!onAnnounce || total === 0) {
      lastAnnouncedKeyRef.current = null
      return
    }
    const phaseKey = !finished
      ? `active:${total}`
      : failedCount > 0
        ? `failed:${doneCount}/${total}:${failedCount}`
        : `done:${total}`
    if (lastAnnouncedKeyRef.current === phaseKey) return
    lastAnnouncedKeyRef.current = phaseKey
    const msg = finished
      ? failedCount > 0
        ? tp('upload.announceFailed', failedCount, {
            done: formatNumber(doneCount),
            total: formatNumber(total),
          })
        : tp('upload.announceDone', total)
      : tp('upload.announceProgress', total)
    onAnnounce(msg)
  }, [onAnnounce, total, doneCount, failedCount, finished, tp, formatNumber])

  // Auto-dismiss 4 s after every file succeeds (mirrors tray-timer.js + upload-tray.js)
  const manualKeepOpenRef = useRef(false)
  const fadeRef = useRef<Animation | null>(null)
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const keyboardLastRef = useRef(false)
  const onClearRef = useRef(onClear)
  onClearRef.current = onClear
  const finishedRef = useRef(finished)
  finishedRef.current = finished

  const stopFade = useCallback(() => {
    fadeRef.current?.cancel()
    fadeRef.current = null
  }, [])

  const finishClose = useCallback(() => {
    const tray = drawerRef.current
    const hadFocus = Boolean(tray?.contains(document.activeElement))
    fadeRef.current = null
    manualKeepOpenRef.current = false
    pointerRef.current = null
    keyboardLastRef.current = false
    onClearRef.current()
    if (hadFocus) {
      requestAnimationFrame(() => focusFileListControl())
    }
  }, [])

  const timerRef = useRef<TrayTimer | null>(null)
  if (!timerRef.current) {
    timerRef.current = new TrayTimer(() => {
      const tray = drawerRef.current
      if (!tray) return
      if (prefersReducedMotion() || typeof tray.animate !== 'function') {
        finishClose()
        return
      }
      const anim = tray.animate({ opacity: [1, 0] }, { ...drawerMotionTiming(tray), fill: 'forwards' })
      fadeRef.current = anim
      anim.onfinish = () => {
        if (fadeRef.current !== anim) return
        finishClose()
      }
    })
  }

  const refreshHolds = useCallback(() => {
    const timer = timerRef.current
    if (!timer) return
    const hold = (reason: string, on: boolean) => {
      if (on) stopFade()
      timer.hold(reason, on)
    }
    const pointer = pointerRef.current
    const under = pointer ? document.elementFromPoint(pointer.x, pointer.y) : null
    const hovered = Boolean(document.querySelector('.upload-drawer:hover, .selection-bar:hover'))
    hold('pointer', hovered || Boolean(under?.closest(HOLDING_PARTS)))
    hold('keyboard focus', keyboardLastRef.current && Boolean(document.activeElement?.closest(HOLDING_PARTS)))
    hold('hidden tab', document.hidden)
    hold('covering sheet', coveringSheet || Boolean(document.querySelector(COVERING_SHEET)))
  }, [coveringSheet, stopFade])

  // Arm/disarm timer when queue state changes
  const queueSig = queue.map((r) => `${r.id}:${r.state}`).join(',')
  useEffect(() => {
    const timer = timerRef.current
    if (!timer) return
    if (!queueSig || total === 0 || !succeeded) {
      stopFade()
      manualKeepOpenRef.current = false
      timer.arm(false)
      return
    }
    if (!manualKeepOpenRef.current) {
      stopFade()
      timer.arm(true)
    }
    refreshHolds()
  }, [total, succeeded, queueSig, stopFade, refreshHolds])

  useEffect(() => {
    refreshHolds()
  }, [refreshHolds])

  // Track pointer, keyboard focus, tab visibility, and resize holds while tray is mounted
  useEffect(() => {
    if (total === 0) {
      pointerRef.current = null
      keyboardLastRef.current = false
      return
    }
    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY }
      refreshHolds()
    }
    const onPointerDown = (e: PointerEvent) => {
      keyboardLastRef.current = false
      pointerRef.current = { x: e.clientX, y: e.clientY }
      refreshHolds()
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        pointerRef.current = null
        refreshHolds()
      }
    }
    const onPointerClear = () => {
      pointerRef.current = null
      refreshHolds()
    }
    const onKeyDownCapture = () => {
      keyboardLastRef.current = true
      refreshHolds()
    }
    const onFocusOut = () => queueMicrotask(refreshHolds)
    document.addEventListener('pointermove', onPointerMove)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('pointerup', onPointerUp)
    document.addEventListener('pointercancel', onPointerClear)
    document.documentElement.addEventListener('pointerleave', onPointerClear)
    document.addEventListener('keydown', onKeyDownCapture, true)
    document.addEventListener('focusin', refreshHolds)
    document.addEventListener('focusout', onFocusOut)
    document.addEventListener('visibilitychange', refreshHolds)
    window.addEventListener('resize', refreshHolds)
    return () => {
      document.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('pointerup', onPointerUp)
      document.removeEventListener('pointercancel', onPointerClear)
      document.documentElement.removeEventListener('pointerleave', onPointerClear)
      document.removeEventListener('keydown', onKeyDownCapture, true)
      document.removeEventListener('focusin', refreshHolds)
      document.removeEventListener('focusout', onFocusOut)
      document.removeEventListener('visibilitychange', refreshHolds)
      window.removeEventListener('resize', refreshHolds)
    }
  }, [total, refreshHolds])

  // Dispose timer & fade on unmount
  useEffect(() => {
    const timer = timerRef.current
    return () => {
      stopFade()
      timer?.dispose()
    }
  }, [stopFade])

  // Alt+Shift+U shortcut to focus the drawer
  useEffect(() => {
    if (total === 0) return
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.key.toLowerCase() !== 'u') return
      e.preventDefault()
      const btn = drawerRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')
      btn?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [total])

  const handleToggle = useCallback(() => {
    if (finishedRef.current) {
      manualKeepOpenRef.current = true
      stopFade()
      timerRef.current?.arm(false)
    }
    onToggleOpen()
  }, [onToggleOpen, stopFade])

  const handleManualClear = useCallback(() => {
    stopFade()
    timerRef.current?.arm(false)
    finishClose()
  }, [stopFade, finishClose])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLElement>) => {
      if (e.key !== 'Escape') return
      const tray = drawerRef.current
      if (!tray) return
      const clearBtn = tray.querySelector<HTMLButtonElement>('.upload-drawer-clear')
      const collapseBtn = tray.querySelector<HTMLButtonElement>('.upload-drawer-toggle[aria-expanded="true"]')
      const control = clearBtn ?? collapseBtn
      if (!control) return
      e.preventDefault()
      e.stopPropagation()
      control.click()
    },
    []
  )

  const rowStateLabel = (row: QueueItem) => {
    if (row.state === 'done') {
      return (
        <>
          <Icon name="check" />
          {t('upload.state.done')}
        </>
      )
    }
    if (row.state === 'error') {
      return (
        <>
          <Icon name="alert" />
          {t('upload.state.failed')}
        </>
      )
    }
    if (row.state === 'sealing') {
      return row.message ?? t('upload.state.sealing')
    }
    if (row.state === 'registering') {
      return row.message ?? t('upload.state.registering')
    }
    if (row.state === 'uploading') {
      if (row.percent !== undefined && row.phase) {
        return t(PHASE_PERCENT[row.phase], { percent: formatNumber(row.percent) })
      }
      return row.message ?? t('upload.state.uploading')
    }
    return t('upload.state.queued')
  }

  if (total === 0) return null

  let percent: number | undefined
  if (!finished) {
    const sum = queue.reduce((acc, r) => {
      if (r.state === 'done' || r.state === 'error' || r.state === 'cancelled') return acc + 100
      if (r.state === 'sealing' || r.state === 'registering') return acc + 95
      if (r.state === 'uploading') return acc + (r.percent ?? 5)
      return acc
    }, 0)
    percent = Math.round(sum / total)
  }

  const head = finished
    ? failedCount > 0
      ? tp('upload.headFailed', failedCount, {
          done: formatNumber(doneCount),
          total: formatNumber(total),
        })
      : tp('upload.headDone', total)
    : t('upload.headProgress', {
        current: formatNumber(Math.min(doneCount + failedCount + 1, total)),
        total: formatNumber(total),
        percent: formatNumber(percent ?? 0),
      })

  return (
    <section
      className={`upload-drawer${open ? ' open' : ''}`}
      ref={drawerRef}
      aria-label={t('upload.region')}
      onKeyDown={handleKeyDown}
    >
      <div className="upload-drawer-body" id="upload-list" aria-hidden={!open}>
        <div className="upload-drawer-rows">
          {queue.map((row) => (
            <div key={row.id} className={`upload-drawer-row queue-item${row.state === 'error' ? ' q-error' : ''}`}>
              <span className="q-name" title={row.name}>
                {row.name}
              </span>
              <span className={`q-state s-${row.state}`}>{rowStateLabel(row)}</span>
              {row.state === 'uploading' && row.percent !== undefined && (
                <span className="upload-progress" aria-hidden="true">
                  <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, row.percent)) / 100})` }} />
                </span>
              )}
              {row.state === 'error' && (
                <p className="error-text">
                  <Icon name="alert" />
                  {row.fundable
                    ? renderWithSlots('upload.errorFundable', {
                        action: (
                          <button type="button" className="link in-text" onClick={onAddFunds}>
                            {t('common.addFunds')}
                          </button>
                        ),
                      })
                    : t('upload.errorGeneric', { message: row.message ?? t('upload.errorFallback') })}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="upload-drawer-head">
        <div className="upload-drawer-state">
          <span>{head}</span>
          {percent !== undefined && (
            <span className="upload-progress" aria-hidden="true">
              <i style={{ transform: `scaleX(${Math.max(0, Math.min(100, percent)) / 100})` }} />
            </span>
          )}
        </div>
        <button
          className="btn small ghost icon-only upload-drawer-toggle"
          type="button"
          onClick={handleToggle}
          aria-label={t('upload.listLabel')}
          title={open ? t('upload.hideUploads') : t('upload.showUploads')}
          aria-expanded={open}
          aria-controls="upload-list"
        >
          <Icon name="caretUp" />
        </button>
        {finished && (
          <button
            className="btn small ghost icon-only upload-drawer-clear"
            type="button"
            onClick={handleManualClear}
            aria-label={t('upload.clearListAria')}
            title={t('upload.clearListTitle')}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
    </section>
  )
})
