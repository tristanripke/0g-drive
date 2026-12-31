import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { FileMeta } from '@0gdrive/core'
import { closeOnBackdrop } from './backdrop'
import { DAY_MS, fmtDateTime } from './format'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'
import { SHARE_DAYS } from './v2drive'

export function ShareDialog({
  file,
  days,
  onChangeDays,
  busy,
  error,
  link,
  expiresAt,
  onCreate,
  onCopyAndClose,
  onClose,
}: {
  file: FileMeta
  days: number
  onChangeDays: (d: number) => void
  busy: string | null
  error: string | null
  link: string | null
  expiresAt: number | null
  onCreate: () => void
  onCopyAndClose: () => void
  onClose: () => void
}) {
  const { t, tp } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const segRef = useRef<HTMLDivElement>(null)
  useModalLayer(dialogRef, { active: true })
  useSheetDrag(dialogRef, { active: busy === null, onClose })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busy === null) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const endDate = fmtDateTime(expiresAt ?? Date.now() + days * DAY_MS)

  const onSegKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (busy !== null) return
    const idx = SHARE_DAYS.indexOf(days as (typeof SHARE_DAYS)[number])
    let next = idx
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % SHARE_DAYS.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + SHARE_DAYS.length) % SHARE_DAYS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = SHARE_DAYS.length - 1
    else return
    e.preventDefault()
    onChangeDays(SHARE_DAYS[next])
    const buttons = segRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    buttons?.[next]?.focus()
  }

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => busy === null && onClose())}>
      <div
        ref={dialogRef}
        className="modal share-view"
        role="dialog"
        aria-modal="true"
        aria-label={link ? t('share.linkTitle', { name: file.name }) : t('share.createTitle', { name: file.name })}
        tabIndex={-1}
      >
        <div className="sheet-grab" aria-hidden="true" />
        {!link ? (
          <>
            <h2>{t('share.createTitle', { name: file.name })}</h2>
            <div className="banner warn">
              <Icon name="alert" />
              <span>{t('share.warning')}</span>
            </div>
            <div className="field-row share-days">
              <span className="field-label" id="share-days-label">
                {t('share.expires')}
              </span>
              <div
                ref={segRef}
                className="segmented"
                role="radiogroup"
                aria-labelledby="share-days-label"
                onKeyDown={onSegKeyDown}
              >
                {SHARE_DAYS.map((d) => {
                  const checked = d === days
                  return (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked ? 0 : -1}
                      disabled={busy !== null}
                      onClick={() => onChangeDays(d)}
                    >
                      {tp('share.days', d)}
                    </button>
                  )
                })}
              </div>
              <small>{t('share.expiresNote', { date: endDate })}</small>
            </div>
            <p className="small-print">{t('share.downloadCost')}</p>
            {error && (
              <p className="error-text" role="alert">
                <Icon name="alert" />
                {error}
              </p>
            )}
            <div className="modal-actions">
              <button className="btn" type="button" disabled={busy !== null} onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button className="btn primary" type="button" disabled={busy !== null} onClick={onCreate}>
                {busy ?? t('share.createLink')}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2>{t('share.linkTitle', { name: file.name })}</h2>
            <div className="share-link-box">
              <input
                className="key-input wide mono"
                readOnly
                aria-label={t('share.linkFieldAria')}
                value={link}
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
            <p className="small-print">{t('share.expiresOn', { date: endDate })}</p>
            <div className="modal-actions">
              <button className="btn tray-close" type="button" onClick={onClose}>
                {t('common.done')}
              </button>
              <button className="btn primary" type="button" onClick={onCopyAndClose}>
                <Icon name="copy" />
                {t('share.copyAndClose')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
