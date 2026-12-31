import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DriveState, DriveStore, FileMeta } from '@0gdrive/core'
import type { CommandItem } from './ActionMenu'
import type { ActivityEntry } from './ActivityView'
import type { DriveStatus } from './Assistant'
import { BootSplash } from './BootSplash'
import { useChanges } from './changes'
import { isInternalDragEvent, useInternalDrag } from './dragDrop'
import { DriveWorkspace } from './DriveWorkspace'
import { SectionErrorBoundary } from './ErrorBoundary'
import { useFocusKeeper } from './focusKeeper'
import { subFolders } from './format'
import { Header, type HeaderPill } from './Header'
import { useI18n } from './i18n'
import type { IconName } from './icons'
import { ensureNodeRelay } from './nodeRelay'
import { OnboardingPreview } from './OnboardingPreview'
import { useFileSelection } from './selection'
import type { SettingsSectionId } from './SettingsView'
import type { NavView } from './Sidebar'
import { useSmartDrive } from './SmartSearch'
import { deriveStanding } from './StandingNotice'
import { StartFlow } from './StartFlow'
import type { Theme } from './theme'
import { ToastStack, useToast } from './Toast'
import { countFileTypes, filterFilesByType, type FileTypeId } from './TypeFilter'
import { useCategories, useSuggestions } from './useCategories'
import { useDriveMutations } from './useDriveMutations'
import { MIN_PASSWORD, NETWORK, useDriveSession } from './useDriveSession'
import { useFloatReach } from './useFloatReach'
import { isNarrowViewport, useNarrowViewport } from './useNarrowViewport'
import { useUploadQueue, type RecordActivityFn } from './useUploadQueue'
import { WalletConnectDebug, WalletConnectDialog } from './WalletConnectDialog'
import { setWalletDisconnected } from './walletDiscovery'
import { WalletPicker } from './WalletPicker'

const AssistantPanel = lazy(() => import('./Assistant').then((m) => ({ default: m.AssistantPanel })))

ensureNodeRelay()

