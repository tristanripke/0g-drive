import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { AccountCard, Standing } from '@0gdrive/core'
import { CODE_LENGTH, CodeEntry } from './CodeEntry'
import { shortHash } from './format'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { StartIcon } from './StartIcon'
import { isTouchDevice, OpenInWallet } from './OpenInWallet'
import { useEmailSignIn } from './useEmailSignIn'
import { useTopUp } from './useTopUp'
import type { StorageSignIn } from './v2drive'
import { hasExtension, hasWallet, lastUsedWallet, pickerMode, subscribePicker, type WalletState } from './wallet'
import { resetWalletConnect, WALLETCONNECT_ID } from './walletConnect'
import { WalletPicker } from './WalletPicker'

function StepCard({
  title,
  reason,
  hasField,
  focusInput = false,
  className,
  guide,
  backOnClick,
  error,
  errorId,
  status,
  fields,
  main,
  foot,
  onSubmit,
}: {
  title: string
  reason?: string
  hasField: boolean
  focusInput?: boolean
  className?: string
  guide?: string
  backOnClick?: () => void
  error?: string | null
  errorId?: string
  status?: ReactNode
  fields?: ReactNode
  main: ReactNode
  foot?: ReactNode
  onSubmit?: () => void
}) {
  const { t } = useI18n()
  const cardRef = useRef<HTMLElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!title || cardRef.current?.contains(document.activeElement)) return
    const firstInput = focusInput ? cardRef.current?.querySelector<HTMLInputElement>('input') : null
    ;(firstInput ?? titleRef.current)?.focus({ preventScroll: true })
  }, [title, focusInput])
  return (
    <main className="main start-stage steps">
      <section
        key={title}
        ref={cardRef}
        className={`step-card${hasField ? '' : ' step-plain'}${className ? ` ${className}` : ''}`}
        aria-labelledby="step-title"
        data-guide={guide}
      >
        {backOnClick && (
          <p className="step-back">
            <button type="button" className="link" onClick={backOnClick}>
              <Icon name="back" />
              {t('common.back')}
            </button>
          </p>
        )}
        <div className="step-body">
          <h1 id="step-title" ref={titleRef} tabIndex={-1}>{title}</h1>
          {reason && <p className="field-reason">{reason}</p>}
          {status}
          {hasField ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                onSubmit?.()
              }}
            >
              <div className="form-field-row">{fields}</div>
              <div className="inline-error">
                {error && (
                  <p className="error-text" id={errorId} role="alert">
                    <Icon name="alert" />
                    {error}
                  </p>
                )}
              </div>
              <div className="app-main">{main}</div>
            </form>
          ) : (
            <>
              {error && (
                <div className="inline-error">
                  <p className="error-text" id={errorId} role="alert">
                    <Icon name="alert" />
                    {error}
                  </p>
                </div>
              )}
              <div className="app-main">{main}</div>
            </>
          )}
          {foot && <p className="card-foot">{foot}</p>}
        </div>
      </section>
    </main>
  )
}

