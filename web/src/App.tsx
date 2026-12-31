// Thin application bootstrap shell.
// Renders the Welcome screen immediately without importing ethers, @0gdrive/core,
// or the drive workspace views. Returning users, share-link visitors, and users
// starting onboarding lazy-load only the code path they need.

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { DriveStatus } from './Assistant'
import { BootSplash, resetBootClock } from './BootSplash'
import { SectionErrorBoundary } from './ErrorBoundary'
import { Header, type HeaderPill } from './Header'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { OnboardingPreview } from './OnboardingPreview'
import { isTouchDevice, OpenInWallet } from './OpenInWallet'
import { StartIcon } from './StartIcon'
import { useTheme } from './theme'
import { isNarrowViewport } from './useNarrowViewport'
import {
  hasExtension,
  hasWallet,
  isWalletDisconnected,
  lastUsedWallet,
  setWalletDisconnected,
  subscribeWallets,
  walletSnapshot,
} from './walletDiscovery'

const EMPTIED_KEY = '0gdrive:emptied'
const isShareHash = (hash: string) => hash.startsWith('#s=') || hash.startsWith('#e=')

let driveAppPromise: Promise<typeof import('./DriveApp')> | null = null
const preloadDriveApp = () => {
  driveAppPromise ??= import('./DriveApp')
  return driveAppPromise
}

const DriveApp = lazy(preloadDriveApp)
const ShareVisitorEntry = lazy(() => import('./ShareVisitorEntry'))
const AssistantPanel = lazy(() => import('./Assistant').then((m) => ({ default: m.AssistantPanel })))

const shouldAutoMountDrive =
  typeof window !== 'undefined' &&
  !isShareHash(window.location.hash) &&
  !isWalletDisconnected() &&
  lastUsedWallet() !== null

if (shouldAutoMountDrive) {
  void preloadDriveApp()
}