export default function DriveApp({
  initialAction = null,
  onAbortBoot,
  theme,
  toggleTheme,
  setTheme,
}: {
  initialAction?: 'connect' | 'lost' | null
  onAbortBoot?: () => void
  theme: Theme
  toggleTheme: () => void
  setTheme: (th: Theme) => void
}) {
  const { t, tp } = useI18n()
  const [loadedDrive, setDrive] = useState<DriveState | null>(null)
  const [currentPath, setCurrentPath] = useState('')
  const [view, setView] = useState<NavView>('drive')
  const [settingsTarget, setSettingsTarget] = useState<SettingsSectionId | null>(null)
  const [categorizeFor, setCategorizeFor] = useState<string[] | null>(null)
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [unseenFailures, setUnseenFailures] = useState(0)
  const [failuresOnly, setFailuresOnly] = useState(false)
  const [busyText, setBusy] = useState<string | null>(null)
  const [dragActive, setDragActive] = useState(false)
  const [fundsOpen, setFundsOpen] = useState(false)
  const [dismissedNoticeKey, setDismissedNoticeKey] = useState<string | null>(null)
  const [statusAnnouncement, setStatusAnnouncement] = useState('')
  const [previewFor, setPreviewFor] = useState<FileMeta | null>(null)
  const [expandedFolders, setExpandedFolders] = useState<string[]>([])
  const [navOpen, setNavOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [assistOpen, setAssistOpen] = useState(false)
  const [assistPeek, setAssistPeek] = useState(false)
  const [assistEverOpened, setAssistEverOpened] = useState(false)
  const [tileMenuOpen, setTileMenuOpen] = useState(false)
  const narrow = useNarrowViewport()
  const [driveEntering, setDriveEntering] = useState(false)
  const prevDriveOpenRef = useRef<boolean | null>(null)
  const [layout, setLayout] = useState<'list' | 'grid'>(() => {
    try {
      return localStorage.getItem('0gdrive:layout') === 'grid' ? 'grid' : 'list'
    } catch {
      return 'list'
    }
  })
  const [typeFilter, setTypeFilter] = useState<ReadonlySet<FileTypeId>>(() => new Set())
  const typeFilterTriggerRef = useRef<HTMLButtonElement>(null)

  const {
    selectedIds,
    selectedSet,
    selectFile,
    clearSelection,
    toggleAllSelection,
    pruneSelection,
  } = useFileSelection()

  const activityId = useRef(0)
  const [hasFloat, floatContainer] = useFloatReach()
  const storeRef = useRef<DriveStore | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const askBtnRef = useRef<HTMLButtonElement>(null)
  const navToggleRef = useRef<HTMLButtonElement>(null)
  const viewRef = useRef(view)
  viewRef.current = view

  const loadStored = useCallback(async () => (storeRef.current ? storeRef.current.loadDrive() : null), [])
  const changes = useChanges(loadedDrive, loadStored, setDrive)
  const drive = changes.drive
  const driveRef = useRef(drive)
  driveRef.current = drive
  const busy = busyText ?? changes.working

  const { toasts, show: showToast, close: closeToast, closeKind: closeToastKind } = useToast()

  const recordActivity = useCallback<RecordActivityFn>((entry) => {
    setActivities((prev) => [{ id: ++activityId.current, ts: Date.now(), ...entry }, ...prev].slice(0, 80))
    if (entry.failed && viewRef.current !== 'activity') {
      setUnseenFailures((n) => n + 1)
    }
  }, [])

  const log = useCallback(
    (msg: string) => {
      const lower = msg.toLowerCase()
      const failedFlag =
        lower.includes('failed') ||
        lower.includes('could not') ||
        lower.includes('couldn’t') ||
        lower.includes('stopped')
      const icon: IconName = failedFlag
        ? 'alert'
        : lower.includes('share') || lower.includes('link')
          ? 'share'
          : lower.includes('moved')
            ? 'move'
            : lower.includes('updated with changes') || lower.includes('loaded')
              ? 'sync'
              : 'check'
      recordActivity({ icon, text: msg, failed: failedFlag })
    },
    [recordActivity]
  )

  useEffect(() => {
    if (view === 'activity') setUnseenFailures(0)
  }, [view])

  const failed = useCallback(
    (what: string) => (err: Error) => {
      recordActivity({ icon: 'alert', failed: true, text: what, detail: err.message })
      showToast({
        kind: 'error',
        text: what,
        error: true,
        action: { label: t('common.details'), run: () => setView('activity') },
      })
    },
    [recordActivity, showToast, t]
  )

  const announceStatus = useCallback((message: string) => {
    setStatusAnnouncement('')
    requestAnimationFrame(() => setStatusAnnouncement(message))
  }, [])

  // Ref for queue passed into useDriveSession so session and upload hooks stay cleanly decoupled.
  const queueRef = useRef<ReturnType<typeof useUploadQueue>['queue']>([])
  const session = useDriveSession({
    initialAction,
    storeRef,
    loadedDrive,
    setDrive,
    drive,
    driveRef,
    busy,
    setBusy,
    queueRef,
    recordActivity,
    log,
    failed,
    showToast,
    setCurrentPath,
    pruneSelection,
  })

  const clearDismissedNotice = useCallback(() => setDismissedNoticeKey(null), [])
  const uploads = useUploadQueue({
    wallet: session.wallet,
    masterKeyHex: session.masterKeyHex,
    readOnly: session.readOnly,
    standing: session.standing,
    view,
    currentPath,
    drive,
    storeRef,
    recordActivity,
    reloadDrive: session.reloadDrive,
    refreshStanding: session.refreshStanding,
    onClearDismissedNotice: clearDismissedNotice,
  })
  queueRef.current = uploads.queue

  const smartResultsRef = useRef<ReturnType<typeof useSmartDrive>['results']>(null)
  const catsRef = useRef<ReturnType<typeof useCategories>>(null)
  const searchModeRef = useRef(false)

  const mutations = useDriveMutations({
    wallet: session.wallet,
    masterKeyHex: session.masterKeyHex,
    drive,
    driveRef,
    storeRef,
    currentPath,
    setCurrentPath,
    setExpandedFolders,
    view,
    setView,
    setNavOpen,
    readOnly: session.readOnly,
    busy,
    changesAdd: changes.add,
    failed,
    recordActivity,
    showToast,
    closeToastKind,
    announceStatus,
    clearSelection,
    selectedIds,
    selectedSet,
    searchModeRef,
    smartResultsRef,
    catsRef,
  })

  const smartReload = useCallback(async () => void (await session.reloadDrive()), [session.reloadDrive])
  const smart = useSmartDrive({
    drive,
    storeRef,
    currentPath,
    loadBytes: mutations.loadBytes,
    reloadDrive: smartReload,
    changesAdd: changes.add,
    showToast,
    log,
    setBusy,
    readOnly: session.readOnly,
    paused: busy !== null || uploads.uploading || previewFor !== null,
  })
  smartResultsRef.current = smart.results
  const searchMode = smart.results !== null
  searchModeRef.current = searchMode

  const catsActive = view === 'tags' || categorizeFor !== null
  const cats = useCategories(drive, smart.enabled, !smart.model.loading && !smart.model.error, catsActive)
  catsRef.current = cats
  const suggestions = useSuggestions(cats)

  // Expand tree ancestors when navigating into a deep folder.
  useEffect(() => {
    if (currentPath === '') return
    const ancestors: string[] = []
    let p = ''
    for (const seg of currentPath.split('/')) {
      p = p ? `${p}/${seg}` : seg
      ancestors.push(p)
    }
    setExpandedFolders((prev) => [...new Set([...prev, ...ancestors])])
  }, [currentPath])

  const setFolderExpanded = useCallback((p: string, open: boolean) => {
    setExpandedFolders((prev) => (open ? [...new Set([...prev, p])] : prev.filter((x) => x !== p)))
  }, [])
  const toggleFolder = useCallback((p: string) => {
    setExpandedFolders((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]))
  }, [])

  const copyAccountId = useCallback(
    (id: string) => {
      void navigator.clipboard.writeText(id).then(
        () => showToast({ kind: 'copy', text: t('app.toast.accountIdCopied') }),
        () => log(t('funds.accountIdLog', { id }))
      )
    },
    [showToast, log, t]
  )

  const copyWalletAddress = useCallback(
    (address: string) => {
      void navigator.clipboard.writeText(address).then(
        () => showToast({ kind: 'copy', text: t('app.toast.walletAddressCopied') }),
        () => log(t('app.log.walletAddress', { address }))
      )
    },
    [showToast, log, t]
  )

  const navKey = `${currentPath}|${view}|${searchMode ? '1' : '0'}|${smart.resultsQuery}`
  const suggestFocusReturnRef = useRef(true)
  const suggestBtnRef = useRef<HTMLButtonElement>(null)
  const closeSuggestionsSilently = useCallback(() => {
    suggestFocusReturnRef.current = false
    smart.dismissSuggestions()
    suggestions.close()
  }, [smart.dismissSuggestions, suggestions.close])

  const closeSuggestions = useCallback(() => {
    suggestFocusReturnRef.current = true
    smart.dismissSuggestions()
    suggestions.close()
  }, [smart.dismissSuggestions, suggestions.close])

  useEffect(() => {
    if (navKey) clearSelection()
  }, [navKey, clearSelection])
  useEffect(() => {
    if (navKey) setTypeFilter((prev) => (prev.size === 0 ? prev : new Set()))
  }, [navKey])
  useEffect(() => {
    if (navKey) closeSuggestionsSilently()
  }, [navKey, closeSuggestionsSilently])

  const searchWhere = useMemo(() => {
    if (!smart.results) return undefined
    const map: Record<string, string> = {}
    for (const h of smart.results) map[h.meta.id] = h.folder
    return map
  }, [smart.results])

  const baseShownFiles = useMemo(() => {
    if (searchMode && smart.results) return smart.results.map((r) => r.meta)
    if (view === 'trash') return drive?.trash?.files ?? []
    if (view === 'tags' && cats) return [...cats.files.values()].map((f) => f.meta)
    if (view === 'drive') return drive?.folders.get(currentPath)?.files ?? []
    return []
  }, [searchMode, smart.results, view, drive, currentPath, cats])

  const supportsTypeFilter = searchMode || view === 'drive' || view === 'trash'
  const typeFilterActive = supportsTypeFilter && typeFilter.size > 0
  const typeCounts = useMemo(
    () => (supportsTypeFilter ? countFileTypes(baseShownFiles) : null),
    [supportsTypeFilter, baseShownFiles]
  )
  const shownFiles = useMemo(
    () => (typeFilterActive ? filterFilesByType(baseShownFiles, typeFilter) : baseShownFiles),
    [typeFilterActive, baseShownFiles, typeFilter]
  )

  useEffect(() => {
    if (!typeFilterActive) return
    pruneSelection(new Set(shownFiles.map((f) => f.id)))
  }, [typeFilterActive, shownFiles, pruneSelection])

  const clearTypeFilter = useCallback(() => {
    setTypeFilter(new Set())
    typeFilterTriggerRef.current?.focus({ preventScroll: true })
  }, [])

  const openSettings = useCallback(
    (section: SettingsSectionId | null = null) => {
      smart.clearSearch()
      setSearchOpen(false)
      setView('settings')
      setSettingsTarget(section)
      setNavOpen(false)
    },
    [smart.clearSearch]
  )

  useEffect(() => {
    if (view || currentPath !== undefined) setNavOpen(false)
  }, [view, currentPath])

  const closeNav = useCallback(() => setNavOpen(false), [])
  useFocusKeeper(`${view}|${currentPath}|${searchMode ? 'search' : ''}`)

  // Dismiss a visible hover/focus tooltip on Escape without moving focus or closing panels.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const focusedTip = document.activeElement?.closest?.('.tooltip-trigger') ?? null
      const hoveredTip = document.querySelector('.tooltip-trigger:hover')
      const shownTip = [focusedTip, hoveredTip].find((el) => {
        if (!el || el.classList.contains('tip-dismissed') || !el.matches(':hover, :focus-visible, .show-tip')) return false
        const after = getComputedStyle(el, '::after')
        return after.content !== 'none' && after.display !== 'none'
      })
      if (!shownTip) return
      shownTip.classList.add('tip-dismissed')
      const clear = () => {
        shownTip.classList.remove('tip-dismissed')
        shownTip.removeEventListener('mouseleave', clear)
        shownTip.removeEventListener('focusout', clear)
      }
      shownTip.addEventListener('mouseleave', clear, { once: true })
      shownTip.addEventListener('focusout', clear, { once: true })
      e.preventDefault()
      e.stopPropagation()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const driveOpen = drive !== null && !session.keyFileNudge
  const canDropHere = driveOpen && view === 'drive' && !searchMode && !session.readOnly && session.standing?.verdict !== 'stop'
  const internalDrag = useInternalDrag({
    enabled: driveOpen && !session.readOnly && busy === null && view !== 'trash',
    onDropPayload: mutations.handleInternalDrop,
  })

  useEffect(() => {
    if (!driveOpen) return
    let depth = 0
    const hasFiles = (e: DragEvent) => !isInternalDragEvent(e) && Array.from(e.dataTransfer?.types ?? []).includes('Files')
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth++
      setDragActive(true)
    }
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
    }
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragActive(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setDragActive(false)
      if (canDropHere && e.dataTransfer?.files.length) {
        void uploads.pickFilesForUpload(e.dataTransfer.files)
      }
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [driveOpen, canDropHere, uploads.pickFilesForUpload])

  const standingBanner = useMemo(
    () =>
      driveOpen
        ? deriveStanding({
            readOnly: session.readOnly,
            standing: session.standing,
            accountBalance: session.accountBalance,
            onExitReadOnly: () => window.location.reload(),
            onAddFunds: () => setFundsOpen(true),
          })
        : null,
    [driveOpen, session.readOnly, session.standing, session.accountBalance]
  )

  const activeStandingKey = standingBanner
    ? `${standingBanner.kind}:${session.standing?.reason ?? ''}:${session.accountBalance?.low ? 'low' : 'ok'}`
    : null

  useEffect(() => {
    if (!activeStandingKey) setDismissedNoticeKey(null)
  }, [activeStandingKey])

  const noticeVisible = standingBanner !== null && dismissedNoticeKey !== activeStandingKey

  const headerPills = useMemo<HeaderPill[]>(() => {
    const list: HeaderPill[] = []
    if (driveOpen) {
      if (session.readOnly) {
        list.push({
          id: 'readonly',
          text: t('header.readOnly'),
          icon: 'wallet',
          tone: 'warn',
          className: 'ro-badge',
          onClick: () => setDismissedNoticeKey(null),
        })
      }
      if (!session.readOnly && session.standing?.verdict === 'stop') {
        list.push({
          id: 'paused',
          text: t('header.uploadsPaused'),
          icon: 'paused',
          tone: 'warn',
          onClick: () => setDismissedNoticeKey(null),
        })
      } else if (!session.readOnly && session.accountBalance?.low) {
        list.push({
          id: 'low',
          text: t('header.lowBalance'),
          icon: 'alert',
          tone: 'warn',
          onClick: () => setDismissedNoticeKey(null),
        })
      }
    }
    list.push({
      id: 'testnet',
      text: NETWORK.name === 'testnet' ? t('header.testnet') : NETWORK.chainName,
    })
    return list
  }, [driveOpen, session.readOnly, session.standing, session.accountBalance, t])

  const assistantStatusRef = useRef<() => DriveStatus>(() => ({
    screen: 'start',
    walletConnected: false,
    network: `${NETWORK.chainName} (Storage V2)`,
    driveOpen: false,
    readOnly: false,
    recovery: 'unknown',
    password: 'unknown',
    onDeviceAi: 'off',
    view: 'drive',
    uploading: false,
    lowBalance: false,
    stopped: false,
  }))
  assistantStatusRef.current = () => ({
    screen: driveOpen ? 'drive' : 'start',
    walletConnected: !!session.wallet && !session.readOnly,
    network: `${NETWORK.chainName} (Storage V2)`,
    driveOpen: !!session.masterKeyHex,
    readOnly: session.readOnly,
    recovery: session.hasBackup ? 'on' : session.hasBackup === false ? 'off' : session.wallet && !session.backupCheckError ? 'checking' : 'unknown',
    password: session.hasPassword ? 'set' : session.hasPassword === false ? 'not-set' : 'unknown',
    onDeviceAi: !smart.enabled ? 'off' : smart.model.loading ? 'loading' : smart.model.error ? 'error' : 'ready',
    view: view === 'trash' ? 'trash' : 'drive',
    uploading: uploads.uploading,
    lowBalance: !!session.wallet && !session.readOnly && Boolean(session.accountBalance?.low),
    stopped: !!session.wallet && !session.readOnly && session.standing?.verdict === 'stop',
  })
  const assistantStatus = useCallback(() => assistantStatusRef.current(), [])

  useEffect(() => {
    if (session.booting) return
    if (prevDriveOpenRef.current === false && driveOpen) {
      setDriveEntering(true)
      const timer = setTimeout(() => setDriveEntering(false), 400)
      prevDriveOpenRef.current = driveOpen
      return () => clearTimeout(timer)
    }
    prevDriveOpenRef.current = driveOpen
  }, [driveOpen, session.booting])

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
    const hasBox = (el: HTMLElement | null): el is HTMLElement => !!el && el.getClientRects().length > 0
    const navToggle = document.querySelector<HTMLButtonElement>('.header .nav-toggle')
    const target = [askBtnRef.current, navToggle].find(hasBox)
    target?.focus({ preventScroll: true })
  }, [assistOpen])

  const toggleAssistant = useCallback(() => {
    const closing = assistOpen && !assistPeek
    setAssistPeek(false)
    if (!closing) {
      closeSuggestionsSilently()
      setAssistEverOpened(true)
    }
    setAssistOpen(!closing)
  }, [assistOpen, assistPeek, closeSuggestionsSilently])

  const openAssistantFromSidebar = useCallback(() => {
    closeSuggestionsSilently()
    setAssistEverOpened(true)
    setAssistOpen(true)
    setAssistPeek(false)
  }, [closeSuggestionsSilently])

  const openFilesSuggestions = useCallback(() => {
    assistFocusReturnRef.current = false
    setAssistOpen(false)
    setAssistPeek(false)
    suggestFocusReturnRef.current = true
    void smart.findSuggestions()
  }, [smart.findSuggestions])

  const openTagsSuggestions = useCallback(() => {
    assistFocusReturnRef.current = false
    setAssistOpen(false)
    setAssistPeek(false)
    suggestFocusReturnRef.current = true
    void suggestions.run()
  }, [suggestions.run])

  const expandAssistPeek = useCallback(() => setAssistPeek(false), [])

  const showForAssistant = useCallback(
    async (target: string) => {
      const { highlight } = await import('./Assistant')
      return highlight(target, ({ sidebar, view: targetView, section }) => {
        if (target === 'lost-wallet') session.setLostOpen(true)
        if (targetView === 'settings') openSettings((section as SettingsSectionId) ?? null)
        else if (targetView === 'activity') {
          smart.clearSearch()
          setView('activity')
        } else if (targetView === 'drive') {
          smart.clearSearch()
          setView('drive')
        }
        if (isNarrowViewport()) {
          setAssistPeek(true)
          if (sidebar) setNavOpen(true)
        }
      })
    },
    [openSettings, session.setLostOpen, smart.clearSearch]
  )

  const chooseLayout = useCallback((l: 'list' | 'grid') => {
    setLayout(l)
    try {
      localStorage.setItem('0gdrive:layout', l)
    } catch {
      return
    }
  }, [])

  const shownFolders = useMemo(() => {
    if (!driveOpen || view !== 'drive' || searchMode || !drive) return []
    const direct = subFolders(drive, currentPath)
    if (direct.length === 0) return []
    const directSet = new Set(direct)
    const childCounts = new Map<string, number>()
    for (const p of drive.paths) {
      const slash = p.lastIndexOf('/')
      if (slash > 0) {
        const parent = p.slice(0, slash)
        if (directSet.has(parent)) childCounts.set(parent, (childCounts.get(parent) ?? 0) + 1)
      }
    }
    const maxUpdated = new Map<string, number>()
    const prefix = currentPath === '' ? '' : `${currentPath}/`
    for (const [fPath, manifest] of drive.folders) {
      if (!manifest || manifest.updatedAt <= 0) continue
      if (prefix && !fPath.startsWith(prefix)) continue
      const rest = prefix ? fPath.slice(prefix.length) : fPath
      if (!rest) continue
      const slash = rest.indexOf('/')
      const top = slash >= 0 ? `${prefix}${rest.slice(0, slash)}` : fPath
      if (directSet.has(top)) {
        const prev = maxUpdated.get(top)
        if (prev === undefined || manifest.updatedAt > prev) maxUpdated.set(top, manifest.updatedAt)
      }
    }
    return direct.map((path) => {
      const folders = childCounts.get(path) ?? 0
      const files = drive.folders.get(path)?.files.length ?? 0
      const summary =
        folders > 0 && files > 0
          ? t('format.folderSummaryTwo', {
              folders: tp('common.folderCount', folders),
              files: tp('common.fileCount', files),
            })
          : folders > 0
            ? tp('common.folderCount', folders)
            : tp('common.fileCount', files)
      return { path, summary, updatedAt: maxUpdated.get(path) }
    })
  }, [driveOpen, view, searchMode, drive, currentPath, t, tp])

  // Read catsRef inside fileCommands so background AI indexing never busts memo(FileRow).
  const fileCommands = useCallback(
    (meta: FileMeta): CommandItem[] => {
      const fileFolder =
        searchWhere?.[meta.id] ?? (view === 'tags' ? catsRef.current?.files.get(meta.id)?.folder : undefined) ?? currentPath
      if (view === 'trash' && !searchMode) {
        return [
          {
            id: 'restore',
            label: t('common.restore'),
            icon: 'restore',
            disabled: busyText !== null,
            run: () => mutations.restoreFile(meta),
          },
          {
            id: 'delete',
            label: t('common.deleteForever'),
            icon: 'deleteForever',
            danger: true,
            disabled: busyText !== null,
            run: () => void mutations.deleteFileForever(meta),
          },
        ]
      }
      const items: CommandItem[] = [
        {
          id: 'download',
          label: t('common.download'),
          icon: 'download',
          disabled: busyText !== null,
          run: () => void mutations.download(meta),
        },
        {
          id: 'share',
          label: t('common.share'),
          icon: 'share',
          guide: 'share',
          disabled: busyText !== null || !meta.wrappedKey,
          title: meta.wrappedKey ? undefined : t('files.reuploadToShare'),
          run: () => mutations.openShare(meta, fileFolder),
        },
      ]
      if (!session.readOnly) {
        items.push(
          {
            id: 'move',
            label: t('common.moveTo'),
            icon: 'move',
            wide: true,
            disabled: busyText !== null,
            run: () => mutations.openMove({ kind: 'files', items: [{ id: meta.id, folder: fileFolder }], label: meta.name }),
          },
          {
            id: 'rename',
            label: t('common.rename'),
            icon: 'rename',
            wide: true,
            disabled: busyText !== null,
            run: () => mutations.openRename(meta, fileFolder),
          }
        )
      }
      items.push({
        id: 'trash',
        label: t('common.moveToTrash'),
        icon: 'trash',
        danger: true,
        inline: false,
        disabled: busyText !== null,
        run: () => mutations.trashFiles(fileFolder, [meta]),
      })
      return items
    },
    [
      searchWhere,
      view,
      currentPath,
      searchMode,
      busyText,
      session.readOnly,
      t,
      mutations.restoreFile,
      mutations.deleteFileForever,
      mutations.download,
      mutations.openShare,
      mutations.openMove,
      mutations.openRename,
      mutations.trashFiles,
    ]
  )

  const folderCommands = useCallback(
    (path: string): CommandItem[] => {
      const items: CommandItem[] = []
      if (!session.readOnly) {
        items.push(
          {
            id: 'move',
            label: t('common.moveTo'),
            icon: 'move',
            disabled: busy !== null,
            run: () => mutations.openMove({ kind: 'folder', path }),
          },
          {
            id: 'rename',
            label: t('common.rename'),
            icon: 'rename',
            disabled: busy !== null,
            run: () => mutations.openFolderRename(path),
          }
        )
      }
      items.push({
        id: 'trash',
        label: t('common.moveToTrash'),
        icon: 'trash',
        danger: true,
        inline: false,
        disabled: busy !== null,
        run: () => void mutations.removeFolder(path),
      })
      return items
    },
    [session.readOnly, busy, t, mutations.openMove, mutations.openFolderRename, mutations.removeFolder]
  )

  const toggleAll = useCallback(() => toggleAllSelection(shownFiles.map((f) => f.id)), [toggleAllSelection, shownFiles])
  const toggleNav = useCallback(() => setNavOpen((o) => !o), [])
  const openSearchBar = useCallback(() => setSearchOpen(true), [])
  const closeSearchBar = useCallback(() => setSearchOpen(false), [])
  const openFilePreview = useCallback(
    (m: FileMeta) => {
      clearSelection()
      setPreviewFor(m)
    },
    [clearSelection]
  )
  const openDriveFolder = useCallback((p: string) => setCurrentPath(p), [])
  const goToFolderFromSearch = useCallback(
    (p: string) => {
      smart.clearSearch()
      setSearchOpen(false)
      setView('drive')
      setCurrentPath(p)
    },
    [smart.clearSearch]
  )
  const goToFolderFromTags = useCallback((p: string) => {
    setView('drive')
    setCurrentPath(p)
  }, [])
  const navigateFromSidebar = useCallback(
    (nextView: NavView) => {
      smart.clearSearch()
      setSearchOpen(false)
      setSettingsTarget(null)
      setNavOpen(false)
      setView(nextView)
    },
    [smart.clearSearch]
  )
  const selectFolderFromSidebar = useCallback(
    (path: string) => {
      smart.clearSearch()
      setSearchOpen(false)
      setNavOpen(false)
      setView('drive')
      setCurrentPath(path)
    },
    [smart.clearSearch]
  )
  const bumpBalanceTick = useCallback(() => session.setBalanceTick((tk) => tk + 1), [session.setBalanceTick])
  const emptyDriveByKey = useCallback((key: Uint8Array) => session.emptyAccount({ masterKey: key }), [session.emptyAccount])

  const uploadBlocked = session.standing?.verdict === 'stop'
  const showDrive = useCallback(() => {
    if (viewRef.current === 'drive' && !searchMode) return
    smart.clearSearch()
    setSearchOpen(false)
    setSettingsTarget(null)
    setView('drive')
  }, [searchMode, smart.clearSearch])

  const headerSearch = useMemo(
    () => ({
      value: smart.query,
      onChange: smart.setQuery,
      onClear: smart.clearSearch,
      searching: smart.searching,
      model: smart.model,
      onRetry: smart.retryModels,
    }),
    [smart.query, smart.setQuery, smart.clearSearch, smart.searching, smart.model, smart.retryModels]
  )

  const sidebarCreate = useMemo(() => {
    if (session.readOnly) return null
    return {
      onNewFolder: () => {
        showDrive()
        mutations.openNewFolder()
      },
      onUploadFiles: () => {
        showDrive()
        fileInputRef.current?.click()
      },
      newFolderDisabled: busyText !== null,
      uploadOff:
        uploadBlocked && standingBanner
          ? { reason: standingBanner.text, onPress: clearDismissedNotice }
          : null,
    }
  }, [session.readOnly, showDrive, mutations.openNewFolder, busyText, uploadBlocked, standingBanner, clearDismissedNotice])

  const dialogBusy = busyText !== null

  if (session.booting) {
    return (
      <BootSplash
        onStartOver={
          onAbortBoot ??
          (() => {
            setWalletDisconnected(true)
            window.location.reload()
          })
        }
      />
    )
  }

  return (
    <>
      {!driveOpen ? (
        <div className={['app', 'standalone-view', 'has-preview', assistOpen && !assistPeek && 'assistant-open'].filter(Boolean).join(' ')}>
          <div
            className={`progress-line${busy !== null ? ' on' : ''}`}
            role="progressbar"
            aria-hidden={busy === null}
            aria-label={busy ?? undefined}
          />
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
          <StartFlow
            wallet={session.wallet}
            reconnecting={session.reconnecting}
            connecting={session.connecting}
            connectError={session.connectError}
            lostOpen={session.lostOpen}
            setLostOpen={session.setLostOpen}
            lostAddress={session.lostAddress}
            setLostAddress={session.setLostAddress}
            lostPassword={session.lostPassword}
            setLostPassword={session.setLostPassword}
            lostBusy={session.lostBusy}
            lostError={session.lostError}
            setLostError={session.setLostError}
            emptied={session.emptied}
            storageSignIn={session.storageSignIn}
            setStorageSignIn={session.setStorageSignIn}
            needSignIn={session.needSignIn}
            otherWallet={session.otherWallet}
            hasBackup={session.hasBackup}
            backupCheckError={session.backupCheckError}
            card={session.card}
            masterKeyHex={session.masterKeyHex}
            openingDrive={session.localKeyMatchesCard}
            restoreBusy={session.restoreBusy}
            restoreError={session.restoreError}
            restorePassword={session.restorePassword}
            setRestorePassword={session.setRestorePassword}
            showPasswordRestore={session.showPasswordRestore}
            setShowPasswordRestore={session.setShowPasswordRestore}
            setupStanding={session.setupStanding}
            unstableFor={session.unstableFor}
            setupPw1={session.setupPw1}
            setSetupPw1={session.setSetupPw1}
            setupPw2={session.setupPw2}
            setSetupPw2={session.setSetupPw2}
            keyFileNudge={session.keyFileNudge}
            minPassword={MIN_PASSWORD}
            onConnect={() => void session.connect()}
            onDisconnect={() => void session.disconnect()}
            onSwitchWallet={() => void session.switchAccount()}
            onStorageSignIn={session.onStorageSignIn}
            onRetryCheckBackup={() => session.wallet && void session.checkBackup(session.wallet.address)}
            onCreateDrive={() => void session.createDrive()}
            onCreateDriveWithPassword={() => void session.createDriveWithPassword()}
            onRestoreBySignature={() => void session.restoreBySignature()}
            onRestoreByPassword={() => void session.restoreByPassword()}
            onRecoverWithoutWallet={() => void session.recoverWithoutWallet()}
            onEmptySignedInAccount={(s) => void session.emptyAccount({ signIn: s })}
            onImportKey={session.handleImportKey}
            onExportKeyFile={session.downloadKeyBackup}
            onDismissKeyFileNudge={() => session.setKeyFileNudge(false)}
            onReadSetupStanding={() => void session.readSetupStanding()}
            onCopyAccountId={copyAccountId}
            log={log}
          />
          <p className="sr-only live-region" role="status" aria-live="polite" aria-atomic="true">
            {statusAnnouncement}
          </p>
          <ToastStack toasts={toasts} onClose={closeToast} />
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
      ) : (
        <DriveWorkspace
          drive={drive}
          wallet={session.wallet}
          masterKeyHex={session.masterKeyHex}
          card={session.card}
          standing={session.standing}
          storageSignIn={session.storageSignIn}
          setStorageSignIn={session.setStorageSignIn}
          accountBalance={session.accountBalance}
          hasPassword={session.hasPassword}
          hasBackup={session.hasBackup}
          readOnly={session.readOnly}
          restoreBusy={session.restoreBusy}
          restoreError={session.restoreError}
          busy={busy}
          busyText={busyText}
          dialogBusy={dialogBusy}
          checkedAt={session.checkedAt}
          networkName={NETWORK.chainName}
          chainId={NETWORK.chainId}
          faucetUrl={NETWORK.faucetUrl}
          minPassword={MIN_PASSWORD}
          view={view}
          setView={setView}
          currentPath={currentPath}
          setCurrentPath={setCurrentPath}
          settingsTarget={settingsTarget}
          layout={layout}
          chooseLayout={chooseLayout}
          narrow={narrow}
          driveEntering={driveEntering}
          navOpen={navOpen}
          toggleNav={toggleNav}
          closeNav={closeNav}
          expandedFolders={expandedFolders}
          toggleFolder={toggleFolder}
          setFolderExpanded={setFolderExpanded}
          sidebarCreate={sidebarCreate}
          navigateFromSidebar={navigateFromSidebar}
          selectFolderFromSidebar={selectFolderFromSidebar}
          headerPills={headerPills}
          headerSearch={headerSearch}
          searchOpen={searchOpen}
          openSearchBar={openSearchBar}
          closeSearchBar={closeSearchBar}
          searchMode={searchMode}
          searchWhere={searchWhere}
          smart={smart}
          standingBanner={standingBanner}
          noticeVisible={noticeVisible}
          activeStandingKey={activeStandingKey}
          setDismissedNoticeKey={setDismissedNoticeKey}
          uploadBlocked={uploadBlocked}
          shownFolders={shownFolders}
          baseShownFiles={baseShownFiles}
          shownFiles={shownFiles}
          selectedIds={selectedIds}
          selectFile={selectFile}
          toggleAll={toggleAll}
          clearSelection={clearSelection}
          typeFilter={typeFilter}
          setTypeFilter={setTypeFilter}
          typeFilterActive={typeFilterActive}
          typeCounts={typeCounts}
          typeFilterTriggerRef={typeFilterTriggerRef}
          clearTypeFilter={clearTypeFilter}
          cats={cats}
          catsRef={catsRef}
          suggestions={suggestions}
          categorizeFor={categorizeFor}
          setCategorizeFor={setCategorizeFor}
          ownNameProblem={mutations.ownNameProblem}
          createCategory={mutations.createCategory}
          newCategory={mutations.newCategory}
          renameCategory={mutations.renameCategory}
          deleteCategory={mutations.deleteCategory}
          applyTagChanges={mutations.applyTagChanges}
          takeOutOfCategory={mutations.takeOutOfCategory}
          activities={activities}
          unseenFailures={unseenFailures}
          failuresOnly={failuresOnly}
          setFailuresOnly={setFailuresOnly}
          fileCommands={fileCommands}
          folderCommands={folderCommands}
          loadBytes={mutations.loadBytes}
          saved={mutations.saved}
          download={mutations.download}
          openFilePreview={openFilePreview}
          openDriveFolder={openDriveFolder}
          goToFolderFromSearch={goToFolderFromSearch}
          goToFolderFromTags={goToFolderFromTags}
          openShare={mutations.openShare}
          openMove={mutations.openMove}
          openNewFolder={mutations.openNewFolder}
          trashSelected={mutations.trashSelected}
          restoreSelected={mutations.restoreSelected}
          emptyTrash={mutations.emptyTrash}
          internalDrag={internalDrag}
          dragActive={dragActive}
          canDropHere={canDropHere}
          tileMenuOpen={tileMenuOpen}
          setTileMenuOpen={setTileMenuOpen}
          fileInputRef={fileInputRef}
          pickFilesForUpload={uploads.pickFilesForUpload}
          queue={uploads.queue}
          drawerOpen={uploads.drawerOpen}
          toggleDrawer={uploads.toggleDrawer}
          clearQueue={uploads.clearQueue}
          hasFloat={hasFloat}
          floatContainer={floatContainer}
          toasts={toasts}
          showToast={showToast}
          closeToast={closeToast}
          statusAnnouncement={statusAnnouncement}
          announceStatus={announceStatus}
          suggestBtnRef={suggestBtnRef}
          suggestFocusReturnRef={suggestFocusReturnRef}
          openFilesSuggestions={openFilesSuggestions}
          openTagsSuggestions={openTagsSuggestions}
          closeSuggestions={closeSuggestions}
          previewFor={previewFor}
          setPreviewFor={setPreviewFor}
          fundsOpen={fundsOpen}
          setFundsOpen={setFundsOpen}
          pwDialog={session.pwDialog}
          setPwDialog={session.setPwDialog}
          pw1={session.pw1}
          setPw1={session.setPw1}
          pw2={session.pw2}
          setPw2={session.setPw2}
          pwError={session.pwError}
          openPasswordDialog={session.openPasswordDialog}
          submitPassword={session.submitPassword}
          dupAsk={uploads.dupAsk}
          dupNames={uploads.dupNames}
          setDupNames={uploads.setDupNames}
          renameFor={mutations.renameFor}
          setRenameFor={mutations.setRenameFor}
          renameTo={mutations.renameTo}
          setRenameTo={mutations.setRenameTo}
          renameError={mutations.renameError}
          submitRename={mutations.submitRename}
          newFolderOpen={mutations.newFolderOpen}
          setNewFolderOpen={mutations.setNewFolderOpen}
          newFolderName={mutations.newFolderName}
          setNewFolderName={mutations.setNewFolderName}
          newFolderError={mutations.newFolderError}
          setNewFolderError={mutations.setNewFolderError}
          submitNewFolder={mutations.submitNewFolder}
          moveFor={mutations.moveFor}
          setMoveFor={mutations.setMoveFor}
          moveDest={mutations.moveDest}
          setMoveDest={mutations.setMoveDest}
          movePending={mutations.movePending}
          setMovePending={mutations.setMovePending}
          moveNewName={mutations.moveNewName}
          setMoveNewName={mutations.setMoveNewName}
          moveError={mutations.moveError}
          setMoveError={mutations.setMoveError}
          submitMove={mutations.submitMove}
          shareFor={mutations.shareFor}
          setShareFor={mutations.setShareFor}
          shareDays={mutations.shareDays}
          setShareDays={mutations.setShareDays}
          shareBusy={mutations.shareBusy}
          shareError={mutations.shareError}
          shareLink={mutations.shareLink}
          setShareLink={mutations.setShareLink}
          shareExpiresAt={mutations.shareExpiresAt}
          setShareExpiresAt={mutations.setShareExpiresAt}
          doShare={mutations.doShare}
          theme={theme}
          toggleTheme={toggleTheme}
          setTheme={setTheme}
          assistOpen={assistOpen}
          assistPeek={assistPeek}
          assistEverOpened={assistEverOpened}
          askBtnRef={askBtnRef}
          navToggleRef={navToggleRef}
          toggleAssistant={toggleAssistant}
          openAssistantFromSidebar={openAssistantFromSidebar}
          closeAssistant={closeAssistant}
          expandAssistPeek={expandAssistPeek}
          assistantStatus={assistantStatus}
          showForAssistant={showForAssistant}
          reloadDrive={session.reloadDrive}
          refreshStanding={session.refreshStanding}
          bumpBalanceTick={bumpBalanceTick}
          copyAccountId={copyAccountId}
          copyWalletAddress={copyWalletAddress}
          switchAccount={session.switchAccount}
          disconnect={session.disconnect}
          emptyDriveByKey={emptyDriveByKey}
          downloadKeyBackup={session.downloadKeyBackup}
          log={log}
        />
      )}
      <WalletPicker />
      <WalletConnectDialog />
      <WalletConnectDebug />
    </>
  )
}
