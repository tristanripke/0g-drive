import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import {
  hexToBytes,
  TRASH_DAYS,
  type AccountCard,
  type DriveState,
  type FileMeta,
  type Standing,
} from '@0gdrive/core'
import type { CommandItem } from './ActionMenu'
import type { ActivityEntry } from './ActivityView'
import type { Category } from './ai/categories'
import type { DriveStatus } from './Assistant'
import { BreadcrumbBar, type Crumb } from './BreadcrumbBar'
import { animateDockFromSnapshot, captureDockSnapshot, type DockSnapshot } from './dockMotion'
import type { InternalDragController } from './dragDrop'
import type { DupChoice, DupItem, MoveTarget, RenameTarget } from './DriveModals'
import { DropOverlay } from './DropOverlay'
import { SectionErrorBoundary } from './ErrorBoundary'
import { FileGridView } from './FileGridView'
import { FileListView, type FolderRowItem } from './FileListView'
import { baseName, fmtTime, subFolders } from './format'
import { Header, type HeaderPill } from './Header'
import { useI18n } from './i18n'
import { Icon } from './icons'
import type { NewMenuProps } from './NewMenu'
import type { BytesLoader } from './Preview'
import { saveBytes, type Saved } from './saveFile'
import type { ModelStatus } from './SearchBox'
import { SelectionBar } from './SelectionBar'
import type { SelectFileHandler } from './selection'
import type { SettingsSectionId } from './SettingsView'
import { Sidebar, type NavView } from './Sidebar'
import type { useSmartDrive } from './SmartSearch'
import { StandingNotice, type StandingBannerData } from './StandingNotice'
import { SuggestionsPanel, type SuggestionsMode } from './SuggestionsPanel'
import type { TagBatchChanges } from './TagPickerDialog'
import type { Theme } from './theme'
import { ToastStack, type ActiveToast } from './Toast'
import {
  TypeFilter,
  TypeFilterEmptyState,
  type TypeCounts,
  type FileTypeId,
} from './TypeFilter'
import { UploadDrawer, type QueueItem } from './UploadDrawer'
import type { DriveGrouping, useSuggestions } from './useCategories'
import type { balanceWords, StorageSignIn } from './v2drive'
import type { WalletState } from './wallet'

const SettingsView = lazy(() => import('./SettingsView').then((m) => ({ default: m.SettingsView })))
const ActivityView = lazy(() => import('./ActivityView').then((m) => ({ default: m.ActivityView })))
const CategoriesView = lazy(() => import('./Categories').then((m) => ({ default: m.CategoriesView })))
const PreviewModal = lazy(() => import('./PreviewModal'))
const CategorizeDialog = lazy(() => import('./TagPickerDialog').then((m) => ({ default: m.CategorizeDialog })))
const ShareDialog = lazy(() => import('./ShareDialog').then((m) => ({ default: m.ShareDialog })))
const AssistantPanel = lazy(() => import('./Assistant').then((m) => ({ default: m.AssistantPanel })))
const AddFundsModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.AddFundsModal })))
const DuplicateNamesModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.DuplicateNamesModal })))
const MoveModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.MoveModal })))
const NewFolderModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.NewFolderModal })))
const PasswordModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.PasswordModal })))
const RenameModal = lazy(() => import('./DriveModals').then((m) => ({ default: m.RenameModal })))

export interface DriveWorkspaceProps {
  drive: DriveState
  wallet: WalletState | null
  masterKeyHex: string | null
  card: AccountCard | null
  standing: Standing | null | undefined
  storageSignIn: StorageSignIn | null
  setStorageSignIn: (s: StorageSignIn | null) => void
  accountBalance: ReturnType<typeof balanceWords> | undefined
  hasPassword: boolean | null
  hasBackup: boolean | null
  readOnly: boolean
  restoreBusy: string | null
  restoreError: string | null
  busy: string | null
  busyText: string | null
  dialogBusy: boolean
  checkedAt: number | null
  networkName: string
  chainId: number
  faucetUrl?: string
  minPassword: number

  view: NavView
  setView: (v: NavView) => void
  currentPath: string
  setCurrentPath: (p: string) => void
  settingsTarget: SettingsSectionId | null
  layout: 'list' | 'grid'
  chooseLayout: (l: 'list' | 'grid') => void
  narrow: boolean
  driveEntering: boolean

  navOpen: boolean
  toggleNav: () => void
  closeNav: () => void
  expandedFolders: string[]
  toggleFolder: (p: string) => void
  setFolderExpanded: (p: string, open: boolean) => void
  sidebarCreate: NewMenuProps | null
  navigateFromSidebar: (v: NavView) => void
  selectFolderFromSidebar: (path: string) => void

  headerPills: HeaderPill[]
  headerSearch: {
    value: string
    onChange: (v: string) => void
    onClear: () => void
    searching: boolean
    model: ModelStatus
    onRetry: () => void
  }
  searchOpen: boolean
  openSearchBar: () => void
  closeSearchBar: () => void
  searchMode: boolean
  searchWhere: Record<string, string> | undefined
  smart: ReturnType<typeof useSmartDrive>

  standingBanner: StandingBannerData | null
  noticeVisible: boolean
  activeStandingKey: string | null
  setDismissedNoticeKey: (key: string | null) => void
  uploadBlocked: boolean

  shownFolders: FolderRowItem[]
  baseShownFiles: FileMeta[]
  shownFiles: FileMeta[]
  selectedIds: string[]
  selectFile: SelectFileHandler
  toggleAll: () => void
  clearSelection: () => void

