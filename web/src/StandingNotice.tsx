import type { Standing } from '@0gdrive/core'
import { t, useI18n } from './i18n'
import { Icon } from './icons'
import { stoppedWords, type balanceWords } from './v2drive'

export type StandingKind = 'readOnly' | 'stopped' | 'lowBalance'

export interface StandingBannerAction {
  label: string
  primary?: boolean
  danger?: boolean
  disabled?: boolean
  run: () => void
}

export interface StandingBannerData {
  kind: StandingKind
  text: string
  actions?: StandingBannerAction[]
  closedPlace: string
}

export function deriveStanding({
  readOnly,
  standing,
  accountBalance,
  onExitReadOnly,
  onAddFunds,
}: {
  readOnly: boolean
  standing: Standing | null | undefined
  accountBalance: ReturnType<typeof balanceWords> | undefined
  onExitReadOnly: () => void
  onAddFunds: () => void
}): StandingBannerData | null {
  if (readOnly) {
    return {
      kind: 'readOnly',
      text: t('standing.readOnlyNotice'),
      actions: [{ label: t('standing.connectWallet'), run: onExitReadOnly }],
      closedPlace: t('standing.readOnlyPlace'),
    }
  }
  if (standing?.verdict === 'stop') {
    const words = stoppedWords(standing)
    return {
      kind: 'stopped',
      text: words.fundable || !words.detail ? words.title : `${words.title} ${words.detail}`,
      actions: words.fundable ? [{ label: t('common.addFunds'), primary: true, run: onAddFunds }] : undefined,
      closedPlace: words.fundable ? t('standing.addFundsToUpload') : t('standing.uploadsPaused'),
    }
  }
  if (accountBalance?.low) {
    const text = accountBalance.runway
      ? t('standing.lowBalanceRunway', { runway: accountBalance.runway })
      : accountBalance.detail
        ? t('standing.lowBalanceDetail', { amount: accountBalance.amount, detail: accountBalance.detail })
        : t('standing.lowBalanceAmount', { amount: accountBalance.amount })
    return {
      kind: 'lowBalance',
      text,
      actions: [{ label: t('common.addFunds'), run: onAddFunds }],
      closedPlace: '',
    }
  }
  return null
}

export function StandingNotice({
  notice,
  onClose,
}: {
  notice: StandingBannerData | null
  onClose: () => void
}) {
  const { t } = useI18n()
  if (!notice) return null
  return (
    <div className="standing-notice warn" role="status">
      <Icon name="alert" />
      <p id="state-notice">{notice.text}</p>
      {notice.actions && notice.actions.length > 0 && (
        <span className="standing-notice-action">
          {notice.actions.map((action) => (
            <button
              key={action.label}
              className={`btn small${action.primary ? ' primary' : ''}${action.danger ? ' danger' : ''}`}
              type="button"
              disabled={action.disabled}
              onClick={action.run}
            >
              {action.label}
            </button>
          ))}
        </span>
      )}
      <button
        className="btn small ghost icon-only standing-notice-close"
        type="button"
        onClick={onClose}
        aria-label={t('standing.hideNotice')}
        title={t('standing.hideNotice')}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
