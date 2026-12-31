// Add funds to a 0G Storage account via 0G Pay and Stripe (D50, D53).

import { useCallback, useState } from 'react'
import { shortHash } from './format'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { StorageSignInForm } from './StorageSignIn'
import { parseAmount, useTopUp } from './useTopUp'
import type { StorageSignIn } from './v2drive'

export { parseAmount }

/**
 * Funds dialog body: shows the account id and current balance, and starts a
 * card top-up through 0G Pay / Stripe.
 */
export function AccountFunds({
  accountId,
  funded,
  signIn,
  onSignedIn,
  onPaid,
  onCopyAccountId,
  onCodeStepChange,
  log,
  showAccountId = true,
}: {
  accountId: string
  /** the account serves: nothing to wait for */
  funded: boolean
  signIn: StorageSignIn | null
  onSignedIn: (s: StorageSignIn | null) => void
  /** read the account's standing again */
  onPaid: () => void
  onCopyAccountId?: (id: string) => void
  onCodeStepChange?: (inCodeStep: boolean) => void
  log: (msg: string) => void
  showAccountId?: boolean
}) {
  const { t, renderWithSlots } = useI18n()
  const [inCodeStep, setInCodeStep] = useState(false)
  const handleCodeStepChange = useCallback(
    (next: boolean) => {
      setInCodeStep(next)
      onCodeStepChange?.(next)
    },
    [onCodeStepChange]
  )
  const { amount, setAmount, parsed, step, setStep, error, balance, pay } = useTopUp({
    signIn,
    funded,
    onSignedIn,
    onPaid,
    log,
  })

  const copyId = () => {
    if (onCopyAccountId) {
      onCopyAccountId(accountId)
      return
    }
    // no clipboard here: show the id to copy by hand
    void navigator.clipboard.writeText(accountId).catch(() => log(t('funds.accountIdLog', { id: accountId })))
  }

  const signInForm = (
    <StorageSignInForm
      submitLabel={t('auth.signIn')}
      onCodeStepChange={handleCodeStepChange}
      onSignedIn={(s) => {
        if (s.account.id !== accountId) {
          throw new Error(t('auth.err.wrongAccount'))
        }
        onSignedIn(s)
      }}
    />
  )

  return (
    <div className="account-funds">
      {showAccountId && (
        <div className="funds-balance" role="status">
          <span className="muted">{t('funds.accountId')}</span>
          <span className="funds-id-value">
            <code title={accountId}>{shortHash(accountId)}</code>
            <button className="btn small" type="button" onClick={copyId} aria-label={t('funds.copyAccountIdAria')}>
              <Icon name="copy" />
              {t('common.copy')}
            </button>
          </span>
        </div>
      )}
      {balance !== undefined && (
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
      )}
      {step.kind === 'waiting' ? (
        <div className="funds-wait" role="status">
          <strong>{t('funds.waitingBold')}</strong> {t('funds.waitingDetail')}
          <div className="banner-actions">
            <a className="btn" href={step.url} target="_blank" rel="noopener noreferrer">
              {t('funds.openPaymentPage')}
            </a>
            <button className="btn" type="button" onClick={() => setStep({ kind: 'idle' })}>
              {t('common.cancel')}
            </button>
          </div>
          {!signIn && (
            <>
              <p className="muted">{t('funds.sessionExpired')}</p>
              {signInForm}
            </>
          )}
        </div>
      ) : step.kind === 'paid' ? (
        <div className="funds-wait" role="status">
          <strong>{t('funds.receivedBold')}</strong> {t('funds.receivedDetail')}
        </div>
      ) : !signIn ? (
        <div>
          {!inCodeStep && <p className="muted">{t('funds.signInPrompt')}</p>}
          {signInForm}
        </div>
      ) : (
        <form
          className="banner-actions funds-form"
          onSubmit={(e) => {
            e.preventDefault()
            void pay()
          }}
        >
          <label className="funds-amount">
            <span aria-hidden="true">$</span>
            <input
              className="key-input item-text"
              inputMode="decimal"
              aria-label={t('funds.amountAria')}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoComplete="off"
            />
          </label>
          <button className="btn primary" type="submit" disabled={step.kind === 'opening' || typeof parsed !== 'number'}>
            {step.kind === 'opening' ? t('common.opening') : t('funds.addByCard')}
          </button>
        </form>
      )}
      {typeof parsed === 'string' && step.kind === 'idle' && signIn && amount.trim() !== '' && (
        <p className="error-text" role="alert"><Icon name="alert" />{parsed}</p>
      )}
      {error && <p className="error-text" role="alert"><Icon name="alert" />{error}</p>}
      {!inCodeStep && <p className="muted small-print">{t('funds.smallPrint')}</p>}
    </div>
  )
}
