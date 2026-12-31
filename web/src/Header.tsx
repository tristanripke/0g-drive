// Top application header: brand, search box (in drive), status pills, theme toggle, and Ask trigger.

import { memo, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { useI18n } from './i18n'
import { Icon, type IconName } from './icons'
import { Logo } from './Logo'
import { SearchBox, type ModelStatus } from './SearchBox'
import type { Theme } from './theme'

export interface HeaderPill {
  id: string
  text: string
  icon?: IconName
  tone?: 'warn'
  className?: string
  onClick?: () => void
}

export const Header = memo(function Header({
  driveOpen,
  navOpen,
  onToggleNav,
  pills,
  search,
  searchOpen,
  searchActive,
  onOpenSearch,
  onCloseSearch,
  onOpenAssistant,
  assistOpen = false,
  askBtnRef,
  navToggleRef,
  theme,
  onToggleTheme,
  extraAction,
}: {
  driveOpen: boolean
  navOpen: boolean
  onToggleNav: () => void
  pills: HeaderPill[]
  search?: {
    value: string
    onChange: (v: string) => void
    onClear: () => void
    searching: boolean
    model: ModelStatus
    onRetry: () => void
  }
  searchOpen: boolean
  searchActive?: boolean
  onOpenSearch: () => void
  onCloseSearch: () => void
  onOpenAssistant?: () => void
  assistOpen?: boolean
  askBtnRef?: RefObject<HTMLButtonElement>
  navToggleRef?: RefObject<HTMLButtonElement>
  theme?: Theme
  onToggleTheme?: () => void
  extraAction?: ReactNode
}) {
  const { t } = useI18n()
  const searchWrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!searchOpen) return
    const input = searchWrapRef.current?.querySelector<HTMLInputElement>('input')
    input?.focus()
  }, [searchOpen])

  const searching = Boolean(searchActive || searchOpen || search?.value.trim())

  return (
    <header className={`header${searching ? ' is-searching' : ''}`}>
      <div className="brand">
        {driveOpen && (
          <button
            ref={navToggleRef}
            className="nav-toggle"
            type="button"
            onClick={onToggleNav}
            aria-label={t('nav.label')}
            aria-expanded={navOpen}
            aria-controls="places"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        )}
        <Logo className="logo-mark" />
        <span className="brand-name">{t('brand.drive')}</span>
      </div>
      {driveOpen && search && (
        // when the phone search closes, the focus goes back to the button that opens it
        <div className="search-wrap" ref={searchWrapRef} data-focus-fallback=".header .search-open-btn">
          <SearchBox
            value={search.value}
            onChange={(v) => {
              if (v.trim()) onOpenSearch()
              search.onChange(v)
            }}
            onClear={() => {
              search.onClear()
              onCloseSearch()
            }}
            searching={search.searching}
            model={search.model}
            onRetry={search.onRetry}
          />
        </div>
      )}
      <div className="status-pills">
        {pills.map((pill) =>
          driveOpen ? (
            pill.onClick ? (
              <button
                key={pill.id}
                type="button"
                className={`status-pill${pill.tone ? ` ${pill.tone}` : ''}${pill.className ? ` ${pill.className}` : ''}`}
                title={pill.text}
                onClick={pill.onClick}
              >
                {pill.icon && <Icon name={pill.icon} />}
                <span className="status-pill-text">{pill.text}</span>
              </button>
            ) : (
              <span
                key={pill.id}
                className={`status-pill${pill.tone ? ` ${pill.tone}` : ''}${pill.className ? ` ${pill.className}` : ''}`}
              >
                {pill.icon && <Icon name={pill.icon} />}
                <span className="status-pill-text">{pill.text}</span>
              </span>
            )
          ) : (
            <span key={pill.id} className="network-pill">
              {pill.text}
            </span>
          )
        )}
        {extraAction}
        {theme && onToggleTheme && (
          <button
            className="btn small ghost icon-only theme-switch"
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t('header.switchToLight') : t('header.switchToDark')}
            title={theme === 'dark' ? t('header.lightTheme') : t('header.darkTheme')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        )}
        {onOpenAssistant && (
          <button
            ref={askBtnRef}
            className={`btn small ghost ask-btn${driveOpen ? '' : ' ask-btn-standalone'}`}
            type="button"
            onClick={onOpenAssistant}
            aria-label={t('header.askAssistant')}
            aria-expanded={assistOpen}
            aria-controls={assistOpen ? 'assist-panel' : undefined}
            title={t('header.askAboutDrive')}
          >
            <Icon name="ask" />
            <span className="label">{t('header.ask')}</span>
          </button>
        )}
      </div>
      {driveOpen && search && (
        <>
          <button
            className="btn small ghost icon-only search-open-btn"
            type="button"
            onClick={onOpenSearch}
            aria-label={t('header.searchDrive')}
            title={t('header.searchDrive')}
          >
            <Icon name="search" />
          </button>
          <button
            className="btn small ghost icon-only search-close-btn"
            type="button"
            data-focus-fallback=".header .search-open-btn"
            onClick={() => {
              search.onClear()
              onCloseSearch()
            }}
            aria-label={t('header.closeSearch')}
            title={t('header.closeSearch')}
          >
            <Icon name="close" />
          </button>
        </>
      )}
    </header>
  )
})
