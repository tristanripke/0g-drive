import { useEffect, useState } from 'react'
import { BrowserProvider } from 'ethers'
import {
  unlockShareKey,
  unwrapFileKeyWithPrivateKey,
  type EncryptedSharePayload,
  type FileMeta,
  type SharePayload,
} from '@0gdrive/core'
import { FileIcon } from './fileIcons'
import { fmtDateTime, fmtSize, mimeLabel, shortHash } from './format'
import { Header } from './Header'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { fileOf, saveBytes, saveFile } from './saveFile'
import type { Theme } from './theme'
import { readShared } from './v2drive'
import { chooseWallet, hasWallet, selectWallet } from './wallet'

const ROOT_HASH_RE = /^0x[0-9a-fA-F]{64}$/

class VisitorKnownError extends Error {}

export function ShareVisitorView({
  mode,
  payload,
  onExit,
  theme,
  onToggleTheme,
  log,
}: {
  mode: 'link' | 'encrypted'
  payload: SharePayload | EncryptedSharePayload
  onExit: () => void
  theme: Theme
  onToggleTheme: () => void
  log: (msg: string) => void
}) {
  const { t } = useI18n()
  const [busy, setBusy] = useState<string | null>(null)
  const [keyInput, setKeyInput] = useState('')
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const [ready, setReady] = useState<File | null>(null)
  useEffect(() => {
    if (!mode || !payload) return
    setBusy(null)
    setKeyInput('')
    setDownloadError(null)
    setReady(null)
  }, [mode, payload])
  const p = payload as SharePayload & EncryptedSharePayload
  const viaWallet = mode === 'encrypted' && p.d === 1

  const isV1 = Boolean(p.q?.length)
  const isNoGrant = !isV1 && !p.g
  const isExpired = !isV1 && !isNoGrant && Boolean(p.x && p.x < Date.now())
  const unavailable = isExpired || isNoGrant || isV1

  const untilLine = isV1 || isNoGrant
    ? t('share.visitor.noLongerWorks')
    : isExpired && p.x
      ? t('share.visitor.expiredOn', { date: fmtDateTime(p.x) })
      : p.x
        ? t('share.visitor.expiresOn', { date: fmtDateTime(p.x) })
        : ''

  const invalidReason = isV1
    ? t('share.visitor.v1Reason')
    : isNoGrant
      ? t('share.visitor.noGrantReason')
      : isExpired && p.x
        ? t('share.visitor.expiredReason', { date: fmtDateTime(p.x) })
        : null

  const walletShareKey = async (): Promise<Uint8Array | null> => {
    if (!hasWallet()) {
      throw new VisitorKnownError(t('share.visitor.noWallet'))
    }
    const option = await chooseWallet()
    if (!option) return null
    setBusy(t('share.visitor.connectingWallet'))
    const provider = new BrowserProvider(selectWallet(option))
    await provider.send('eth_requestAccounts', [])
    const signer = await provider.getSigner()
    const address = await signer.getAddress()
    if (address.toLowerCase() !== p.to.toLowerCase()) {
      throw new VisitorKnownError(t('share.visitor.wrongRecipient', { address: shortHash(p.to) }))
    }
    setBusy(t('share.visitor.waitingSignature'))
    const key = await unlockShareKey(signer, address)
    if (p.p && key.pubKey.toLowerCase() !== p.p.toLowerCase()) {
      throw new VisitorKnownError(t('share.visitor.differentKey'))
    }
    return key.privateKey
  }

  const download = async () => {
    setDownloadError(null)
    try {
      const privateKey = viaWallet ? await walletShareKey() : keyInput.trim()
      if (privateKey === null) return
      if (invalidReason) throw new VisitorKnownError(invalidReason)
      if (!Array.isArray(p.r) || p.r.length === 0 || !p.r.every((h) => typeof h === 'string' && ROOT_HASH_RE.test(h))) {
        throw new VisitorKnownError(t('share.visitor.loadFailed'))
      }
      setBusy(t('share.visitor.downloading'))
      if (!p.g) throw new VisitorKnownError(t('share.visitor.noGrantReason'))
      const fileKey = mode === 'link' ? p.k : await unwrapFileKeyWithPrivateKey(privateKey, p.w)
      const res = await readShared(p.r, p.g, {
        decryption: { symmetricKey: fileKey },
        onProgress: (msg) => log(`${p.n}: ${msg}`),
      })
      if (!res.decrypted) throw new VisitorKnownError(t('share.visitor.decryptFailed'))
      const saved = await saveBytes(res.data, p.n, p.m)
      if (saved === 'needs-tap') setReady(fileOf(res.data, p.n, p.m))
      else log(t('share.visitor.downloadedLog', { name: p.n }))
    } catch (err) {
      setDownloadError(err instanceof VisitorKnownError ? err.message : t('share.visitor.loadFailed'))
    } finally {
      setBusy(null)
    }
  }

  const fakeMeta = { name: p.n, mime: p.m, size: p.z } as FileMeta
  const buttonLabel =
    busy ?? (downloadError ? t('common.tryAgain') : viaWallet ? t('share.visitor.unlockAndDownload') : t('share.visitor.downloadFile'))
  const message = downloadError ?? (unavailable ? t('share.visitor.askNewLink') : null)

  return (
    <div className="app standalone-view">
      <Header
        driveOpen={false}
        navOpen={false}
        onToggleNav={() => undefined}
        pills={[]}
        searchOpen={false}
        onOpenSearch={() => undefined}
        onCloseSearch={() => undefined}
        theme={theme}
        onToggleTheme={onToggleTheme}
        extraAction={
          <button className="btn small" type="button" onClick={onExit}>
            {t('share.visitor.openMyDrive')}
          </button>
        }
      />
      <main className="main start-stage">
        <section className="start-card shared-view" aria-labelledby="shared-title">
          <span className="shared-icon">
            <FileIcon meta={fakeMeta} large />
          </span>
          <h1 id="shared-title" title={p.n}>
            {p.n}
          </h1>
          <p className="field-reason shared-facts">
            {t('share.visitor.facts', { size: fmtSize(p.z), type: mimeLabel(p.m, p.n) })}
          </p>
          {untilLine && <p className="shared-until">{untilLine}</p>}
          {viaWallet && (
            <p className="field-reason">
              {t('share.visitor.walletPrompt', { address: shortHash(p.to) })}
            </p>
          )}
          {mode === 'encrypted' && !viaWallet && (
            <div className="form-field-row">
              <div className="form-field">
                <label className="sr-only" htmlFor="share-key-input">
                  {t('share.visitor.privateKeyLabel')}
                </label>
                <input
                  id="share-key-input"
                  className="key-input item-text mono"
                  placeholder={t('share.visitor.privateKeyPlaceholder')}
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoCorrect="off"
                />
              </div>
            </div>
          )}
          <div className="shared-action">
            {ready ? (
              <button
                className="btn primary"
                type="button"
                onClick={() => void saveFile(ready).then((saved) => saved === 'shared' && log(t('share.visitor.downloadedLog', { name: p.n })))}
              >
                {t('share.visitor.saveFile', { name: p.n })}
              </button>
            ) : (
              <button
                className="btn primary"
                type="button"
                disabled={
                  busy !== null ||
                  unavailable ||
                  (mode === 'encrypted' && !viaWallet && !/^0x[0-9a-fA-F]{64}$/.test(keyInput.trim()))
                }
                aria-describedby={message ? 'shared-message' : undefined}
                onClick={() => void download()}
              >
                {buttonLabel}
              </button>
            )}
            <div className="inline-error">
              {message && (
                <p className="error-text" id="shared-message" role="alert">
                  <Icon name="alert" />
                  {message}
                </p>
              )}
            </div>
          </div>
          <p className="card-foot">{t('share.visitor.foot')}</p>
        </section>
      </main>
    </div>
  )
}