function EmailCodeStep({
  title,
  reason,
  className,
  guide,
  backOnClick,
  externalError,
  status,
  emailFoot,
  onSignedIn,
}: {
  title: string
  reason: string
  className?: string
  guide?: string
  backOnClick?: () => void
  externalError?: string | null
  status?: ReactNode
  emailFoot?: ReactNode
  onSignedIn: (s: StorageSignIn) => Promise<void> | void
}) {
  const { t } = useI18n()
  const {
    email,
    setEmail,
    code,
    setCode,
    sentTo,
    busy,
    error,
    resentNote,
    emailValid,
    send,
    verify,
    resetToEmail,
  } = useEmailSignIn({ onSignedIn })

  const shownError = error ?? externalError ?? null

  if (!sentTo) {
    return (
      <StepCard
        title={title}
        reason={reason}
        hasField
        focusInput
        className={className}
        guide={guide}
        backOnClick={backOnClick}
        error={shownError}
        errorId="email-error"
        status={status}
        onSubmit={() => {
          if (busy === null && emailValid) void send(email)
        }}
        fields={
          <div className="form-field">
            <label className="sr-only" htmlFor="step-email">
              {t('auth.emailLabel')}
            </label>
            <input
              id="step-email"
              className="key-input item-text"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={shownError ? 'true' : undefined}
              aria-describedby={shownError ? 'email-error' : undefined}
            />
          </div>
        }
        main={
          <button className="btn primary" type="submit" disabled={busy !== null || !emailValid}>
            {busy ?? t('auth.emailCode')}
          </button>
        }
        foot={emailFoot}
      />
    )
  }

  return (
    <StepCard
      title={t('start.codeStep.title')}
      reason={resentNote ? t('auth.sentNewCode', { email: sentTo }) : t('auth.sentCode', { email: sentTo })}
      hasField
      focusInput
      className={className}
      guide={guide}
      backOnClick={resetToEmail}
      error={shownError}
      errorId="code-error"
      status={status}
      onSubmit={() => {
        if (busy === null && code.length === CODE_LENGTH) void verify()
      }}
      fields={
        <div className="form-field">
          <label className="sr-only" htmlFor="step-code">
            {t('auth.codeLabel')}
          </label>
          <CodeEntry
            id="step-code"
            value={code}
            onChange={setCode}
            invalid={Boolean(shownError)}
            describedBy={shownError ? 'code-error' : undefined}
            readOnly={busy !== null}
          />
        </div>
      }
      main={
        <button className="btn primary" type="submit" disabled={busy !== null || code.length < CODE_LENGTH}>
          {busy ?? t('common.continue')}
        </button>
      }
      foot={
        <button
          type="button"
          className="link"
          disabled={busy !== null}
          onClick={() => void send(sentTo, true)}
        >
          {t('auth.sendNewCode')}
        </button>
      }
    />
  )
}

function SetupFundsStep({
  accountId,
  funded,
  storageSignIn,
  onSignedIn,
  onReadStanding,
  onCopyAccountId,
  onSwitchWallet,
  log,
}: {
  accountId: string
  funded: boolean
  storageSignIn: StorageSignIn | null
  onSignedIn: (s: StorageSignIn | null) => void
  onReadStanding: () => void
  onCopyAccountId: (id: string) => void
  onSwitchWallet: () => void
  log: (msg: string) => void
}) {
  const { t, renderWithSlots } = useI18n()
  const { amount, setAmount, parsed, step, setStep, error, balance, pay } = useTopUp({
    signIn: storageSignIn,
    funded,
    onSignedIn,
    onPaid: onReadStanding,
    log,
  })

  if (!storageSignIn) {
    return (
      <EmailCodeStep
        title={t('start.signIn.title')}
        reason={t('funds.setupSignInReason')}
        onSignedIn={(s) => {
          if (s.account.id !== accountId) {
            throw new Error(t('auth.err.wrongAccount'))
          }
          onSignedIn(s)
        }}
      />
    )
  }

  if (step.kind === 'waiting') {
    return (
      <StepCard
        title={t('funds.setupWaitingTitle')}
        reason={t('funds.setupWaitingReason')}
        hasField={false}
        backOnClick={() => setStep({ kind: 'idle' })}
        main={
          <a className="btn primary" href={step.url} target="_blank" rel="noopener noreferrer">
            {t('funds.openPaymentPage')}
          </a>
        }
      />
    )
  }

  if (step.kind === 'paid') {
    return (
      <StepCard
        title={t('funds.setupReceivedTitle')}
        reason={t('funds.setupReceivedReason')}
        hasField={false}
        main={
          <button className="btn primary" type="button" disabled>
            {t('funds.updating')}
          </button>
        }
      />
    )
  }

  const fieldError = error ?? (typeof parsed === 'string' && amount.trim() !== '' ? parsed : null)

  return (
    <StepCard
      title={t('common.addFunds')}
      reason={t('funds.setupReason')}
      hasField
      error={fieldError}
      errorId="amount-error"
      status={
        balance !== undefined ? (
          <div className="funds-balance" role="status">
            <span className="muted">{t('settings.account.balance')}</span>
            {balance ? (
              <span>
                {balance.detail ? (
                  renderWithSlots('settings.account.balanceWithDetail', {
                    amount: <strong>{balance.amount}</strong>,
                    detail: <span className="muted">{balance.detail}</span>,
                  })
                ) : (
                  <strong>{balance.amount}</strong>
                )}
              </span>
            ) : (
              <span className="muted">{t('settings.account.reading')}</span>
            )}
          </div>
        ) : undefined
      }
      onSubmit={() => void pay()}
      fields={
        <div className="form-field">
          <label className="sr-only" htmlFor="step-amount">
            {t('funds.amountAria')}
          </label>
          <div className="funds-amount">
            <span aria-hidden="true">$</span>
            <input
              id="step-amount"
              className="key-input item-text"
              inputMode="decimal"
              placeholder="5"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={fieldError ? 'true' : undefined}
              aria-describedby={fieldError ? 'amount-error' : undefined}
              autoComplete="off"
            />
          </div>
        </div>
      }
      main={
        <button
          className="btn primary"
          type="submit"
          disabled={step.kind === 'opening' || typeof parsed !== 'number'}
        >
          {step.kind === 'opening' ? t('common.opening') : t('funds.addByCard')}
        </button>
      }
      foot={
        <>
          <span>
            {renderWithSlots('funds.setupFoot', {
              action: (
                <button
                  type="button"
                  className="link in-text"
                  onClick={() => onCopyAccountId(accountId)}
                >
                  {t('settings.account.copyId')}
                </button>
              ),
            })}
          </span>
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        </>
      }
    />
  )
}

