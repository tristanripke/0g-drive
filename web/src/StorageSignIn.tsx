import { useEffect } from 'react'
import { CODE_LENGTH, CodeEntry } from './CodeEntry'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useEmailSignIn } from './useEmailSignIn'
import type { StorageSignIn } from './v2drive'

/**
 * Sign in to 0G Storage with an emailed code (D48): the account there owns
 * the drive's files and pays for them. Two steps in one form: the address,
 * then the 6-digit code.
 */
export function StorageSignInForm({
  onSignedIn,
  submitLabel,
  onCodeStepChange,
}: {
  onSignedIn: (s: StorageSignIn) => void | Promise<void>
  submitLabel?: string
  onCodeStepChange?: (inCodeStep: boolean) => void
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
  } = useEmailSignIn({ onSignedIn, lookingLabel: t('auth.lookingForDrive') })
  const effectiveSubmitLabel = submitLabel ?? t('common.continue')

  useEffect(() => {
    onCodeStepChange?.(sentTo !== null)
    return () => onCodeStepChange?.(false)
  }, [sentTo, onCodeStepChange])

  return (
    <div className="storage-signin">
      {!sentTo ? (
        <>
          <form
            className="banner-actions"
            onSubmit={(e) => {
              e.preventDefault()
              if (busy === null && emailValid) void send(email)
            }}
          >
            <input
              className="key-input item-text"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={t('auth.emailPlaceholder')}
              aria-label={t('auth.emailLabel')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button
              className="btn primary"
              type="submit"
              disabled={busy !== null || !emailValid}
            >
              {busy ?? t('auth.emailCode')}
            </button>
          </form>
          {error && (
            <p className="error-text" role="alert">
              <Icon name="alert" />
              {error}
            </p>
          )}
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (busy === null && code.length === CODE_LENGTH) void verify()
          }}
        >
          <p className="field-reason">
            {resentNote ? t('auth.sentNewCode', { email: sentTo }) : t('auth.sentCode', { email: sentTo })}
          </p>
          <div className="code-row">
            <CodeEntry
              id="dialog-code"
              compact
              autoFocus
              ariaLabel={t('auth.codeLabel')}
              value={code}
              onChange={setCode}
              invalid={Boolean(error)}
              describedBy={error ? 'dialog-code-error' : undefined}
              readOnly={busy !== null}
            />
            <button
              className="link"
              type="button"
              disabled={busy !== null}
              onClick={() => void send(sentTo, true)}
            >
              {t('auth.sendNewCode')}
            </button>
          </div>
          {error && (
            <p className="error-text" id="dialog-code-error" role="alert">
              <Icon name="alert" />
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button
              className="btn"
              type="button"
              disabled={busy !== null}
              onClick={resetToEmail}
            >
              {t('common.back')}
            </button>
            <button
              className="btn primary"
              type="submit"
              disabled={busy !== null || code.length < CODE_LENGTH}
            >
              {busy ?? effectiveSubmitLabel}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
