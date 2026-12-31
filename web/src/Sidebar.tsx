import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { DriveState } from '@0gdrive/core'
import { useDropTargetActive, type InternalDragController } from './dragDrop'
import { buildTree, type TreeNode } from './format'
import { useI18n } from './i18n'
import { FolderGlyph, Icon } from './icons'
import { NewMenu, type NewMenuProps } from './NewMenu'
import { useModalLayer } from './useModalLayer'
import { useNarrowViewport } from './useNarrowViewport'

export type NavView = 'drive' | 'tags' | 'trash' | 'activity' | 'settings'

const TREE_INDENT_LEVELS = 4

const RootDriveNavButton = memo(function RootDriveNavButton({
  atRoot,
  disabled,
  dragDrop,
  onClick,
  onDoubleClick,
}: {
  atRoot: boolean
  disabled: boolean
  dragDrop?: InternalDragController | null
  onClick: (e: MouseEvent) => void
  onDoubleClick: () => void
}) {
  const { t } = useI18n()
  const rootDropKey = 'sidebar-folder:'
  const rootDropActive = useDropTargetActive(dragDrop, disabled ? null : rootDropKey)
  const rootDropHandlers = useMemo(
    () => (!disabled && dragDrop ? dragDrop.getDropHandlers(rootDropKey, '') : undefined),
    [disabled, dragDrop]
  )
  return (
    <button
      className={`nav-item${atRoot ? ' active' : ''}${rootDropActive ? ' is-drop-target' : ''}`}
      type="button"
      data-drop-path=""
      aria-current={atRoot ? 'page' : undefined}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      {...rootDropHandlers}
    >
      <FolderGlyph />
      <span>{t('common.myDrive')}</span>
    </button>
  )
})

const TreeRow = memo(function TreeRow({
  node,
  depth,
  currentPath,
  expanded,
  onToggle,
  onSetExpanded,
  onSelect,
  disabled,
  dragDrop,
}: {
  node: TreeNode
  depth: number
  currentPath: string
  expanded: ReadonlySet<string>
  onToggle: (p: string) => void
  onSetExpanded: (p: string, open: boolean) => void
  onSelect: (p: string) => void
  disabled: boolean
  dragDrop?: InternalDragController | null
}) {
  const { t } = useI18n()
  const isOpen = expanded.has(node.path)
  const isHere = node.path === currentPath
  const extra = Math.min(depth - TREE_INDENT_LEVELS, 3)
  // a double click is judged by the state before its first click, which may already have expanded the row
  const openBeforeClick = useRef(isOpen)
  const select = useCallback(
    (e: MouseEvent, path: string) => {
      if (e.detail === 1) openBeforeClick.current = isOpen
      onSelect(path)
    },
    [isOpen, onSelect]
  )
  const flipOnDoubleClick = useCallback(() => {
    if (node.children.length > 0) onSetExpanded(node.path, !openBeforeClick.current)
  }, [node.children.length, node.path, onSetExpanded])

  const rowDropKey = `sidebar-folder:${node.path}`
  const rowDropActive = useDropTargetActive(dragDrop, !disabled ? rowDropKey : null)
  const rowDropHandlers = useMemo(
    () => (!disabled && dragDrop ? dragDrop.getDropHandlers(rowDropKey, node.path) : undefined),
    [rowDropKey, disabled, dragDrop, node.path]
  )

  return (
    <div>
      <div
        className={`tree-row${isHere ? ' selected' : ''}${rowDropActive ? ' is-drop-target' : ''} tree-depth-${Math.min(depth, TREE_INDENT_LEVELS)}`}
        data-drop-path={node.path}
        {...rowDropHandlers}
      >
        {extra > 0 && (
          <span className="tree-deep" aria-hidden="true">
            {Array.from({ length: extra }, (_, i) => i + 1).map((level) => (
              <i key={`indent-${level}`} />
            ))}
          </span>
        )}
        {node.children.length > 0 ? (
          <button
            className="tree-caret"
            type="button"
            onClick={() => onToggle(node.path)}
            aria-label={isOpen ? t('nav.collapseFolder', { name: node.name }) : t('nav.expandFolder', { name: node.name })}
            aria-expanded={isOpen}
          >
            <Icon name="chevron" className={`ico tree-chevron${isOpen ? ' open' : ''}`} />
          </button>
        ) : (
          <span className="tree-caret spacer" aria-hidden="true" />
        )}
        <button
          className="tree-label"
          type="button"
          aria-current={isHere ? 'page' : undefined}
          onClick={(e) => select(e, node.path)}
          onDoubleClick={flipOnDoubleClick}
          title={node.path}
        >
          <FolderGlyph />
          <span className="tree-name">{node.name}</span>
        </button>
      </div>
      {isOpen &&
        node.children.map((ch) => (
          <TreeRow
            key={ch.path}
            node={ch}
            depth={depth + 1}
            currentPath={currentPath}
            expanded={expanded}
            onToggle={onToggle}
            onSetExpanded={onSetExpanded}
            onSelect={onSelect}
            disabled={disabled}
            dragDrop={dragDrop}
          />
        ))}
    </div>
  )
})

