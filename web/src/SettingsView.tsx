import { memo, useEffect, useRef } from 'react'
import type { AccountCard, Standing } from '@0gdrive/core'
import { describeModelStatus, isPhone, modelErrorReason, type ModelStatus } from './ai/client'
import { DropdownPicker } from './DropdownPicker'
import { shortHash } from './format'
import { SUPPORTED_LOCALES, useI18n, type LocaleCode } from './i18n'
import { Icon } from './icons'
import type { Theme } from './theme'
import { stoppedReasonLabel, type balanceWords, type StorageSignIn } from './v2drive'
import type { WalletState } from './wallet'

export type SettingsSectionId = 'account' | 'security' | 'search' | 'appearance' | 'network'

const THEME_OPTIONS: readonly Theme[] = ['dark', 'light']

function OkStatus({ children }: { children: string }) {
  return (
    <span className="sec-ok">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
      {children}
    </span>
  )
}

export const SettingsView = memo(function SettingsView({
  targetSection,
  wallet,
  readOnly,
  standing,
  storageSignIn,
  accountBalance,
  card,
  hasPassword,
  hasBackup,
  restoreBusy,
  restoreError,
  busy,
  smart,
  theme,
  networkName,
  chainId,
  faucetUrl,
  onCopyAccountId,
  onOpenAddFunds,
  onCopyWalletAddress,
  onSwitchWallet,
  onDisconnect,
  onCloseReadOnly,
  onDeleteEverything,
  onOpenPassword,
  onExportKeyFile,
  onSetTheme,
}: {
  targetSection: SettingsSectionId | null
  wallet: WalletState | null
  readOnly: boolean
  standing: Standing | null | undefined
  storageSignIn: StorageSignIn | null
  accountBalance: ReturnType<typeof balanceWords> | undefined
  card: AccountCard | null
  hasPassword: boolean | null
  hasBackup: boolean | null
  restoreBusy: string | null
  restoreError: string | null
  busy: boolean
  smart: {
    enabled: boolean
    toggle: (on: boolean) => void | Promise<void>
    model: ModelStatus
    index: { remaining: number; unsaved: number; nameOnly: number; working: string | null }
    saving: boolean
    saveIndex: () => Promise<void>
  }
  theme: Theme
  networkName: string
  chainId: number
  faucetUrl?: string
  onCopyAccountId: (id: string) => void
  onOpenAddFunds: () => void
  onCopyWalletAddress: (address: string) => void
  onSwitchWallet: () => void
  onDisconnect: () => void
  onCloseReadOnly: () => void
  onDeleteEverything: () => void
  onOpenPassword: () => void
  onExportKeyFile: () => void
  onSetTheme: (t: Theme) => void
}) {
  const { lang, setLanguage, t, tp, renderWithSlots, renderPluralWithSlots, formatNumber } = useI18n()
  const themeRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    if (!targetSection) return
    const el = document.getElementById(targetSection)
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [targetSection])

  const accountId = standing?.accountId ?? storageSignIn?.account.id ?? ''
  const email = storageSignIn?.email
  const stoppedLabel = standing && standing.verdict !== 'serve' ? stoppedReasonLabel(standing.reason) : null

  return (
    <div className="settings-view">
      <section
        className={`list-section${targetSection === 'account' ? ' target' : ''}`}
        id="account"
        aria-labelledby="s-account"
      >
        <h2 id="s-account">{t('settings.account.title')}</h2>
        <dl className="file-rows">
          <div className="file-row-item">
            <dt>{t('settings.account.account')}</dt>
            <dd>
              {(() => {
                const statusNode =
                  standing === undefined ? (
                    <span className="sec-off">{t('settings.account.checking')}</span>
                  ) : standing === null ? (
                    <span className="sec-off">{t('settings.account.notSetUp')}</span>
                  ) : standing.verdict === 'serve' ? (
                    <OkStatus>{t('settings.account.active')}</OkStatus>
                  ) : (
                    <span className="sec-off">
                      {stoppedLabel
                        ? t('settings.account.stoppedWithReason', { reason: stoppedLabel })
                        : t('settings.account.stopped')}
                    </span>
                  )
                return email
                  ? renderWithSlots('settings.account.statusWithEmail', { status: statusNode }, { email })
                  : statusNode
              })()}
            </dd>
            <dd className="row-icon-btn">
              {accountId && (
                <button
                  className="btn small"
                  type="button"
                  onClick={() => onCopyAccountId(accountId)}
                  title={accountId}
                >
                  <span className="wide-label">{t('settings.account.copyId')}</span>
                  <span className="phone-label">{t('settings.account.copyIdShort')}</span>
                </button>
              )}
            </dd>
          </div>
          {!readOnly && standing && (
            <div className="file-row-item">
              <dt>{t('settings.account.balance')}</dt>
              <dd>
                {accountBalance === undefined ? (
                  <span className="muted">{t('settings.account.balanceSignInPrompt')}</span>
                ) : accountBalance === null ? (
                  <span className="muted">{t('settings.account.reading')}</span>
                ) : (
                  (() => {
                    const amountNode = <strong>{accountBalance.amount}</strong>
                    const owesNode = accountBalance.owes ? <span className="muted">{accountBalance.owes}</span> : null
                    const runwayNode = accountBalance.runway ? (
                      <span className="muted">
                        <span className="wide-label">
                          {t('v2.balance.leftAtUsage', { span: accountBalance.runway })}
                        </span>
                        <span className="phone-label">
                          {t('v2.balance.leftShort', { span: accountBalance.runway })}
                        </span>
                      </span>
                    ) : null
                    if (owesNode && runwayNode) {
                      return renderWithSlots('settings.account.balanceWithOwesAndRunway', {
                        amount: amountNode,
                        owes: owesNode,
                        runway: runwayNode,
                      })
                    }
                    if (owesNode || runwayNode) {
                      return renderWithSlots('settings.account.balanceWithDetail', {
                        amount: amountNode,
                        detail: owesNode ?? runwayNode,
                      })
                    }
                    return amountNode
                  })()
                )}
              </dd>
              <dd className="row-icon-btn">
                <button className="btn small primary" type="button" onClick={onOpenAddFunds}>
                  {t('common.addFunds')}
                </button>
              </dd>
            </div>
          )}
          {wallet && (
            <div className="file-row-item">
              <dt>{t('settings.account.wallet')}</dt>
              <dd className="wallet-value">
                <span className="wallet-addr">
                  <code title={wallet.address}>{shortHash(wallet.address)}</code>
                  <button
                    className="more-btn tooltip-trigger"
                    type="button"
                    aria-label={t('header.copyWalletAddress')}
                    title={t('header.copyWalletAddress')}
                    data-tip={t('header.copyWalletAddress')}
                    onClick={() => onCopyWalletAddress(wallet.address)}
                  >
                    <Icon name="copy" />
                  </button>
                </span>
                {!readOnly && (
                  <span className="muted wallet-bal">
                    {t('settings.account.walletBalance', {
                      amount: formatNumber(Number(wallet.balance), {
                        minimumFractionDigits: 4,
                        maximumFractionDigits: 4,
                      }),
                    })}
                  </span>
                )}
              </dd>
              <dd className="row-icon-btn">
                {!readOnly && (
                  <button
                    className="btn small"
                    type="button"
                    aria-label={t('header.switchWalletOrAccount')}
                    onClick={onSwitchWallet}
                  >
                    <span className="wide-label">{t('header.switchWalletOrAccount')}</span>
                    <span className="phone-label">{t('settings.account.switchShort')}</span>
                  </button>
                )}
              </dd>
            </div>
          )}
          {!readOnly && wallet && (
            <div className="file-row-item">
              <dt>{t('settings.account.session')}</dt>
              <dd>{t('settings.account.thisBrowser')}</dd>
              <dd className="row-icon-btn">
                <button className="btn small danger" type="button" onClick={onDisconnect}>
                  {t('common.disconnect')}
                </button>
              </dd>
            </div>
          )}
          {readOnly && (
            <>
              <div className="file-row-item">
                <dt>{t('settings.account.thisDrive')}</dt>
                <dd>
                  <span className="muted">{t('settings.account.thisDriveDetail')}</span>
                </dd>
                <dd className="row-icon-btn">
                  <button className="btn small" type="button" onClick={onCloseReadOnly}>
                    {t('settings.account.closeDrive')}
                  </button>
                </dd>
              </div>
              <div className="file-row-item">
                <dt>{t('settings.account.deleteEverything')}</dt>
                <dd>
                  <span className="muted">{t('settings.account.deleteEverythingDetail')}</span>
                </dd>
                <dd className="row-icon-btn">
                  <button className="btn small danger" type="button" disabled={busy} onClick={onDeleteEverything}>
                    {t('settings.account.deleteEverythingAction')}
                  </button>
                </dd>
              </div>
            </>
          )}
        </dl>
      </section>

      <section
        className={`list-section${targetSection === 'security' ? ' target' : ''}`}
        id="security"
        aria-labelledby="s-security"
      >
        <h2 id="s-security">{t('settings.security.title')}</h2>
        <dl className="file-rows">
          {!readOnly && (
            <>
              <div className="file-row-item" data-row="recovery">
                <dt>{t('nav.security.recovery')}</dt>
                <dd className="muted">
                  {card?.wrappedUnderSignature
                    ? renderWithSlots('settings.security.recoveryOn', {
                        status: <OkStatus>{t('nav.security.on')}</OkStatus>,
                      })
                    : renderWithSlots('settings.security.passwordOnlyStatus', {
                        status: <OkStatus>{t('settings.security.passwordOnly')}</OkStatus>,
                      })}
                </dd>
                <dd className="row-icon-btn" />
              </div>
              <div className="file-row-item" data-row="password">
                <dt>{t('nav.security.password')}</dt>
                <dd>
                  {(() => {
                    const statusNode = hasPassword ? (
                      <OkStatus>{t('nav.security.set')}</OkStatus>
                    ) : hasPassword === null && hasBackup ? (
                      <span className="sec-off">{t('nav.security.unknown')}</span>
                    ) : (
                      t('nav.security.notSet')
                    )
                    const rendered = renderWithSlots('settings.security.passwordStatus', { status: statusNode })
                    return Array.isArray(rendered)
                      ? rendered.map((part) =>
                          typeof part === 'string' && part !== '' ? (
                            <span key={`pw-text:${part}`} className="muted">
                              {part}
                            </span>
                          ) : (
                            part
                          )
                        )
                      : rendered
                  })()}
                </dd>
                <dd className="row-icon-btn">
                  <button
                    className="btn small"
                    type="button"
                    disabled={restoreBusy !== null}
                    onClick={onOpenPassword}
                    aria-label={hasPassword ? t('nav.security.changePasswordAria') : t('nav.security.setPasswordAria')}
                  >
                    {hasPassword ? t('nav.security.change') : t('nav.security.set')}
                  </button>
                </dd>
              </div>
            </>
          )}
          <div className="file-row-item" data-row="key-file">
            <dt>{t('nav.security.keyFile')}</dt>
            <dd>
              <span className="muted">{t('settings.security.keyFileDetail')}</span>
            </dd>
            <dd className="row-icon-btn">
              <button className="btn small" type="button" onClick={onExportKeyFile} aria-label={t('nav.security.exportKeyFileAria')}>
                {t('nav.security.export')}
              </button>
            </dd>
          </div>
        </dl>
        {restoreError && !readOnly && (
          <p className="error-text" role="alert">
            <Icon name="alert" />
            {restoreError}
          </p>
        )}
      </section>

      <section
        className={`list-section${targetSection === 'search' ? ' target' : ''}`}
        id="search"
        aria-labelledby="s-search"
      >
        <h2 id="s-search">{t('settings.search.title')}</h2>
        <dl className="file-rows">
          <div className="file-row-item row-toggle">
            <dt>
              <label className="item-check with-text">
                <input
                  type="checkbox"
                  checked={smart.enabled}
                  onChange={(e) => void smart.toggle(e.target.checked)}
                />
                {t('settings.search.smartLabel')}
              </label>
            </dt>
            <dd className="muted">
              {smart.model.loading
                ? describeModelStatus(smart.model)
                : smart.model.error && smart.enabled
                  ? t('search.modelsFailed', { reason: modelErrorReason(smart.model.error) })
                  : isPhone() && !smart.enabled
                    ? t('settings.search.descPhoneOff')
                    : t('settings.search.descDefault')}
            </dd>
            {smart.enabled &&
              (smart.index.remaining > 0 || smart.index.unsaved > 0 || smart.index.nameOnly > 0) && (
                <dd className="muted search-index" aria-live="polite">
                  {smart.index.remaining > 0 && (
                    <div>
                      {smart.index.working
                        ? t('settings.search.indexingWorking', {
                            name: smart.index.working,
                            remaining: formatNumber(smart.index.remaining),
                          })
                        : tp('settings.search.toIndex', smart.index.remaining)}
                    </div>
                  )}
                  {!readOnly && smart.index.unsaved > 0 && (
                    <div>
                      {renderPluralWithSlots('settings.search.indexedUnsaved', smart.index.unsaved, {
                        action: (
                          <button
                            className="link"
                            type="button"
                            disabled={busy || smart.saving}
                            onClick={() => void smart.saveIndex()}
                          >
                            {t('common.save')}
                          </button>
                        ),
                      })}
                    </div>
                  )}
                  {smart.index.nameOnly > 0 && (
                    <div>{tp('settings.search.indexedNameOnly', smart.index.nameOnly)}</div>
                  )}
                </dd>
              )}
          </div>
        </dl>
      </section>

      <section
        className={`list-section${targetSection === 'appearance' ? ' target' : ''}`}
        id="appearance"
        aria-labelledby="s-appearance"
      >
        <h2 id="s-appearance">{t('settings.appearance.title')}</h2>
        <dl className="file-rows">
          <div className="file-row-item row-control">
            <dt>{t('settings.appearance.theme')}</dt>
            <dd>
              <div className="segmented" role="radiogroup" aria-label={t('settings.appearance.theme')}>
                {THEME_OPTIONS.map((option, idx) => {
                  const checked = theme === option
                  return (
                    <button
                      key={option}
                      ref={(el) => {
                        themeRefs.current[idx] = el
                      }}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked ? 0 : -1}
                      onClick={() => onSetTheme(option)}
                      onKeyDown={(e) => {
                        if (
                          e.key === 'ArrowRight' ||
                          e.key === 'ArrowDown' ||
                          e.key === 'ArrowLeft' ||
                          e.key === 'ArrowUp' ||
                          e.key === 'Home' ||
                          e.key === 'End'
                        ) {
                          e.preventDefault()
                          const nextIdx =
                            e.key === 'Home'
                              ? 0
                              : e.key === 'End'
                                ? THEME_OPTIONS.length - 1
                                : (idx + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + THEME_OPTIONS.length) %
                                  THEME_OPTIONS.length
                          onSetTheme(THEME_OPTIONS[nextIdx])
                          themeRefs.current[nextIdx]?.focus()
                        }
                      }}
                    >
                      {option === 'dark' ? t('settings.appearance.dark') : t('settings.appearance.light')}
                    </button>
                  )
                })}
              </div>
            </dd>
            <dd className="row-icon-btn" />
          </div>
          <div className="file-row-item row-control">
            <dt id="s-language-label">{t('settings.appearance.language')}</dt>
            <dd>
              <DropdownPicker
                id="s-language"
                className="lang-select"
                ariaLabel={t('settings.appearance.language')}
                ariaLabelledBy="s-language-label"
                sheetTitle={t('settings.appearance.language')}
                value={lang}
                options={SUPPORTED_LOCALES.map((loc) => ({ value: loc.code, label: loc.label }))}
                onChange={(code) => setLanguage(code as LocaleCode)}
              />
            </dd>
            <dd className="row-icon-btn" />
          </div>
        </dl>
      </section>

      <section
        className={`list-section${targetSection === 'network' ? ' target' : ''}`}
        id="network"
        aria-labelledby="s-network"
      >
        <h2 id="s-network">{t('settings.network.title')}</h2>
        <dl className="file-rows">
          <div className="file-row-item">
            <dt>{t('settings.network.chain')}</dt>
            <dd>{t('settings.network.chainValue', { name: networkName, chainId })}</dd>
            <dd className="row-icon-btn">
              {faucetUrl && (
                <a className="btn small" href={faucetUrl} target="_blank" rel="noreferrer">
                  {t('settings.network.getTestnet')}
                </a>
              )}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  )
})