export function StartFlow({
  wallet,
  reconnecting,
  connecting,
  connectError,
  lostOpen,
  setLostOpen,
  lostAddress,
  setLostAddress,
  lostPassword,
  setLostPassword,
  lostBusy,
  lostError,
  setLostError,
  emptied,
  storageSignIn,
  setStorageSignIn,
  needSignIn,
  otherWallet,
  hasBackup,
  backupCheckError,
  card,
  masterKeyHex,
  openingDrive,
  restoreBusy,
  restoreError,
  restorePassword,
  setRestorePassword,
  showPasswordRestore,
  setShowPasswordRestore,
  setupStanding,
  unstableFor,
  setupPw1,
  setSetupPw1,
  setupPw2,
  setSetupPw2,
  keyFileNudge,
  minPassword,
  onConnect,
  onDisconnect,
  onSwitchWallet,
  onStorageSignIn,
  onRetryCheckBackup,
  onCreateDrive,
  onCreateDriveWithPassword,
  onRestoreBySignature,
  onRestoreByPassword,
  onRecoverWithoutWallet,
  onEmptySignedInAccount,
  onImportKey,
  onExportKeyFile,
  onDismissKeyFileNudge,
  onReadSetupStanding,
  onCopyAccountId,
  log,
}: {
  wallet: WalletState | null
  reconnecting: boolean
  connecting: boolean
  connectError: string | null
  lostOpen: boolean
  setLostOpen: (v: boolean) => void
  lostAddress: string
  setLostAddress: (v: string) => void
  lostPassword: string
  setLostPassword: (v: string) => void
  lostBusy: string | null
  lostError: string | null
  setLostError: (v: string | null) => void
  emptied: string | null
  storageSignIn: StorageSignIn | null
  setStorageSignIn: (s: StorageSignIn | null) => void
  needSignIn: boolean
  otherWallet: string | null
  hasBackup: boolean | null
  backupCheckError: string | null
  card: AccountCard | null
  masterKeyHex: string | null
  openingDrive: boolean
  restoreBusy: string | null
  restoreError: string | null
  restorePassword: string
  setRestorePassword: (v: string) => void
  showPasswordRestore: boolean
  setShowPasswordRestore: (v: boolean) => void
  setupStanding: Standing | null | undefined
  unstableFor: string | null
  setupPw1: string
  setSetupPw1: (v: string) => void
  setupPw2: string
  setSetupPw2: (v: string) => void
  keyFileNudge: boolean
  minPassword: number
  onConnect: () => void
  onDisconnect: () => void
  onSwitchWallet: () => void
  onStorageSignIn: (s: StorageSignIn) => Promise<void>
  onRetryCheckBackup: () => void
  onCreateDrive: () => void
  onCreateDriveWithPassword: () => void
  onRestoreBySignature: () => void
  onRestoreByPassword: () => void
  onRecoverWithoutWallet: () => void
  onEmptySignedInAccount: (s: StorageSignIn) => void
  onImportKey: (raw: string) => string | null
  onExportKeyFile: () => void
  onDismissKeyFileNudge: () => void
  onReadSetupStanding: () => void
  onCopyAccountId: (id: string) => void
  log: (msg: string) => void
}) {
  const { t, renderWithSlots, formatNumber } = useI18n()
  const [slow, setSlow] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [importValue, setImportValue] = useState('')
  const [importError, setImportError] = useState<string | null>(null)
  const picker = useSyncExternalStore(subscribePicker, pickerMode)
  const welcomeCtaRef = useRef<HTMLButtonElement>(null)
  const wasPickerInlineRef = useRef(false)
  const busy = reconnecting ? 'reconnecting' : connecting ? 'connecting' : null

  useEffect(() => {
    if (picker === 'inline') {
      wasPickerInlineRef.current = true
      return
    }
    if (wasPickerInlineRef.current && !wallet && !lostOpen) {
      wasPickerInlineRef.current = false
      welcomeCtaRef.current?.focus({ preventScroll: true })
    } else if (wallet || lostOpen) {
      wasPickerInlineRef.current = false
    }
  }, [picker, wallet, lostOpen])

  useEffect(() => {
    setSlow(false)
    if (!busy) return
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(timer)
  }, [busy])

  const startOver = async () => {
    setResetting(true)
    await resetWalletConnect()
    location.reload()
  }

  if (wallet && masterKeyHex && card && keyFileNudge) {
    return (
      <StepCard
        title={t('start.ready.title')}
        reason={t('start.ready.reason')}
        hasField={false}
        main={
          <button className="btn primary" type="button" onClick={onExportKeyFile}>
            {t('start.ready.exportKeyFile')}
          </button>
        }
        foot={
          <button type="button" className="link" onClick={onDismissKeyFileNudge}>
            {t('start.ready.later')}
          </button>
        }
      />
    )
  }

  if (!wallet) {
    if (lostOpen) {
      const emptiedBanner = emptied ? (
        <p className="lost-emptied" role="status">
          <Icon name="check" />
          {emptied}
        </p>
      ) : undefined

      if (!storageSignIn) {
        return (
          <EmailCodeStep
            title={t('start.lost.title')}
            reason={t('start.lost.reason')}
            className="lost-wallet"
            guide="lost-wallet"
            backOnClick={() => {
              setLostOpen(false)
              setLostError(null)
            }}
            status={emptiedBanner}
            onSignedIn={(s) => setStorageSignIn(s)}
          />
        )
      }
      return (
        <StepCard
          title={t('start.lost.enterTitle')}
          hasField
          focusInput
          className="lost-wallet"
          guide="lost-wallet"
          backOnClick={() => {
            setStorageSignIn(null)
            setLostError(null)
          }}
          error={lostError}
          errorId="lost-error"
          status={emptiedBanner}
          onSubmit={onRecoverWithoutWallet}
          fields={
            <>
              <div className="form-field">
                <label className="form-field-label" htmlFor="lost-address">
                  {t('start.lost.walletAddress')}
                </label>
                <input
                  id="lost-address"
                  className="key-input item-text mono"
                  placeholder={t('start.lost.walletPlaceholder')}
                  value={lostAddress}
                  onChange={(e) => setLostAddress(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="form-field">
                <label className="form-field-label" htmlFor="lost-password">
                  {t('start.lost.recoveryPassword')}
                </label>
                <input
                  id="lost-password"
                  className="key-input item-text"
                  type="password"
                  value={lostPassword}
                  onChange={(e) => setLostPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </div>
            </>
          }
          main={
            <button
              className="btn primary"
              type="submit"
              disabled={lostBusy !== null || !lostAddress.trim() || !lostPassword}
            >
              {lostBusy ?? t('start.lost.openDrive')}
            </button>
          }
          foot={
            <>
              {renderWithSlots('start.lost.noPasswordFoot', {
                action: (
                  <button
                    type="button"
                    className="link in-text"
                    disabled={lostBusy !== null}
                    onClick={() => onEmptySignedInAccount(storageSignIn)}
                  >
                    {t('start.lost.deleteEverything')}
                  </button>
                ),
              })}
              {lostBusy && (
                <span className="lost-step" role="status">
                  {' '}
                  {lostBusy}
                </span>
              )}
            </>
          }
        />
      )
    }

    if (picker === 'inline') {
      return <WalletPicker inline />
    }

    const offerStartOver = lastUsedWallet() === WALLETCONNECT_ID && (!!connectError || slow)

    return (
      <main className="main start-stage">
        <section className="hero welcome start-card" aria-labelledby="welcome-title">
          <StartIcon />
          <h1 id="welcome-title">{t('start.welcome.title')}</h1>
          <p className="welcome-sub">{t('start.welcome.sub')}</p>
          {hasWallet() && (
            <button
              ref={welcomeCtaRef}
              className="btn primary welcome-cta"
              type="button"
              onClick={() => {
                if (busy === null) onConnect()
              }}
              // off while connecting, but it keeps the focus: the wallet picker gives the focus
              // back to it, and a disabled button would drop it to the page
              aria-disabled={busy !== null || undefined}
              data-guide="connect"
            >
              {busy === 'reconnecting'
                ? t('start.welcome.reconnecting')
                : busy === 'connecting'
                  ? t('start.welcome.connecting')
                  : t('start.welcome.getStarted')}
            </button>
          )}
          {!hasExtension() && !isTouchDevice() && (
            <p className="hero-hint">{t('start.welcome.installHint')}</p>
          )}
          {connectError && (
            <p className="error-text welcome-error" role="alert">
              <Icon name="alert" />
              {connectError}
            </p>
          )}
          {offerStartOver && (
            <p className="welcome-start-over">
              {slow && !connectError ? `${t('start.welcome.takingTooLong')} ` : ''}
              <button className="btn small" type="button" onClick={startOver} disabled={resetting}>
                {resetting ? t('start.welcome.startingOver') : t('start.welcome.startNewConnection')}
              </button>
            </p>
          )}
          {!hasExtension() && isTouchDevice() && <OpenInWallet alternative={hasWallet()} />}
          {emptied && (
            <p className="lost-emptied" role="status">
              <Icon name="check" />
              {emptied}
            </p>
          )}
          <p className="card-foot">
            <button
              type="button"
              className="link"
              data-guide="lost-wallet"
              onClick={() => {
                setLostOpen(true)
                setLostError(null)
              }}
            >
              {t('start.welcome.lostAccess')}
            </button>
          </p>
        </section>
      </main>
    )
  }

  if (importOpen) {
    return (
      <StepCard
        title={t('start.import.title')}
        reason={t('start.import.reason')}
        hasField
        focusInput
        backOnClick={() => {
          setImportOpen(false)
          setImportError(null)
        }}
        error={importError}
        errorId="import-error"
        onSubmit={() => {
          const err = onImportKey(importValue)
          if (err) setImportError(err)
          else {
            setImportOpen(false)
            setImportValue('')
            setImportError(null)
          }
        }}
        fields={
          <div className="form-field">
            <label className="sr-only" htmlFor="import-key-input">
              {t('start.import.keyLabel')}
            </label>
            <input
              id="import-key-input"
              className="key-input item-text mono"
              placeholder={t('start.import.keyPlaceholder')}
              value={importValue}
              onChange={(e) => setImportValue(e.target.value)}
              aria-invalid={importError ? 'true' : undefined}
              aria-describedby={importError ? 'import-error' : undefined}
            />
          </div>
        }
        main={
          <button className="btn primary" type="submit" disabled={!importValue.trim()}>
            {t('start.import.action')}
          </button>
        }
        foot={
          <label className="link">
            {t('start.import.chooseFile')}
            <input
              type="file"
              accept=".txt,text/plain"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (!f) return
                void f.text().then((txt) => {
                  const match = /0x[0-9a-fA-F]{64}/.exec(txt)
                  setImportValue(match ? match[0] : txt.trim())
                  setImportError(null)
                })
                e.target.value = ''
              }}
            />
          </label>
        }
      />
    )
  }

  if (backupCheckError) {
    return (
      <StepCard
        title={t('start.unreachable.title')}
        hasField={false}
        error={backupCheckError}
        errorId="backup-check-error"
        main={
          <button className="btn primary" type="button" onClick={onRetryCheckBackup}>
            {t('common.tryAgain')}
          </button>
        }
        foot={
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        }
      />
    )
  }

  // the two steps below are the same component at the same place: a key each keeps the sign-in
  // step's state (its code screen) from carrying over into the other-wallet step
  if (otherWallet) {
    return (
      <EmailCodeStep
        key="other-wallet"
        title={t('start.otherWallet.title')}
        reason={t('start.otherWallet.reason', { address: shortHash(otherWallet) })}
        onSignedIn={onStorageSignIn}
        emailFoot={
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('start.otherWallet.connectOther')}
          </button>
        }
      />
    )
  }

  if (needSignIn) {
    return (
      <EmailCodeStep
        key="sign-in"
        title={t('start.signIn.title')}
        reason={t('start.signIn.reason')}
        backOnClick={onDisconnect}
        externalError={restoreError}
        onSignedIn={onStorageSignIn}
        emailFoot={
          <button type="button" className="link" onClick={() => setImportOpen(true)}>
            {t('start.import.title')}
          </button>
        }
      />
    )
  }

  if (hasBackup === null) {
    return (
      <StepCard
        title={t('start.looking.title')}
        hasField={false}
        main={
          <button className="btn primary" type="button" disabled>
            {t('common.looking')}
          </button>
        }
        foot={
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        }
      />
    )
  }

  if (hasBackup && card) {
    if (openingDrive) {
      return (
        <StepCard
          title={t('boot.status')}
          hasField={false}
          main={
            <button className="btn primary" type="button" disabled>
              {t('common.opening')}
            </button>
          }
        />
      )
    }

    const needsPassword = !card.wrappedUnderSignature || showPasswordRestore
    if (!needsPassword && restoreBusy !== null) {
      return (
        <StepCard
          title={t('start.approve.title')}
          hasField={false}
          main={
            <button className="btn primary" type="button" disabled>
              {t('common.opening')}
            </button>
          }
        />
      )
    }

    if (needsPassword) {
      return (
        <StepCard
          title={t('start.restorePw.title')}
          hasField
          focusInput
          backOnClick={card.wrappedUnderSignature ? () => setShowPasswordRestore(false) : undefined}
          error={restoreError}
          errorId="restore-pw-error"
          onSubmit={onRestoreByPassword}
          fields={
            <div className="form-field">
              <label className="sr-only" htmlFor="restore-password">
                {t('start.lost.recoveryPassword')}
              </label>
              <input
                id="restore-password"
                className="key-input item-text"
                type="password"
                placeholder={t('start.lost.recoveryPassword')}
                value={restorePassword}
                onChange={(e) => setRestorePassword(e.target.value)}
                autoComplete="current-password"
                aria-invalid={restoreError ? 'true' : undefined}
                aria-describedby={restoreError ? 'restore-pw-error' : undefined}
              />
            </div>
          }
          main={
            <button
              className="btn primary"
              type="submit"
              disabled={restoreBusy !== null || !restorePassword.trim()}
            >
              {restoreBusy ?? t('start.restorePw.action')}
            </button>
          }
          foot={
            <button type="button" className="link" onClick={() => setImportOpen(true)}>
              {t('start.import.title')}
            </button>
          }
        />
      )
    }

    return (
      <StepCard
        title={t('start.openDrive.title')}
        reason={t('start.openDrive.reason')}
        hasField={false}
        error={restoreError}
        main={
          <button className="btn primary" type="button" onClick={onRestoreBySignature}>
            {t('start.restorePw.action')}
          </button>
        }
        foot={
          <>
            {card.wrappedUnderPassword && (
              <button type="button" className="link" onClick={() => setShowPasswordRestore(true)}>
                {t('start.openDrive.usePassword')}
              </button>
            )}
            <button type="button" className="link" onClick={() => setImportOpen(true)}>
              {t('start.import.title')}
            </button>
            <button type="button" className="link" onClick={onSwitchWallet}>
              {t('app.leave.switchWallet')}
            </button>
          </>
        }
      />
    )
  }

  if (setupStanding === undefined) {
    return (
      <StepCard
        title={t('start.looking.title')}
        hasField={false}
        main={
          <button className="btn primary" type="button" disabled>
            {t('common.looking')}
          </button>
        }
        foot={
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        }
      />
    )
  }

  if (setupStanding?.verdict === 'stop') {
    if (setupStanding.reason === 'no_funds' || setupStanding.reason === 'runway') {
      return (
        <SetupFundsStep
          accountId={setupStanding.accountId}
          funded={false}
          storageSignIn={storageSignIn}
          onSignedIn={setStorageSignIn}
          onReadStanding={onReadSetupStanding}
          onCopyAccountId={onCopyAccountId}
          onSwitchWallet={onSwitchWallet}
          log={log}
        />
      )
    }
    return (
      <StepCard
        title={t('start.cannotStore.title')}
        reason={t('start.cannotStore.reason')}
        hasField={false}
        main={
          <button className="btn primary" type="button" onClick={onReadSetupStanding}>
            {t('common.tryAgain')}
          </button>
        }
      />
    )
  }

  if (unstableFor === wallet.address) {
    return (
      <StepCard
        title={t('start.unstable.title')}
        reason={t('start.unstable.reason')}
        hasField
        focusInput
        error={restoreError}
        errorId="setup-pw-error"
        onSubmit={onCreateDriveWithPassword}
        fields={
          <>
            <div className="form-field">
              <label className="form-field-label" htmlFor="new-password">
                {t('start.unstable.passwordLabel', { min: formatNumber(minPassword) })}
              </label>
              <input
                id="new-password"
                className="key-input item-text"
                type="password"
                value={setupPw1}
                onChange={(e) => setSetupPw1(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="form-field">
              <label className="form-field-label" htmlFor="again">
                {t('modals.password.confirmLabel')}
              </label>
              <input
                id="again"
                className="key-input item-text"
                type="password"
                value={setupPw2}
                onChange={(e) => setSetupPw2(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </>
        }
        main={
          <button
            className="btn primary"
            type="submit"
            disabled={restoreBusy !== null || !setupPw1 || !setupPw2}
          >
            {restoreBusy ?? t('start.create.action')}
          </button>
        }
        foot={
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        }
      />
    )
  }

  if (restoreBusy !== null) {
    return (
      <StepCard
        title={t('start.approve.title')}
        reason={t('start.approve.reason')}
        hasField={false}
        main={
          <button className="btn primary" type="button" disabled>
            {restoreBusy}
          </button>
        }
      />
    )
  }

  return (
    <StepCard
      title={masterKeyHex ? t('start.create.finishTitle') : t('start.create.title')}
      reason={t('start.create.reason')}
      hasField={false}
      error={restoreError}
      main={
        <button className="btn primary" type="button" onClick={onCreateDrive}>
          {masterKeyHex ? t('start.create.finishAction') : t('start.create.action')}
        </button>
      }
      foot={
        <>
          {!masterKeyHex && (
            <button type="button" className="link" onClick={() => setImportOpen(true)}>
              {t('start.import.title')}
            </button>
          )}
          <button type="button" className="link" onClick={onSwitchWallet}>
            {t('app.leave.switchWallet')}
          </button>
        </>
      }
    />
  )
}