export default function App() {
  const { t } = useI18n()
  const [theme, toggleTheme, setTheme] = useTheme()
  useSyncExternalStore(subscribeWallets, walletSnapshot)
  const [shareHash, setShareHash] = useState<string | null>(() =>
    typeof window !== 'undefined' && isShareHash(window.location.hash) ? window.location.hash : null
  )
  const [driveBoot, setDriveBoot] = useState<{ active: boolean; action: 'connect' | 'lost' | null }>(() => ({
    active: shouldAutoMountDrive,
    action: null,
  }))
  const [assistOpen, setAssistOpen] = useState(false)
  const [assistPeek, setAssistPeek] = useState(false)
  const [assistEverOpened, setAssistEverOpened] = useState(false)
  const askBtnRef = useRef<HTMLButtonElement>(null)
  const [emptied] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(EMPTIED_KEY)
    } catch {
      return null
    }
  })

  useLayoutEffect(() => {
    document.documentElement.classList.add('viewport-locked')
    return () => {
      document.documentElement.classList.remove('viewport-locked')
    }
  }, [])

  useEffect(() => {
    if (driveBoot.active) return
    try {
      sessionStorage.removeItem(EMPTIED_KEY)
    } catch {
      // no storage here
    }
  }, [driveBoot.active])

  useEffect(() => {
    if (shareHash && isShareHash(window.location.hash)) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
  }, [shareHash])

  useEffect(() => {
    const onHash = () => {
      const h = window.location.hash
      if (isShareHash(h)) {
        setShareHash(h)
        history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
      } else {
        setShareHash(null)
      }
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const headerPills = useMemo<HeaderPill[]>(
    () => [{ id: 'testnet', text: t('header.testnet') }],
    [t]
  )

  const assistantStatus = useCallback<() => DriveStatus>(
    () => ({
      screen: 'start',
      walletConnected: false,
      network: '0G-Galileo-Testnet (Storage V2)',
      driveOpen: false,
      readOnly: false,
      recovery: 'unknown',
      password: 'unknown',
      onDeviceAi: 'off',
      view: 'drive',
      uploading: false,
      lowBalance: false,
      stopped: false,
    }),
    []
  )

  const assistFocusReturnRef = useRef(false)
  const closeAssistant = useCallback(() => {
    assistFocusReturnRef.current = true
    setAssistOpen(false)
    setAssistPeek(false)
  }, [])

  useEffect(() => {
    if (assistOpen || !assistFocusReturnRef.current) {
      assistFocusReturnRef.current = false
      return
    }
    assistFocusReturnRef.current = false
    askBtnRef.current?.focus({ preventScroll: true })
  }, [assistOpen])

  const toggleAssistant = useCallback(() => {
    const closing = assistOpen && !assistPeek
    setAssistPeek(false)
    if (!closing) setAssistEverOpened(true)
    setAssistOpen(!closing)
  }, [assistOpen, assistPeek])

  const expandAssistPeek = useCallback(() => setAssistPeek(false), [])

  const showForAssistant = useCallback(async (target: string) => {
    if (target === 'lost-wallet') {
      setDriveBoot({ active: true, action: 'lost' })
    }
    const { highlight } = await import('./Assistant')
    return highlight(target, () => {
      if (isNarrowViewport()) setAssistPeek(true)
    })
  }, [])

  const startConnecting = useCallback(() => {
    void preloadDriveApp()
    setDriveBoot({ active: true, action: 'connect' })
  }, [])

  const startLostWallet = useCallback(() => {
    void preloadDriveApp()
    setDriveBoot({ active: true, action: 'lost' })
  }, [])

  const abortBootToWelcome = useCallback(() => {
    setWalletDisconnected(true)
    resetBootClock()
    setDriveBoot({ active: false, action: null })
  }, [])

  const welcomeShell = (busyLabel?: string) => (
    <div className={['app', 'standalone-view', 'has-preview', assistOpen && !assistPeek && 'assistant-open'].filter(Boolean).join(' ')}>
      <div className="progress-line" role="progressbar" aria-hidden="true" />
      <OnboardingPreview />
      <Header
        driveOpen={false}
        navOpen={false}
        onToggleNav={() => undefined}
        pills={headerPills}
        searchOpen={false}
        onOpenSearch={() => undefined}
        onCloseSearch={() => undefined}
        onOpenAssistant={toggleAssistant}
        assistOpen={assistOpen && !assistPeek}
        askBtnRef={askBtnRef}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      <main className="main start-stage">
        <section className="hero welcome start-card" aria-labelledby="welcome-title">
          <StartIcon />
          <h1 id="welcome-title">{t('start.welcome.title')}</h1>
          <p className="welcome-sub">{t('start.welcome.sub')}</p>
          {hasWallet() && (
            <button
              className="btn primary welcome-cta"
              type="button"
              onPointerEnter={() => void preloadDriveApp()}
              onFocus={() => void preloadDriveApp()}
              onClick={startConnecting}
              aria-disabled={busyLabel !== undefined || undefined}
              data-guide="connect"
            >
              {busyLabel ?? t('start.welcome.getStarted')}
            </button>
          )}
          {!hasExtension() && !isTouchDevice() && (
            <p className="hero-hint">{t('start.welcome.installHint')}</p>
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
              onPointerEnter={() => void preloadDriveApp()}
              onFocus={() => void preloadDriveApp()}
              onClick={startLostWallet}
            >
              {t('start.welcome.lostAccess')}
            </button>
          </p>
        </section>
      </main>
      <p className="sr-only live-region" role="status" aria-live="polite" aria-atomic="true" />
      {assistEverOpened && (
        <SectionErrorBoundary onClose={closeAssistant}>
          <Suspense fallback={null}>
            <AssistantPanel
              open={assistOpen}
              peek={assistPeek}
              navOpen={false}
              theme={theme}
              onClose={closeAssistant}
              onExpandPeek={expandAssistPeek}
              getStatus={assistantStatus}
              show={showForAssistant}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}
    </div>
  )

  if (shareHash) {
    return (
      <SectionErrorBoundary resetKey={shareHash}>
        <Suspense
          fallback={
            <div className="app standalone-view">
              <main className="main start-stage">
                <div className="preview-loading" role="status">
                  <span className="spinner" aria-hidden="true" />
                  <span>{t('common.opening')}</span>
                </div>
              </main>
            </div>
          }
        >
          <ShareVisitorEntry
            hash={shareHash}
            theme={theme}
            onToggleTheme={toggleTheme}
            onExit={() => {
              history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
              setShareHash(null)
            }}
            onInvalid={() => setShareHash(null)}
          />
        </Suspense>
      </SectionErrorBoundary>
    )
  }

  if (driveBoot.active) {
    const fallback =
      driveBoot.action === null ? (
        <BootSplash onStartOver={abortBootToWelcome} />
      ) : (
        welcomeShell(driveBoot.action === 'connect' ? t('start.welcome.connecting') : undefined)
      )
    return (
      <SectionErrorBoundary>
        <Suspense fallback={fallback}>
          <DriveApp
            initialAction={driveBoot.action}
            onAbortBoot={abortBootToWelcome}
            theme={theme}
            toggleTheme={toggleTheme}
            setTheme={setTheme}
          />
        </Suspense>
      </SectionErrorBoundary>
    )
  }

  return welcomeShell()
}