  typeFilter: ReadonlySet<FileTypeId>
  setTypeFilter: (next: ReadonlySet<FileTypeId>) => void
  typeFilterActive: boolean
  typeCounts: TypeCounts | null
  typeFilterTriggerRef: RefObject<HTMLButtonElement>
  clearTypeFilter: () => void

  cats: DriveGrouping | null
  catsRef: React.MutableRefObject<DriveGrouping | null>
  suggestions: ReturnType<typeof useSuggestions>
  categorizeFor: string[] | null
  setCategorizeFor: (ids: string[] | null) => void
  ownNameProblem: (name: string, except?: string) => string | null
  createCategory: (name: string, fileIds: string[], grow?: boolean) => void
  newCategory: () => Promise<void>
  renameCategory: (c: Category) => Promise<void>
  deleteCategory: (c: Category) => Promise<void>
  applyTagChanges: (fileIds: string[], batch: TagBatchChanges) => void
  takeOutOfCategory: (meta: FileMeta, c: Category) => void

  activities: ActivityEntry[]
  unseenFailures: number
  failuresOnly: boolean
  setFailuresOnly: (v: boolean) => void

  fileCommands: (meta: FileMeta) => CommandItem[]
  folderCommands: (path: string) => CommandItem[]
  loadBytes: BytesLoader
  saved: (result: Saved, data: Uint8Array, meta: FileMeta) => void
  download: (meta: FileMeta) => Promise<void>
  openFilePreview: (m: FileMeta) => void
  openDriveFolder: (p: string) => void
  goToFolderFromSearch: (p: string) => void
  goToFolderFromTags: (p: string) => void
  openShare: (meta: FileMeta, folder?: string) => void
  openMove: (target: MoveTarget) => void
  openNewFolder: () => void
  trashSelected: () => Promise<void>
  restoreSelected: () => void
  emptyTrash: () => Promise<void>

  internalDrag: InternalDragController
  dragActive: boolean
  canDropHere: boolean
  tileMenuOpen: boolean
  setTileMenuOpen: (open: boolean) => void
  fileInputRef: RefObject<HTMLInputElement>
  pickFilesForUpload: (files: FileList | File[]) => Promise<void>

  queue: QueueItem[]
  drawerOpen: boolean
  toggleDrawer: () => void
  clearQueue: () => void
  hasFloat: boolean
  floatContainer: (el: HTMLElement | null) => void
  toasts: ActiveToast[]
  showToast: (msg: { kind?: 'confirm' | 'copy'; text: string }) => void
  closeToast: (id?: number) => void
  statusAnnouncement: string
  announceStatus: (msg: string) => void
  suggestBtnRef: RefObject<HTMLButtonElement>
  suggestFocusReturnRef: React.MutableRefObject<boolean>
  openFilesSuggestions: () => void
  openTagsSuggestions: () => void
  closeSuggestions: () => void

  previewFor: FileMeta | null
  setPreviewFor: (m: FileMeta | null) => void
  fundsOpen: boolean
  setFundsOpen: (v: boolean) => void
  pwDialog: boolean
  setPwDialog: (v: boolean) => void
  pw1: string
  setPw1: (v: string) => void
  pw2: string
  setPw2: (v: string) => void
  pwError: string | null
  openPasswordDialog: () => void
  submitPassword: () => Promise<void>
  dupAsk: { items: DupItem[]; taken: Set<string>; resolve: (c: DupChoice) => void } | null
  dupNames: string[]
  setDupNames: React.Dispatch<React.SetStateAction<string[]>>
  renameFor: RenameTarget | null
  setRenameFor: (t: RenameTarget | null) => void
  renameTo: string
  setRenameTo: (v: string) => void
  renameError: string | null
  submitRename: () => Promise<void>
  newFolderOpen: boolean
  setNewFolderOpen: (v: boolean) => void
  newFolderName: string
  setNewFolderName: (v: string) => void
  newFolderError: string | null
  setNewFolderError: (v: string | null) => void
  submitNewFolder: () => void
  moveFor: MoveTarget | null
  setMoveFor: (t: MoveTarget | null) => void
  moveDest: string | null
  setMoveDest: (p: string | null) => void
  movePending: string[]
  setMovePending: React.Dispatch<React.SetStateAction<string[]>>
  moveNewName: string | null
  setMoveNewName: (v: string | null) => void
  moveError: string | null
  setMoveError: (v: string | null) => void
  submitMove: () => Promise<void>
  shareFor: FileMeta | null
  setShareFor: (m: FileMeta | null) => void
  shareDays: number
  setShareDays: (d: number) => void
  shareBusy: string | null
  shareError: string | null
  shareLink: string | null
  setShareLink: (l: string | null) => void
  shareExpiresAt: number | null
  setShareExpiresAt: (ts: number | null) => void
  doShare: () => Promise<void>

  theme: Theme
  toggleTheme: () => void
  setTheme: (th: Theme) => void
  assistOpen: boolean
  assistPeek: boolean
  assistEverOpened: boolean
  askBtnRef: RefObject<HTMLButtonElement>
  navToggleRef: RefObject<HTMLButtonElement>
  toggleAssistant: () => void
  openAssistantFromSidebar: () => void
  closeAssistant: () => void
  expandAssistPeek: () => void
  assistantStatus: () => DriveStatus
  showForAssistant: (target: string) => Promise<{ shown: boolean; reason?: string }>

