import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  WALLET_APPS,
  cancelWalletConnect,
  connectLink,
  connectingVia,
  subscribeWc,
  walletAppLink,
  wcDebugEnabled,
  wcDebugLog,
  wcState,
} from './walletConnect'
import { isTouchDevice } from './OpenInWallet'
import { closeOnBackdrop } from './backdrop'
import { useI18n } from './i18n'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'

/** The pairing link as a QR code (SVG path, dark modules on white). */
function QrCode({ text }: { text: string }) {
  const { t } = useI18n()
  const [qrData, setQrData] = useState<{ size: number; path: string } | null>(null)
  useEffect(() => {
    let alive = true
    void import('qrcode-generator').then(({ default: qrcode }) => {
      if (!alive) return
      const qr = qrcode(0, 'M')
      qr.addData(text)
      qr.make()
      const n = qr.getModuleCount()
      let d = ''
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
      setQrData({ size: n, path: d })
    })
    return () => {
      alive = false
    }
  }, [text])
  if (!qrData) return <div className="wc-qr" aria-hidden="true" />
  // a 4-module quiet zone, as scanners expect
  return (
    <svg className="wc-qr" viewBox={`-4 -4 ${qrData.size + 8} ${qrData.size + 8}`} role="img" aria-label={t('wc.qrAria')} shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={qrData.size + 8} height={qrData.size + 8} fill="#fff" />
      <path d={qrData.path} fill="#000" />
    </svg>
  )
}

/**
 * WalletConnect, in the page: the QR code (laptop) or wallet-app links
 * (phone) while pairing, and a "approve in your wallet" bar while a request
 * waits in a wallet that isn't in this browser.
 */
export function WalletConnectDialog() {
  const { t, renderWithSlots } = useI18n()
  const s = useSyncExternalStore(subscribeWc, wcState)
  const [copied, setCopied] = useState(false)
  const [showQr, setShowQr] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  useModalLayer(dialogRef, { active: Boolean(s.uri) })
  useSheetDrag(dialogRef, { active: Boolean(s.uri), onClose: cancelWalletConnect })
  const touch = isTouchDevice()

  useEffect(() => {
    if (!s.uri) {
      setCopied(false)
      setShowQr(false)
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelWalletConnect()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [s.uri])

  if (s.uri) {
    const uri = s.uri
    const copy = () => void navigator.clipboard?.writeText(uri).then(() => setCopied(true), () => undefined)
    return (
      <div className="modal-backdrop" {...closeOnBackdrop(cancelWalletConnect)}>
        <div
          ref={dialogRef}
          className="modal wc-dialog"
          role="dialog"
          aria-modal="true"
          aria-label={t('wc.dialogAria')}
          tabIndex={-1}
        >
          <div className="sheet-grab" aria-hidden="true" />
          {touch ? (
            <>
              <h2>{t('wc.connectAppTitle')}</h2>
              {s.waitingFor ? (
                <p className="wc-waiting">{t('wc.approveWaiting', { wallet: s.waitingFor })}</p>
              ) : (
                <p className="muted">{t('wc.choosePhone')}</p>
              )}
              <div className="wallet-apps">
                {WALLET_APPS.map((app) => (
                  <a key={app.id} className="btn wallet-app" href={connectLink(app, uri)} rel="noopener" onClick={() => connectingVia(app)}>
                    {app.name}
                  </a>
                ))}
              </div>
              <p className="muted small-print">
                {renderWithSlots('wc.otherTouchFoot', {
                  copy: (
                    <button className="link" type="button" onClick={copy}>
                      {copied ? t('share.linkCopied') : t('wc.copyConnectionLink')}
                    </button>
                  ),
                  qr: (
                    <button className="link" type="button" onClick={() => setShowQr((v) => !v)}>
                      {showQr ? t('wc.hideQr') : t('wc.showQr')}
                    </button>
                  ),
                })}
              </p>
              {showQr && <QrCode text={s.uri} />}
            </>
          ) : (
            <>
              <h2>{t('wc.scanTitle')}</h2>
              <QrCode text={s.uri} />
              <p className="muted">{t('wc.scanDesc')}</p>
              <p className="muted small-print">
                {renderWithSlots('wc.otherDesktopFoot', {
                  copy: (
                    <button className="link" type="button" onClick={copy}>
                      {copied ? t('share.linkCopied') : t('wc.copyConnectionLink')}
                    </button>
                  ),
                })}
              </p>
            </>
          )}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={cancelWalletConnect}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (s.pending > 0) {
    const link = touch ? walletAppLink() : null
    const who = s.peer ?? t('wc.yourWallet')
    return (
      <div className="wc-approve" role="status">
        <span>{touch ? t('wc.approveTouch', { wallet: who }) : t('wc.approveDesktop', { wallet: who })}</span>
        {link && (
          <a className="btn primary" href={link} target="_blank" rel="noopener noreferrer">
            {t('wc.openWallet', { wallet: who })}
          </a>
        )}
      </div>
    )
  }
  return null
}

/** With ?debug=wc: WalletConnect's log on the page, for a phone without a console. */
export function WalletConnectDebug() {
  const { t } = useI18n()
  const enabled = wcDebugEnabled()
  const [, setTick] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!enabled) return
    return subscribeWc(() => setTick((tk) => tk + 1))
  }, [enabled])
  if (!enabled) return null
  const lines = wcDebugLog()
  const copy = () => {
    void navigator.clipboard?.writeText(lines.join('\n')).then(() => setCopied(true))
  }
  return (
    <section className="wc-debug" aria-label={t('wc.debugTitle')}>
      <div className="wc-debug-head">
        <strong>{t('wc.debugTitle')}</strong>
        <button className="btn small" type="button" onClick={copy}>
          {copied ? t('common.copied') : t('common.copy')}
        </button>
      </div>
      <pre>{lines.slice(-80).join('\n') || t('wc.debugEmpty')}</pre>
    </section>
  )
}
