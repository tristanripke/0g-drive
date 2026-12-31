import { useEffect, useRef, useSyncExternalStore } from 'react'
import {
  lastUsedWallet,
  pickerMode,
  resolvePicker,
  subscribePicker,
  subscribeWallets,
  walletSnapshot,
} from './walletDiscovery'
import { closeOnBackdrop } from './backdrop'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'

/** The "choose a wallet" picker chooseWallet() opens when several are installed.
 *  When opened from the Start screen (`inline`), it replaces the start card in place inside
 *  `.main.start-stage` as a step card with a Back button. When opened from inside the Drive or
 *  ShareVisitorView (modal fallback), it renders as a modal dialog without auto-focusing an option. */
export function WalletPicker({ inline = false }: { inline?: boolean }) {
  const { t } = useI18n()
  const mode = useSyncExternalStore(subscribePicker, pickerMode)
  const open = inline ? mode === 'inline' : mode === 'modal'
  const wallets = useSyncExternalStore(subscribeWallets, walletSnapshot)
  const dialogRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)

  useModalLayer(dialogRef, {
    active: !inline && open,
    initialFocus: () => dialogRef.current,
  })
  useSheetDrag(dialogRef, {
    active: !inline && open,
    onClose: () => resolvePicker(null),
  })

  useEffect(() => {
    if (!inline || !open) return
    if (!cardRef.current?.contains(document.activeElement)) {
      titleRef.current?.focus({ preventScroll: true })
    }
  }, [inline, open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') resolvePicker(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  if (!open) return null
  const last = lastUsedWallet()

  const list = (
    <>
      <ul className="wallet-list">
        {wallets.map((w) => (
          <li key={w.id}>
            <button type="button" className="wallet-option" onClick={() => resolvePicker(w)}>
              {w.icon ? (
                <img
                  className={`wallet-icon${/metamask/i.test(w.name) ? ' wallet-metamask' : ''}`}
                  src={w.icon}
                  alt=""
                  width={32}
                  height={32}
                />
              ) : (
                <span className="wallet-icon-fallback" aria-hidden="true">
                  <Icon name="wallet" className="wallet-icon-glyph" />
                </span>
              )}
              <span className="wallet-name">
                {w.name}
                {w.hint && <span className="wallet-hint">{w.hint}</span>}
              </span>
              {w.id === last && <span className="wallet-last">{t('wallet.picker.lastUsed')}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small-print">{t('wallet.picker.note')}</p>
    </>
  )

  if (inline) {
    return (
      <main className="main start-stage steps">
        <section
          ref={cardRef}
          className="step-card wallet-picker"
          aria-labelledby="wallet-picker-title"
        >
          <p className="step-back">
            <button type="button" className="link" onClick={() => resolvePicker(null)}>
              <Icon name="back" />
              {t('common.back')}
            </button>
          </p>
          <div className="step-body">
            <h1 id="wallet-picker-title" ref={titleRef} tabIndex={-1}>
              {t('wallet.picker.title')}
            </h1>
            {list}
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => resolvePicker(null))}>
      <div
        ref={dialogRef}
        className="modal step-card wallet-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-picker-title"
        tabIndex={-1}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <div className="step-body">
          <h2 id="wallet-picker-title">{t('wallet.picker.title')}</h2>
          {list}
          <div className="modal-actions">
            <button type="button" className="btn tray-close" onClick={() => resolvePicker(null)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