  reloadDrive: () => Promise<boolean>
  refreshStanding: (key: Uint8Array) => void
  bumpBalanceTick: () => void
  copyAccountId: (id: string) => void
  copyWalletAddress: (addr: string) => void
  switchAccount: () => Promise<void>
  disconnect: () => Promise<void>
  emptyDriveByKey: (key: Uint8Array) => Promise<void>
  downloadKeyBackup: () => void
  log: (msg: string) => void
}

export function DriveWorkspace(p: DriveWorkspaceProps) {
  const { t, tp } = useI18n()
  const {
    drive,
    view,
    setView,
    currentPath,
    setCurrentPath,
    searchMode,
    smart,
    cats,
    catsRef,
    suggestions,
    readOnly,
    busy,
    busyText,
    narrow,
    layout,
    chooseLayout,
    standingBanner,
    noticeVisible,
    uploadBlocked,
    baseShownFiles,
    shownFiles,
    shownFolders,
    selectedIds,
    typeFilter,
    setTypeFilter,
    typeFilterActive,
    typeCounts,
    typeFilterTriggerRef,
    clearTypeFilter,
    checkedAt,
    activities,
    failuresOnly,
    setFailuresOnly,
    fileInputRef,
    openNewFolder,
    emptyTrash,
    newCategory,
    reloadDrive,
    showToast,
    ownNameProblem,
    createCategory,
    renameCategory,
    deleteCategory,
  } = p

  const goToRootDrive = useCallback(() => {
    setView('drive')
    setCurrentPath('')
  }, [setView, setCurrentPath])

  const crumbs = useMemo<Crumb[]>(() => {
    if (searchMode) return [{ label: t('search.resultsTitle') }]
    if (view === 'drive') {
      const segs = currentPath === '' ? [] : currentPath.split('/')
      return [
        { label: t('common.myDrive'), dropPath: '', onClick: goToRootDrive },
        ...segs.map((seg, i) => {
          const segPath = segs.slice(0, i + 1).join('/')
          return {
            label: seg,
            dropPath: segPath,
            onClick: () => {
              setView('drive')
              setCurrentPath(segPath)
            },
          }
        }),
      ]
    }
    if (view === 'trash') {
      return [{ label: t('common.myDrive'), onClick: goToRootDrive }, { label: t('nav.trash') }]
    }
    if (view === 'tags') return [{ label: t('nav.tags') }]
    if (view === 'activity') return [{ label: t('nav.activity') }]
    return [{ label: t('nav.settings') }]
  }, [searchMode, view, currentPath, goToRootDrive, setView, setCurrentPath, t])

  const typeFilterNode = useMemo(
    () =>
      typeCounts ? (
        <TypeFilter
          selected={typeFilter}
          counts={typeCounts}
          onChange={setTypeFilter}
          triggerRef={typeFilterTriggerRef}
        />
      ) : null,
    [typeCounts, typeFilter, setTypeFilter, typeFilterTriggerRef]
  )

  const emptyFolderFilterNode = useMemo(
    () =>
      typeFilterActive ? (
        <TypeFilterEmptyState context="folder" selected={typeFilter} onClear={clearTypeFilter} />
      ) : undefined,
    [typeFilterActive, typeFilter, clearTypeFilter]
  )

  // Stable handlers for memo(CategoriesView) and SuggestionsPanel
  const onCategoryNameProblem = useCallback((name: string) => ownNameProblem(name), [ownNameProblem])
  const onKeepSuggestedTag = useCallback(
    (name: string, ids: string[], key: string) => {
      createCategory(name, ids, true)
      suggestions.kept(key)
    },
    [createCategory, suggestions.kept]
  )
  const onRenameCategory = useCallback((c: Category) => void renameCategory(c), [renameCategory])
  const onDeleteCategory = useCallback((c: Category) => void deleteCategory(c), [deleteCategory])

  const filesSuggestOpen =
    view === 'drive' && !searchMode && smart.enabled && !readOnly && smart.suggestions !== null
  const tagsSuggestOpen =
    view === 'tags' &&
    !searchMode &&
    !readOnly &&
    Boolean(cats?.topics) &&
    (suggestions.list !== null || suggestions.error !== null)
  const suggestOpen = filesSuggestOpen || tagsSuggestOpen

  const suggestMode = useMemo<SuggestionsMode | null>(() => {
    if (filesSuggestOpen && smart.suggestions) {
      return {
        kind: 'files',
        moves: smart.suggestions,
        busy: busy !== null,
        onApplyMoves: (chosen) => {
          p.suggestFocusReturnRef.current = true
          void smart.applySuggestions(chosen)
        },
      }
    }
    if (tagsSuggestOpen && cats) {
      return {
        kind: 'tags',
        list: suggestions.list,
        error: suggestions.error,
        files: cats.files,
        nameProblem: onCategoryNameProblem,
        onKeepTag: onKeepSuggestedTag,
        onDismissTag: suggestions.drop,
      }
    }
    return null
  }, [
    filesSuggestOpen,
    smart.suggestions,
    smart.applySuggestions,
    busy,
    tagsSuggestOpen,
    cats,
    suggestions.list,
    suggestions.error,
    suggestions.drop,
    onCategoryNameProblem,
    onKeepSuggestedTag,
    p.suggestFocusReturnRef,
  ])

  // Return focus to the trigger button when Suggestions closes via user action
  const prevSuggestOpenRef = useRef(suggestOpen)
  useEffect(() => {
    const wasOpen = prevSuggestOpenRef.current
    prevSuggestOpenRef.current = suggestOpen
    if (wasOpen && !suggestOpen && p.suggestFocusReturnRef.current) {
      p.suggestFocusReturnRef.current = false
      requestAnimationFrame(() => {
        p.suggestBtnRef.current?.focus({ preventScroll: true })
      })
    }
  }, [suggestOpen, p.suggestBtnRef, p.suggestFocusReturnRef])

  // Smoothly slide selection bar and toast stack when the upload drawer opens, collapses, or closes
  const appRef = useRef<HTMLDivElement>(null)
  const dockSnapRef = useRef<DockSnapshot | null>(null)
  const sidePanelKey = p.assistOpen && !p.assistPeek ? 'ask' : suggestOpen ? 'suggest' : 'none'
  const dockSignature = `${p.queue.length === 0 ? 'none' : p.drawerOpen ? 'open' : 'collapsed'}|${selectedIds.length > 0 ? 1 : 0}|${p.toasts.length > 0 ? 1 : 0}`

  useLayoutEffect(() => {
    const root = appRef.current
    if (!dockSignature) return
    animateDockFromSnapshot(root, dockSnapRef.current, sidePanelKey)
    dockSnapRef.current = captureDockSnapshot(root, sidePanelKey)
  }, [dockSignature, sidePanelKey])

  useEffect(() => {
    const onResize = () => {
      dockSnapRef.current = captureDockSnapshot(appRef.current, sidePanelKey)
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [sidePanelKey])

  let barPlace: string | undefined
  let barPlaceId: string | undefined
  let barPlaceClassName: string | undefined
  let barActions: ReactNode = null
  let clusterActions: ReactNode = null
  let barTypeFilter: ReactNode = null
  let barLayout: 'list' | 'grid' | undefined

  if (searchMode) {
    if (baseShownFiles.length > 0) {
      barPlace = tp('search.matchCount', shownFiles.length, { query: smart.resultsQuery })
      barTypeFilter = typeFilterNode
      barLayout = layout
    }
  } else if (view === 'drive') {
    if (standingBanner && !noticeVisible && standingBanner.closedPlace) {
      barPlace = standingBanner.closedPlace
      barPlaceId = uploadBlocked ? 'upload-off' : undefined
    }
    if (!readOnly && narrow) {
      const uploadDescribedBy = uploadBlocked ? (noticeVisible ? 'state-notice' : barPlaceId) : undefined
      clusterActions = (
        <div
          className="drive-actions"
          role="group"
          aria-label={t('files.uploadActions')}
          data-focus-fallback=".sidebar .new-btn, .header .nav-toggle"
        >
          <button
            key="new-folder"
            className="btn small"
            type="button"
            disabled={busyText !== null}
            onClick={openNewFolder}
            aria-label={t('files.newFolder')}
            title={t('files.newFolder')}
            data-guide="new-folder"
          >
            <Icon name="folderPlus" />
            <span className="label">{t('files.newFolder')}</span>
          </button>
          <button
            key="upload"
            className={`btn${uploadBlocked ? '' : ' primary'} small upload-target${uploadBlocked ? ' is-disabled' : ''}`}
            type="button"
            aria-label={t('files.upload')}
            aria-disabled={uploadBlocked ? 'true' : undefined}
            aria-describedby={uploadDescribedBy}
            onClick={() => {
              if (!uploadBlocked) fileInputRef.current?.click()
            }}
          >
            <Icon name="upload" />
            <span className="label">{t('files.upload')}</span>
          </button>
        </div>
      )
    }
    if (baseShownFiles.length > 0 && smart.enabled && !readOnly) {
      const suggestLabel = smart.suggesting ? t('files.thinking') : t('files.suggestOrganization')
      const suggestDisabled = smart.suggesting || busy !== null
      barActions = (
        <button
          ref={p.suggestBtnRef}
          type="button"
          className="btn small suggest-btn"
          data-suggest="files"
          aria-label={suggestLabel}
          title={suggestLabel}
          aria-expanded={filesSuggestOpen}
          aria-controls={filesSuggestOpen ? 'suggest-panel' : undefined}
          aria-busy={smart.suggesting || undefined}
          aria-disabled={suggestDisabled || undefined}
          onClick={() => {
            if (suggestDisabled) return
            if (filesSuggestOpen) p.closeSuggestions()
            else p.openFilesSuggestions()
          }}
        >
          <Icon name="sparkles" />
          <span className="label">{suggestLabel}</span>
        </button>
      )
    }
    barTypeFilter = typeFilterNode
    barLayout = layout
  } else if (view === 'trash') {
    if (baseShownFiles.length > 0) {
      barPlace = readOnly ? t('files.trashNoteReadOnly') : tp('files.trashNoteAutoDelete', TRASH_DAYS)
      barPlaceClassName = 'trash-note'
      clusterActions = (
        <div className="drive-actions trash-actions" role="group" aria-label={t('files.trashActions')}>
          <button
            className="btn small danger"
            type="button"
            disabled={busyText !== null}
            onClick={() => void emptyTrash()}
          >
            {t('files.emptyTrash')}
          </button>
        </div>
      )
      barTypeFilter = typeFilterNode
      barLayout = layout
    }
  } else if (view === 'tags') {
    if (!readOnly) {
      barActions = (
        <>
          {cats?.topics && (
            <button
              ref={p.suggestBtnRef}
              className="btn small suggest-btn"
              type="button"
              data-suggest="tags"
              aria-expanded={tagsSuggestOpen}
              aria-controls={tagsSuggestOpen ? 'suggest-panel' : undefined}
              aria-busy={suggestions.busy || undefined}
              aria-disabled={suggestions.busy || undefined}
              onClick={() => {
                if (suggestions.busy) return
                if (tagsSuggestOpen) p.closeSuggestions()
                else p.openTagsSuggestions()
              }}
            >
              <Icon name="sparkles" />
              <span>{suggestions.busy ? t('common.looking') : t('tags.suggestTags')}</span>
              {!suggestions.busy && suggestions.fresh > 0 && (
                <span className="nav-count nav-fresh">{tp('nav.newCount', suggestions.fresh)}</span>
              )}
            </button>
          )}
          <button className="btn small new-tag-btn" type="button" onClick={() => void newCategory()}>
            <Icon name="plus" />
            <span>{t('tags.newTag')}</span>
          </button>
        </>
      )
    }
  } else if (view === 'activity') {
    if (checkedAt !== null) barPlace = t('activity.checkedAt', { time: fmtTime(checkedAt) })
    const hasFailedEntries = activities.some((a) => a.failed)
    barActions = (
      <>
        {hasFailedEntries && (
          <label className="item-check with-text">
            <input
              type="checkbox"
              checked={failuresOnly}
              onChange={(e) => setFailuresOnly(e.target.checked)}
            />
            {t('activity.failuresOnly')}
          </label>
        )}
        <button
          className="btn small"
          type="button"
          aria-disabled={busy !== null || undefined}
          data-guide="sync"
          onClick={() => {
            if (busy !== null) return
            void reloadDrive().then((ok) => ok && showToast({ kind: 'confirm', text: t('activity.upToDate') }))
          }}
        >
          <Icon name="sync" />
          {t('activity.checkNow')}
        </button>
      </>
    )
  }

  if (clusterActions && !narrow) barActions = clusterActions

  const hasDrawer = p.queue.length > 0
  const hasBar = selectedIds.length > 0
  const rootClasses = [
    'app',
    'workspace-panes',
    hasBar && 'has-selection-bar',
    hasDrawer && 'has-upload-drawer',
    p.hasFloat && 'floating-chrome',
    p.toasts.length > 0 && 'has-toast',
    p.dragActive && 'has-drop-overlay',
    p.tileMenuOpen && 'has-tile-menu',
    clusterActions !== null && 'has-drive-actions',
    p.assistOpen && !p.assistPeek && 'assistant-open',
    suggestOpen && 'has-suggestions',
    p.driveEntering && 'drive-entering',
  ]
    .filter(Boolean)
    .join(' ')

  const viewFallback = (
    <div className="preview-loading" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{t('common.opening')}</span>
    </div>
  )

  return (
    <div className={rootClasses} ref={appRef}>
      <div
        className={`progress-line${busy !== null ? ' on' : ''}`}
        role="progressbar"
        aria-hidden={busy === null}
        aria-label={busy ?? undefined}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only file-picker"
        tabIndex={-1}
        aria-hidden="true"
        disabled={readOnly || p.standing?.verdict === 'stop'}
        onChange={(e) => {
          if (e.target.files?.length) void p.pickFilesForUpload(e.target.files)
          e.target.value = ''
        }}
      />
      <Header
        driveOpen
        navOpen={p.navOpen}
        onToggleNav={p.toggleNav}
        pills={p.headerPills}
        search={p.headerSearch}
        searchOpen={p.searchOpen}
        searchActive={p.searchOpen || smart.query.trim().length > 0 || searchMode}
        onOpenSearch={p.openSearchBar}
        onCloseSearch={p.closeSearchBar}
        onOpenAssistant={p.toggleAssistant}
        assistOpen={p.assistOpen && !p.assistPeek}
        askBtnRef={p.askBtnRef}
        navToggleRef={p.navToggleRef}
        theme={p.theme}
        onToggleTheme={p.toggleTheme}
      />
      {noticeVisible && standingBanner && (
        <StandingNotice
          notice={standingBanner}
          onClose={() => p.setDismissedNoticeKey(p.activeStandingKey)}
        />
      )}

      <div className="main">
        <div className="layout">
          <Sidebar
            drive={drive}
            view={view}
            searching={searchMode}
            currentPath={currentPath}
            open={p.navOpen}
            sidePanelOpen={(p.assistOpen && !p.assistPeek) || suggestOpen}
            expandedFolders={p.expandedFolders}
            trashCount={drive.trash?.files.length ?? 0}
            unseenFailures={p.unseenFailures}
            freshSuggestions={cats?.topics ? suggestions.fresh : 0}
            readOnly={readOnly}
            busy={busy !== null}
            create={p.sidebarCreate}
            onClose={p.closeNav}
            onNavigate={p.navigateFromSidebar}
            onSelectFolder={p.selectFolderFromSidebar}
            onToggleFolder={p.toggleFolder}
            onSetFolderExpanded={p.setFolderExpanded}
            onOpenAssistant={p.openAssistantFromSidebar}
            dragDrop={p.internalDrag}
          />

          <main className="content">
            <BreadcrumbBar
              crumbs={crumbs}
              place={barPlace}
              placeId={barPlaceId}
              placeClassName={barPlaceClassName}
              actions={barActions}
              typeFilter={barTypeFilter}
              layout={barLayout}
              onChooseLayout={chooseLayout}
              dragDrop={p.internalDrag}
            />

            <div className="workspace-pane">
              <SectionErrorBoundary resetKey={`${view}|${currentPath}|${searchMode ? '1' : '0'}`}>
                {searchMode ? (
                  baseShownFiles.length === 0 ? (
                    <section className="files files-pane">
                      <h2 className="sr-only">{t('search.resultsFor', { query: smart.resultsQuery })}</h2>
                      <div className="empty-state">
                        <Icon name="search" className="empty-glyph" strokeWidth="1.5" />
                        <p>{smart.searching ? t('search.searching') : t('search.noMatches', { query: smart.resultsQuery })}</p>
                        {!smart.searching && (
                          <button
                            className="btn small"
                            type="button"
                            onClick={() => {
                              smart.clearSearch()
                              p.closeSearchBar()
                            }}
                          >
                            {t('search.clear')}
                          </button>
                        )}
                      </div>
                    </section>
                  ) : shownFiles.length === 0 ? (
                    <section className="files files-pane">
                      <h2 className="sr-only">{t('search.resultsFor', { query: smart.resultsQuery })}</h2>
                      <TypeFilterEmptyState
                        context="search"
                        selected={typeFilter}
                        query={smart.resultsQuery}
                        onClear={clearTypeFilter}
                      />
                    </section>
                  ) : layout === 'grid' ? (
                    <FileGridView
                      files={shownFiles}
                      selectedIds={selectedIds}
                      onSelectFile={p.selectFile}
                      onToggleAll={p.toggleAll}
                      searchMode
                      currentPath={currentPath}
                      where={p.searchWhere}
                      loadBytes={p.loadBytes}
                      onOpenFile={p.openFilePreview}
                      onGoToFolder={p.goToFolderFromSearch}
                      fileCommands={p.fileCommands}
                      onTileMenuChange={p.setTileMenuOpen}
                      dragDrop={p.internalDrag}
                    />
                  ) : (
                    <FileListView
                      files={shownFiles}
                      selectedIds={selectedIds}
                      onSelectFile={p.selectFile}
                      onToggleAll={p.toggleAll}
                      searchMode
                      resetSortKey={smart.resultsQuery}
                      currentPath={currentPath}
                      where={p.searchWhere}
                      loadBytes={p.loadBytes}
                      onOpenFile={p.openFilePreview}
                      onGoToFolder={p.goToFolderFromSearch}
                      fileCommands={p.fileCommands}
                      dragDrop={p.internalDrag}
                    />
                  )
                ) : view === 'settings' ? (
                  <Suspense fallback={viewFallback}>
                    <SettingsView
                      targetSection={p.settingsTarget}
                      wallet={p.wallet}
                      readOnly={readOnly}
                      standing={p.standing}
                      storageSignIn={p.storageSignIn}
                      accountBalance={p.accountBalance}
                      card={p.card}
                      hasPassword={p.hasPassword}
                      hasBackup={p.hasBackup}
                      restoreBusy={p.restoreBusy}
                      restoreError={p.restoreError}
                      busy={busy !== null}
                      smart={smart}
                      theme={p.theme}
                      networkName={p.networkName}
                      chainId={p.chainId}
                      faucetUrl={p.faucetUrl}
                      onCopyAccountId={p.copyAccountId}
                      onOpenAddFunds={() => p.setFundsOpen(true)}
                      onCopyWalletAddress={p.copyWalletAddress}
                      onSwitchWallet={() => void p.switchAccount()}
                      onDisconnect={() => void p.disconnect()}
                      onCloseReadOnly={() => window.location.reload()}
                      onDeleteEverything={() => p.masterKeyHex && void p.emptyDriveByKey(hexToBytes(p.masterKeyHex))}
                      onOpenPassword={p.openPasswordDialog}
                      onExportKeyFile={p.downloadKeyBackup}
                      onSetTheme={p.setTheme}
                    />
                  </Suspense>
                ) : view === 'activity' ? (
                  <Suspense fallback={viewFallback}>
                    <ActivityView
                      entries={activities}
                      failuresOnly={failuresOnly}
                      onOpenFolder={p.goToFolderFromTags}
                      onAddFunds={() => p.setFundsOpen(true)}
                    />
                  </Suspense>
                ) : view === 'tags' && cats ? (
                  <Suspense fallback={viewFallback}>
                    <CategoriesView
                      data={cats}
                      hint={
                        !smart.enabled
                          ? t('tags.hintDisabled')
                          : !cats.topics
                            ? t('tags.hintLoading')
                            : smart.index.remaining > 0
                              ? tp('tags.hintIndexing', smart.index.remaining)
                              : null
                      }
                      canEdit={!readOnly}
                      selectedIds={selectedIds}
                      onSelectFile={p.selectFile}
                      onToggleAll={p.toggleAll}
                      onRename={onRenameCategory}
                      onDelete={onDeleteCategory}
                      onTakeOut={p.takeOutOfCategory}
                      loadBytes={p.loadBytes}
                      onOpen={p.openFilePreview}
                      onGoToFolder={p.goToFolderFromTags}
                      fileCommands={p.fileCommands}
                    />
                  </Suspense>
                ) : view === 'trash' ? (
                  baseShownFiles.length === 0 ? (
                    <section className="files files-pane">
                      <h2 className="sr-only">{t('nav.trash')}</h2>
                      <div className="empty-state">
                        <Icon name="trash" className="empty-glyph" strokeWidth="1.5" />
                        <p>{tp('files.trashEmpty', TRASH_DAYS)}</p>
                      </div>
                    </section>
                  ) : shownFiles.length === 0 ? (
                    <section className="files files-pane">
                      <h2 className="sr-only">{t('nav.trash')}</h2>
                      <TypeFilterEmptyState context="trash" selected={typeFilter} onClear={clearTypeFilter} />
                    </section>
                  ) : layout === 'grid' ? (
                    <FileGridView
                      files={shownFiles}
                      selectedIds={selectedIds}
                      onSelectFile={p.selectFile}
                      onToggleAll={p.toggleAll}
                      trash
                      loadBytes={p.loadBytes}
                      onOpenFile={p.openFilePreview}
                      fileCommands={p.fileCommands}
                      onTileMenuChange={p.setTileMenuOpen}
                    />
                  ) : (
                    <FileListView
                      files={shownFiles}
                      selectedIds={selectedIds}
                      onSelectFile={p.selectFile}
                      onToggleAll={p.toggleAll}
                      trash
                      loadBytes={p.loadBytes}
                      onOpenFile={p.openFilePreview}
                      fileCommands={p.fileCommands}
                    />
                  )
                ) : shownFiles.length === 0 && shownFolders.length === 0 ? (
                      <section className="files files-pane">
                        <h2 className="sr-only">{currentPath === '' ? t('common.myDrive') : baseName(currentPath)}</h2>
                        {typeFilterActive ? (
                          <TypeFilterEmptyState context="folder" selected={typeFilter} onClear={clearTypeFilter} />
                        ) : (
                          <div className="empty-state">
                            <Icon name="folder" className="empty-glyph" strokeWidth="1.5" />
                            {readOnly ? (
                              <p>{t('files.emptyReadOnly')}</p>
                            ) : (
                              <p>
                                <span className="pointer-only">{t('files.emptyDrop')}</span>
                                <span className="touch-only">{t('files.emptyTap')}</span>
                                <span className="touch-wide-only">{t('files.emptyTapNew')}</span>
                              </p>
                            )}
                          </div>
                        )}
                      </section>
                    ) : layout === 'grid' ? (
                      <FileGridView
                        files={shownFiles}
                        folders={shownFolders}
                        selectedIds={selectedIds}
                        onSelectFile={p.selectFile}
                        onToggleAll={p.toggleAll}
                        currentPath={currentPath}
                        loadBytes={p.loadBytes}
                        onOpenFile={p.openFilePreview}
                        onOpenFolder={p.openDriveFolder}
                        fileCommands={p.fileCommands}
                        folderCommands={p.folderCommands}
                        onTileMenuChange={p.setTileMenuOpen}
                        dragDrop={p.internalDrag}
                        emptyFiles={emptyFolderFilterNode}
                      />
                    ) : (
                      <FileListView
                        files={shownFiles}
                        folders={shownFolders}
                        selectedIds={selectedIds}
                        onSelectFile={p.selectFile}
                        onToggleAll={p.toggleAll}
                        currentPath={currentPath}
                        loadBytes={p.loadBytes}
                        onOpenFile={p.openFilePreview}
                        onOpenFolder={p.openDriveFolder}
                        fileCommands={p.fileCommands}
                        folderCommands={p.folderCommands}
                        dragDrop={p.internalDrag}
                        emptyFiles={emptyFolderFilterNode}
                      />
                    )}
              </SectionErrorBoundary>
            </div>

            <DropOverlay
              active={p.dragActive}
              canDrop={p.canDropHere}
              targetLabel={currentPath === '' ? t('common.myDrive') : baseName(currentPath)}
              blockedText={
                readOnly
                  ? t('files.dropConnectWallet')
                  : p.standing?.verdict === 'stop'
                    ? (standingBanner?.closedPlace || t('standing.uploadsPaused'))
                    : t('files.dropOpenDrive')
              }
            />
            {narrow && clusterActions}
          </main>
          {suggestMode && (
            <SuggestionsPanel
              mode={suggestMode}
              narrow={narrow}
              onClose={p.closeSuggestions}
            />
          )}
        </div>
      </div>

      <p className="sr-only live-region" role="status" aria-live="polite" aria-atomic="true">
        {p.statusAnnouncement}
      </p>

      <div className="bottom-dock">
        <div className="dock-parts" ref={p.floatContainer}>
          <ToastStack toasts={p.toasts} onClose={p.closeToast} />

          <SelectionBar
            count={selectedIds.length}
            trash={view === 'trash' && !searchMode}
            readOnly={readOnly}
            busy={busyText !== null}
            tagOpen={p.categorizeFor !== null}
            onMove={() => {
              const items = selectedIds.map((id) => ({
                id,
                folder:
                  searchMode && p.searchWhere
                    ? (p.searchWhere[id] ?? '')
                    : view === 'tags'
                      ? (catsRef.current?.files.get(id)?.folder ?? '')
                      : currentPath,
              }))
              p.openMove({
                kind: 'files',
                items,
                label:
                  selectedIds.length === 1
                    ? shownFiles.find((f) => f.id === selectedIds[0])?.name ?? tp('common.fileCount', 1)
                    : tp('common.fileCount', selectedIds.length),
              })
            }}
            onTag={() => p.setCategorizeFor(selectedIds)}
            onTrash={() => void p.trashSelected()}
            onRestore={p.restoreSelected}
            onDeleteForever={() => void p.trashSelected()}
            onClear={p.clearSelection}
          />

          <UploadDrawer
            queue={p.queue}
            open={p.drawerOpen}
            coveringSheet={narrow && ((p.assistOpen && !p.assistPeek) || suggestOpen)}
            onToggleOpen={p.toggleDrawer}
            onClear={p.clearQueue}
            onAddFunds={() => p.setFundsOpen(true)}
            onAnnounce={p.announceStatus}
          />
        </div>
      </div>

      <SectionErrorBoundary
        onClose={() => {
          p.setCategorizeFor(null)
          p.setFundsOpen(false)
          p.setPreviewFor(null)
          p.setPwDialog(false)
          p.setRenameFor(null)
          p.setNewFolderOpen(false)
          p.setMoveFor(null)
          p.setShareFor(null)
        }}
      >
        <Suspense fallback={null}>
          {p.categorizeFor && (
            <CategorizeDialog
              fileIds={p.categorizeFor}
              own={drive.categories?.own ?? []}
              grouping={cats?.grouping ?? null}
              onApply={(batch) => {
                const targetIds = p.categorizeFor
                if (!targetIds) return
                const firstId = targetIds[0]
                p.applyTagChanges(targetIds, batch)
                p.setCategorizeFor(null)
                p.clearSelection()
                if (firstId) {
                  requestAnimationFrame(() => {
                    const cb = document.querySelector<HTMLInputElement>(
                      `input[type="checkbox"][data-file-id="${CSS.escape(firstId)}"]`
                    )
                    cb?.focus({ preventScroll: true })
                  })
                }
              }}
              onClose={() => p.setCategorizeFor(null)}
            />
          )}

          {p.fundsOpen && p.standing && p.masterKeyHex && (
            <AddFundsModal
              standing={p.standing}
              storageSignIn={p.storageSignIn}
              onSignedIn={p.setStorageSignIn}
              onPaid={() => {
                if (p.masterKeyHex) p.refreshStanding(hexToBytes(p.masterKeyHex))
                p.bumpBalanceTick()
              }}
              onCopyAccountId={p.copyAccountId}
              onClose={() => p.setFundsOpen(false)}
              log={p.log}
            />
          )}

          {p.previewFor && (
            <PreviewModal
              key={p.previewFor.id}
              meta={p.previewFor}
              load={p.loadBytes}
              onDownload={(data) => {
                const meta = p.previewFor
                if (!meta) return
                void saveBytes(data, meta.name, meta.mime).then((result) => p.saved(result, data, meta))
              }}
              onDirectDownload={(meta) => void p.download(meta)}
              onShare={
                view === 'trash' && !searchMode
                  ? undefined
                  : (meta) => {
                      p.setPreviewFor(null)
                      p.openShare(meta, p.searchWhere?.[meta.id])
                    }
              }
              onClose={() => p.setPreviewFor(null)}
            />
          )}

          {p.pwDialog && (
            <PasswordModal
              hasPassword={p.hasPassword}
              card={p.card}
              minPassword={p.minPassword}
              pw1={p.pw1}
              setPw1={p.setPw1}
              pw2={p.pw2}
              setPw2={p.setPw2}
              pwError={p.pwError}
              busy={p.restoreBusy}
              onSubmit={() => void p.submitPassword()}
              onClose={() => p.setPwDialog(false)}
            />
          )}

          {p.dupAsk && (
            <DuplicateNamesModal
              items={p.dupAsk.items}
              taken={p.dupAsk.taken}
              dupNames={p.dupNames}
              setDupNames={p.setDupNames}
              resolve={p.dupAsk.resolve}
            />
          )}

          {p.renameFor && (
            <RenameModal
              target={p.renameFor}
              renameTo={p.renameTo}
              setRenameTo={p.setRenameTo}
              renameError={p.renameError}
              drive={drive}
              busy={p.dialogBusy}
              onSubmit={() => void p.submitRename()}
              onClose={() => p.setRenameFor(null)}
            />
          )}

          {p.newFolderOpen && (
            <NewFolderModal
              name={p.newFolderName}
              setName={(v) => {
                p.setNewFolderName(v)
                p.setNewFolderError(null)
              }}
              error={p.newFolderError}
              existing={drive ? subFolders(drive, currentPath).map(baseName) : []}
              busy={p.dialogBusy}
              onSubmit={p.submitNewFolder}
              onClose={() => p.setNewFolderOpen(false)}
            />
          )}

          {p.moveFor && (
            <MoveModal
              target={p.moveFor}
              drive={drive}
              moveDest={p.moveDest}
              setMoveDest={p.setMoveDest}
              movePending={p.movePending}
              setMovePending={p.setMovePending}
              moveNewName={p.moveNewName}
              setMoveNewName={p.setMoveNewName}
              moveError={p.moveError}
              onClearError={() => p.setMoveError(null)}
              busy={p.dialogBusy}
              onSubmit={() => void p.submitMove()}
              onClose={() => p.setMoveFor(null)}
            />
          )}

          {p.shareFor && (
            <ShareDialog
              file={p.shareFor}
              days={p.shareDays}
              onChangeDays={(d) => {
                if (d === p.shareDays) return
                p.setShareDays(d)
                p.setShareLink(null)
                p.setShareExpiresAt(null)
              }}
              busy={p.shareBusy}
              error={p.shareError}
              link={p.shareLink}
              expiresAt={p.shareExpiresAt}
              onCreate={() => void p.doShare()}
              onCopyAndClose={() => {
                if (p.shareLink) {
                  void navigator.clipboard.writeText(p.shareLink).catch(() => undefined)
                  showToast({ kind: 'copy', text: t('share.linkCopied') })
                }
                p.setShareFor(null)
              }}
              onClose={() => p.setShareFor(null)}
            />
          )}
        </Suspense>
      </SectionErrorBoundary>

      {p.assistEverOpened && (
        <SectionErrorBoundary onClose={p.closeAssistant}>
          <Suspense fallback={null}>
            <AssistantPanel
              open={p.assistOpen}
              peek={p.assistPeek}
              navOpen={p.navOpen}
              theme={p.theme}
              onClose={p.closeAssistant}
              onExpandPeek={p.expandAssistPeek}
              getStatus={p.assistantStatus}
              show={p.showForAssistant}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}
    </div>
  )
}