export const Sidebar = memo(function Sidebar({
  drive,
  view,
  searching,
  currentPath,
  open,
  sidePanelOpen = false,
  expandedFolders,
  trashCount,
  unseenFailures,
  freshSuggestions,
  readOnly,
  busy,
  create,
  onClose,
  onNavigate,
  onSelectFolder,
  onToggleFolder,
  onSetFolderExpanded,
  onOpenAssistant,
  dragDrop,
}: {
  drive: DriveState
  view: NavView
  searching: boolean
  currentPath: string
  open: boolean
  sidePanelOpen?: boolean
  expandedFolders: string[]
  trashCount: number
  unseenFailures: number
  freshSuggestions: number
  readOnly: boolean
  busy: boolean
  /** the New menu; null when nothing can be added (read-only drive) */
  create: NewMenuProps | null
  onClose: () => void
  onNavigate: (v: NavView) => void
  onSelectFolder: (path: string) => void
  onToggleFolder: (path: string) => void
  onSetFolderExpanded: (path: string, open: boolean) => void
  onOpenAssistant: () => void
  dragDrop?: InternalDragController | null
}) {
  const { t, tp, formatNumber } = useI18n()
  const tree = useMemo(() => buildTree(drive.paths), [drive.paths])
  const expandedSet = useMemo(() => new Set(expandedFolders), [expandedFolders])
  const activeNav = searching ? null : view
  const treeId = useId()
  const [treeOpen, setTreeOpen] = useState(true)
  const treeOpenBeforeClick = useRef(treeOpen)
  const atRoot = activeNav === 'drive' && currentPath === ''

  // Over the page (a phone, or beside the assistant in a narrow window) the places are a drawer:
  // modal while open, inert while closed. Beside the page they are a plain column.
  const asideRef = useRef<HTMLElement>(null)
  const narrow = useNarrowViewport()
  const [overPage, setOverPage] = useState(narrow)
  useLayoutEffect(() => {
    const aside = asideRef.current
    if (!aside) return
    const fixed = narrow || getComputedStyle(aside).position === 'fixed'
    setOverPage(fixed)
    aside.inert = !open && fixed
    aside.dataset.overAssist = sidePanelOpen && fixed ? '1' : ''
  }, [sidePanelOpen, narrow, open])
  useEffect(() => {
    let frame = 0
    const onResize = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const aside = asideRef.current
        if (!aside) return
        const fixed = getComputedStyle(aside).position === 'fixed'
        aside.inert = !open && fixed
        setOverPage(fixed)
      })
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => {
      window.removeEventListener('resize', onResize)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [open])
  useLayoutEffect(() => {
    const aside = asideRef.current
    if (!aside) return
    aside.inert = !open && overPage
  }, [open, overPage])

  const modal = open && overPage
  useLayoutEffect(() => {
    const aside = asideRef.current
    if (!aside) return
    if (modal) {
      aside.setAttribute('role', 'dialog')
      aside.setAttribute('aria-modal', 'true')
    } else {
      aside.removeAttribute('role')
      aside.removeAttribute('aria-modal')
    }
  }, [modal])
  // a close by the close button, the dim layer or Escape gives the focus back to the menu button;
  // a close by a choice of place leaves the focus to the new place
  const dismissed = useRef(false)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const dismiss = () => {
    dismissed.current = true
    onClose()
  }
  useModalLayer(asideRef, {
    active: modal,
    initialFocus: () =>
      Array.from(asideRef.current?.querySelectorAll<HTMLElement>('[aria-current="page"]') ?? []).find(
        (el) => el.getClientRects().length > 0
      ) ?? null,
    restoreFocus: () => dismissed.current,
  })
  useEffect(() => {
    if (!modal) return
    dismissed.current = false
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Escape closes the drawer before the assistant panel, which skips a handled key
      e.preventDefault()
      dismissed.current = true
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [modal])

  // The drawer slides only when the user opens or closes it. A change of window width that turns
  // the column into a drawer, or back, moves nothing.
  // set in the render that opens or closes, so the class and the new place land in one commit
  const [moving, setMoving] = useState(false)
  const [shownOpen, setShownOpen] = useState(open)
  if (shownOpen !== open) {
    setShownOpen(open)
    setMoving(overPage)
  }
  useEffect(() => {
    if (!moving) return
    // no motion to wait for (reduced motion, or a drawer that is not drawn)
    const frame = requestAnimationFrame(() => {
      if (!asideRef.current?.getAnimations().length) setMoving(false)
    })
    return () => cancelAnimationFrame(frame)
  }, [moving])
  useEffect(() => {
    const aside = asideRef.current
    if (!aside) return
    const stop = (e: Event) => {
      if (e.target === aside) setMoving(false)
    }
    const ends = ['transitionend', 'transitioncancel', 'animationend', 'animationcancel']
    for (const name of ends) aside.addEventListener(name, stop)
    return () => {
      for (const name of ends) aside.removeEventListener(name, stop)
    }
  }, [])
  const motion = moving ? ' nav-moving' : ''

  const sidebarInner = (
    <>
      <div className="nav-head">
        <button
          className="btn small ghost icon-only"
          type="button"
          onClick={dismiss}
          aria-label={t('nav.close')}
          title={t('nav.close')}
        >
          <Icon name="close" />
        </button>
      </div>
      {create && <NewMenu {...create} />}
      <div className="nav">
        <div className="nav-scroll">
          <div className={`drive-nav-row${tree.length > 0 ? ' with-caret' : ''}`}>
            <RootDriveNavButton
              atRoot={atRoot}
              disabled={busy || readOnly}
              dragDrop={dragDrop}
              onClick={(e) => {
                if (e.detail === 1) treeOpenBeforeClick.current = treeOpen
                onSelectFolder('')
              }}
              onDoubleClick={() => {
                if (tree.length > 0) setTreeOpen(!treeOpenBeforeClick.current)
              }}
            />
            {tree.length > 0 && (
              <button
                className="drive-caret"
                type="button"
                onClick={() => setTreeOpen((o) => !o)}
                aria-label={treeOpen ? t('nav.collapseMyDrive') : t('nav.expandMyDrive')}
                aria-expanded={treeOpen}
                aria-controls={treeId}
              >
                <Icon name="chevron" className={`ico tree-chevron${treeOpen ? ' open' : ''}`} />
              </button>
            )}
          </div>
          {tree.length > 0 && (
            <div className="folder-tree" id={treeId} hidden={!treeOpen}>
              {tree.map((node) => (
                <TreeRow
                  key={node.path}
                  node={node}
                  depth={0}
                  currentPath={activeNav === 'drive' ? currentPath : ''}
                  expanded={expandedSet}
                  onToggle={onToggleFolder}
                  onSetExpanded={onSetFolderExpanded}
                  onSelect={onSelectFolder}
                  disabled={busy || readOnly}
                  dragDrop={dragDrop}
                />
              ))}
            </div>
          )}
          <button
            className={`nav-item${activeNav === 'tags' ? ' active' : ''}`}
            type="button"
            aria-current={activeNav === 'tags' ? 'page' : undefined}
            onClick={() => onNavigate('tags')}
          >
            <Icon name="tag" className="tree-folder-ico" />
            <span>{t('nav.tags')}</span>
            {freshSuggestions > 0 && !readOnly && (
              <span className="nav-count nav-fresh" title={t('nav.newSuggestedTags')}>
                {tp('nav.newCount', freshSuggestions)}
              </span>
            )}
          </button>
          <button
            className={`nav-item${activeNav === 'trash' ? ' active' : ''}`}
            type="button"
            aria-current={activeNav === 'trash' ? 'page' : undefined}
            onClick={() => onNavigate('trash')}
            data-guide="trash"
          >
            <Icon name="trash" className="tree-folder-ico" />
            <span>{t('nav.trash')}</span>
            {trashCount > 0 && (
              <span className="nav-count">
                <span aria-hidden="true">{formatNumber(trashCount)}</span>
                <span className="sr-only">{tp('common.itemCount', trashCount)}</span>
              </span>
            )}
          </button>
          <button
            className={`nav-item${activeNav === 'activity' ? ' active' : ''}`}
            type="button"
            aria-current={activeNav === 'activity' ? 'page' : undefined}
            onClick={() => onNavigate('activity')}
            data-guide="activity"
          >
            <Icon name="activity" className="tree-folder-ico" />
            <span>{t('nav.activity')}</span>
            {unseenFailures > 0 && activeNav !== 'activity' && (
              <span className="item-mark">
                <Icon name="alert" />
                {tp('nav.failedCount', unseenFailures)}
              </span>
            )}
          </button>
        </div>
        <div className="nav-end">
          <button
            className={`nav-item${activeNav === 'settings' ? ' active' : ''}`}
            type="button"
            aria-current={activeNav === 'settings' ? 'page' : undefined}
            onClick={() => onNavigate('settings')}
            data-guide="settings"
          >
            <Icon name="gear" className="tree-folder-ico" />
            <span>{t('nav.settings')}</span>
          </button>
          <button
            className="nav-item narrow-only"
            type="button"
            onClick={() => {
              onClose()
              onOpenAssistant()
            }}
          >
            <Icon name="ask" className="tree-folder-ico" />
            <span>{t('header.askAssistant')}</span>
          </button>
        </div>
      </div>
    </>
  )

  return (
    <>
      {open && (
        <div
          className={`nav-backdrop${motion}`}
          aria-hidden="true"
          onPointerDown={(e) => {
            e.preventDefault()
            e.stopPropagation()
            dismiss()
          }}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            dismiss()
          }}
        />
      )}
      <nav
        ref={asideRef}
        className={`sidebar${open ? ' open' : ''}${motion}`}
        id="places"
        aria-label={t('nav.places')}
      >
        {sidebarInner}
      </nav>
    </>
  )
})
