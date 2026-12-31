import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type { FileMeta } from '@0gdrive/core'
import { ActionMenuButton, type CommandItem } from './ActionMenu'
import {
  isDragExcludedTarget,
  useDropTargetActive,
  useIsFileDragging,
  useIsFolderDragging,
  type InternalDragController,
} from './dragDrop'
import { FileIcon } from './fileIcons'
import { FileSelectBox, SelectAllBox, type FolderRowItem } from './FileListView'
import { baseName, fmtDay, fmtSize, trashFromLabel, trashLeftShort } from './format'
import { useI18n } from './i18n'
import { FolderGlyph, Icon } from './icons'
import { canPreview, FileThumb, type BytesLoader } from './Preview'
import {
  hasSelectionModifier,
  isFolderActionExcludedTarget,
  isSelectionExcludedTarget,
  isTouchInteraction,
  modifiersFromEvent,
  type SelectFileHandler,
} from './selection'
import {
  computeGridWindow,
  GRID_DEFAULT_ROW_HEIGHT,
  GRID_OVERSCAN_ROWS,
  VIRTUAL_THRESHOLD,
} from './virtualWindow'

const FolderTile = memo(function FolderTile({
  folder,
  rowIndex,
  canDrag,
  menuOpen,
  folderCommands,
  onToggleMenu,
  onCloseMenu,
  onOpenFolder,
  dragDrop,
  lastPointerTypeRef,
  dragBlockedRef,
  onEndDrag,
}: {
  folder: FolderRowItem
  rowIndex: number
  canDrag: boolean
  menuOpen: boolean
  folderCommands?: (path: string) => CommandItem[]
  onToggleMenu: (menuId: string) => void
  onCloseMenu: () => void
  onOpenFolder?: (path: string) => void
  dragDrop?: InternalDragController | null
  lastPointerTypeRef: RefObject<string | null>
  dragBlockedRef: React.MutableRefObject<boolean>
  onEndDrag: () => void
}) {
  const name = baseName(folder.path)
  const menuId = `gfolder:${folder.path}`
  const folderDropKey = `folder-tile:${folder.path}`
  const folderDropActive = useDropTargetActive(dragDrop, folderDropKey)
  const folderDragging = useIsFolderDragging(dragDrop, folder.path)
  const folderDropHandlers = useMemo(
    () => (dragDrop ? dragDrop.getDropHandlers(folderDropKey, folder.path) : undefined),
    [dragDrop, folderDropKey, folder.path]
  )
  const getCmds = useCallback(
    () => (folderCommands ? folderCommands(folder.path) : []),
    [folderCommands, folder.path]
  )
  const hasMenu = Boolean(folderCommands)
  const tileCls = [
    'folder-tile',
    'v1',
    folderDragging ? 'is-dragging' : '',
    folderDropActive ? 'is-drop-target' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div
      role="group"
      className={tileCls}
      data-row-index={rowIndex}
      data-folder-path={folder.path}
      data-drop-path={folder.path}
      draggable={canDrag}
      onDragStart={
        canDrag && dragDrop
          ? (e) => {
              if (dragBlockedRef.current || isTouchInteraction(lastPointerTypeRef.current)) {
                e.preventDefault()
                return
              }
              dragDrop.startDrag(e, { kind: 'folder', path: folder.path, label: name }, name)
            }
          : undefined
      }
      onDragEnd={onEndDrag}
      onMouseDown={(e) => {
        dragBlockedRef.current = isDragExcludedTarget(e.target)
      }}
      onClick={(e) => {
        if (dragDrop?.wasDragJustCancelled()) return
        if (isFolderActionExcludedTarget(e.target) || e.detail === 0) return
        if (isTouchInteraction(lastPointerTypeRef.current)) {
          onOpenFolder?.(folder.path)
        }
      }}
      onDoubleClick={(e) => {
        if (isFolderActionExcludedTarget(e.target)) return
        onOpenFolder?.(folder.path)
      }}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onOpenFolder?.(folder.path)
        }
      }}
      {...folderDropHandlers}
    >
      <div className={`tile-row${hasMenu ? ' has-menu' : ''}`}>
        <button
          type="button"
          className="folder-open"
          data-folder-path={folder.path}
          onClick={(e) => {
            if (e.detail !== 0) return
            e.stopPropagation()
            onOpenFolder?.(folder.path)
          }}
          title={folder.path}
        >
          <FolderGlyph />
          <span className="folder-text">
            <span className="folder-name">{name}</span>
            <span className="folder-meta muted">{folder.summary}</span>
          </span>
        </button>
        {hasMenu && (
          <ActionMenuButton
            itemName={name}
            getCommands={getCmds}
            open={menuOpen}
            onToggle={() => onToggleMenu(menuId)}
            onClose={onCloseMenu}
          />
        )}
      </div>
    </div>
  )
})

const FileTile = memo(function FileTile({
  file,
  rowIndex,
  selected,
  canDrag,
  menuOpen,
  trash,
  searchMode,
  folderPath,
  orderedIds,
  loadBytes,
  onSelectFile,
  onOpenFile,
  onGoToFolder,
  fileCommands,
  onToggleMenu,
  onCloseMenu,
  lastPointerTypeRef,
  dragDrop,
  onStartDrag,
  onEndDrag,
  onPointerTrack,
  onFocusFile,
  onAnchorFile,
}: {
  file: FileMeta
  rowIndex: number
  selected: boolean
  canDrag: boolean
  menuOpen: boolean
  trash: boolean
  searchMode: boolean
  folderPath: string | undefined
  orderedIds: string[]
  loadBytes: BytesLoader
  onSelectFile: SelectFileHandler
  onOpenFile: (meta: FileMeta) => void
  onGoToFolder?: (path: string) => void
  fileCommands: (meta: FileMeta) => CommandItem[]
  onToggleMenu: (menuId: string) => void
  onCloseMenu: () => void
  lastPointerTypeRef: RefObject<string | null>
  dragDrop?: InternalDragController | null
  onStartDrag?: (e: ReactDragEvent, file: FileMeta) => void
  onEndDrag?: () => void
  onPointerTrack?: (target: EventTarget | null) => void
  onFocusFile?: (id: string) => void
  onAnchorFile?: (id: string) => void
}) {
  const { t, renderWithSlots } = useI18n()
  const dragging = useIsFileDragging(dragDrop, file.id)
  const previewable = !trash && canPreview(file)
  const sizeText = fmtSize(file.size)
  const trashLeft = trash ? trashLeftShort(file) : ''
  const fact = trash
    ? trashLeft
      ? t('files.metaSizeTrash', { size: sizeText, left: trashLeft })
      : sizeText
    : folderPath !== undefined
      ? t('files.metaSizeInFolder', { size: sizeText, folder: folderPath || t('common.myDrive') })
      : t('files.metaSizeDate', { size: sizeText, date: fmtDay(file.uploadedAt) })
  const from = trash ? trashFromLabel(file) : ''
  const tags = searchMode ? file.search?.g : undefined
  const excerpt = searchMode ? file.search?.t : undefined
  const titleText = [file.name, fact, from].filter(Boolean).join('\n')
  const menuId = `gfile:${file.id}`
  const getCommands = useCallback(() => fileCommands(file), [fileCommands, file])
  const fallback = useMemo(
    () => (
      <span className="tile-icon">
        <FileIcon meta={file} large />
      </span>
    ),
    [file]
  )

  return (
    <div
      role="group"
      className={`tile v1${searchMode ? ' result' : ''}${selected ? ' tile-selected' : ''}${dragging ? ' is-dragging' : ''}`}
      data-file-id={file.id}
      data-row-index={rowIndex}
      draggable={canDrag}
      onFocusCapture={onFocusFile ? () => onFocusFile(file.id) : undefined}
      onDragStart={canDrag && onStartDrag ? (e) => onStartDrag(e, file) : undefined}
      onDragEnd={onEndDrag}
      onMouseDown={(e) => {
        onPointerTrack?.(e.target)
        if (hasSelectionModifier(e) && !isSelectionExcludedTarget(e.target)) {
          e.preventDefault()
        }
      }}
      onClick={(e) => {
        if (dragDrop?.wasDragJustCancelled()) return
        if (isSelectionExcludedTarget(e.target) || e.detail === 0) return
        onAnchorFile?.(file.id)
        if (hasSelectionModifier(e)) {
          e.preventDefault()
          e.stopPropagation()
          onSelectFile(file.id, orderedIds, modifiersFromEvent(e))
          return
        }
        if (isTouchInteraction(lastPointerTypeRef.current)) {
          if (!trash) onOpenFile(file)
          return
        }
        onSelectFile(file.id, orderedIds, { ...modifiersFromEvent(e), replace: true })
      }}
      onDoubleClick={(e) => {
        if (trash || isSelectionExcludedTarget(e.target) || hasSelectionModifier(e)) return
        onOpenFile(file)
      }}
      onKeyDown={(e) => {
        if (!hasSelectionModifier(e) || (e.key !== ' ' && e.key !== 'Enter')) return
        if (isSelectionExcludedTarget(e.target)) return
        e.preventDefault()
        onAnchorFile?.(file.id)
        onSelectFile(file.id, orderedIds, modifiersFromEvent(e))
      }}
    >
      <FileSelectBox
        fileId={file.id}
        fileName={file.name}
        checked={selected}
        className="tile-check-target"
        inputClassName="tile-check"
        onSelect={(mods) => {
          onAnchorFile?.(file.id)
          onSelectFile(file.id, orderedIds, mods)
        }}
      />
      <button
        type="button"
        className="tile-media"
        onClick={(e) => {
          if (e.detail !== 0) return
          if (hasSelectionModifier(e)) {
            e.preventDefault()
            e.stopPropagation()
            onAnchorFile?.(file.id)
            onSelectFile(file.id, orderedIds, modifiersFromEvent(e))
            return
          }
          e.stopPropagation()
          if (!trash) onOpenFile(file)
        }}
        title={previewable ? t('files.previewItem', { name: file.name }) : file.name}
      >
        <FileThumb meta={file} load={loadBytes} className="tile-thumb" hiRes fallback={fallback} />
        {file.mime.startsWith('video/') && (
          <span className="tile-badge" aria-hidden="true">
            <Icon name="play" />
          </span>
        )}
      </button>
      <div className="tile-row has-menu">
        <div className="tile-info" title={titleText}>
          <button
            type="button"
            className="tile-name fname-btn"
            title={titleText}
            onClick={(e) => {
              if (e.detail !== 0) return
              if (hasSelectionModifier(e)) {
                e.preventDefault()
                e.stopPropagation()
                onAnchorFile?.(file.id)
                onSelectFile(file.id, orderedIds, modifiersFromEvent(e))
                return
              }
              e.stopPropagation()
              if (!trash) onOpenFile(file)
            }}
          >
            {file.name}
          </button>
          {searchMode && folderPath !== undefined && onGoToFolder ? (
            <span className="tile-meta muted">
              {renderWithSlots(
                tags && tags.length > 0 ? 'files.metaSizeInFolderTags' : 'files.metaSizeInFolder',
                {
                  folder: (
                    <button
                      type="button"
                      className="crumb result-folder"
                      onClick={(e) => {
                        e.stopPropagation()
                        onGoToFolder(folderPath)
                      }}
                    >
                      {folderPath || t('common.myDrive')}
                    </button>
                  ),
                },
                tags && tags.length > 0 ? { size: sizeText, tags: tags.join(', ') } : { size: sizeText }
              )}
            </span>
          ) : (
            <span className="tile-meta muted" title={titleText}>
              {fact}
            </span>
          )}
          {excerpt && <span className="result-excerpt muted">{excerpt}</span>}
        </div>
        <ActionMenuButton
          itemName={file.name}
          getCommands={getCommands}
          open={menuOpen}
          onToggle={() => onToggleMenu(menuId)}
          onClose={onCloseMenu}
        />
      </div>
    </div>
  )
})

export const FileGridView = memo(function FileGridView({
  files,
  folders = [],
  selectedIds,
  onSelectFile,
  onToggleAll,
  trash = false,
  searchMode = false,
  currentPath = '',
  where,
  loadBytes,
  onOpenFile,
  onOpenFolder,
  onGoToFolder,
  fileCommands,
  folderCommands,
  emptyFiles,
  onTileMenuChange,
  dragDrop,
}: {
  files: FileMeta[]
  folders?: FolderRowItem[]
  selectedIds: string[]
  onSelectFile: SelectFileHandler
  onToggleAll: () => void
  trash?: boolean
  searchMode?: boolean
  currentPath?: string
  where?: Record<string, string>
  loadBytes: BytesLoader
  onOpenFile: (meta: FileMeta) => void
  onOpenFolder?: (path: string) => void
  onGoToFolder?: (path: string) => void
  fileCommands: (meta: FileMeta) => CommandItem[]
  folderCommands?: (path: string) => CommandItem[]
  emptyFiles?: ReactNode
  onTileMenuChange?: (open: boolean) => void
  dragDrop?: InternalDragController | null
}) {
  const { t, tp } = useI18n()
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const lastPointerTypeRef = useRef<string | null>(null)
  const dragBlockedRef = useRef(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const [focusedFileId, setFocusedFileId] = useState<string | null>(null)
  const [anchorFileId, setAnchorFileId] = useState<string | null>(null)
  const canDrag = Boolean(dragDrop?.canDrag) && !trash && !isTouchInteraction(null)
  const selecting = selectedIds.length > 0
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const orderedIds = useMemo(() => files.map((f) => f.id), [files])
  const indexById = useMemo(() => {
    const map = new Map<string, number>()
    for (let i = 0; i < files.length; i++) map.set(files[i].id, i)
    return map
  }, [files])

  useEffect(() => {
    onTileMenuChange?.(openMenuId !== null)
    return () => onTileMenuChange?.(false)
  }, [openMenuId, onTileMenuChange])

  const toggleMenu = useCallback((id: string) => {
    setOpenMenuId((prev) => (prev === id ? null : id))
  }, [])
  const closeMenu = useCallback(() => setOpenMenuId(null), [])

  // Keep drag lookup inputs in a ref so onStartFileDrag stays stable across selection clicks.
  const dragMetaRef = useRef({ selectedSet, files, where, currentPath })
  dragMetaRef.current = { selectedSet, files, where, currentPath }

  const onStartFileDrag = useCallback(
    (e: ReactDragEvent, file: FileMeta) => {
      if (!dragDrop || !canDrag || dragBlockedRef.current || isTouchInteraction(lastPointerTypeRef.current)) {
        e.preventDefault()
        return
      }
      const { selectedSet: sel, files: list, where: loc, currentPath: cur } = dragMetaRef.current
      const dragged = sel.has(file.id) ? list.filter((f) => sel.has(f.id)) : [file]
      const items = dragged.map((f) => ({
        id: f.id,
        name: f.name,
        folder: loc && loc[f.id] !== undefined ? loc[f.id] : cur,
      }))
      const label = items.length === 1 ? items[0].name : tp('common.fileCount', items.length)
      const badge = items.length === 1 ? items[0].name : tp('files.dragItems', items.length)
      dragDrop.startDrag(e, { kind: 'files', items, label }, badge)
    },
    [dragDrop, canDrag, tp]
  )

  const onEndDrag = useCallback(() => {
    dragBlockedRef.current = false
    dragDrop?.endDrag()
  }, [dragDrop])

  const onPointerTrack = useCallback((target: EventTarget | null) => {
    dragBlockedRef.current = isDragExcludedTarget(target)
  }, [])

  const shouldVirtualize = files.length > VIRTUAL_THRESHOLD
  const [gridMetrics, setGridMetrics] = useState({
    width: 900,
    minTileWidth: 180,
    cols: undefined as number | undefined,
    gap: 12,
    rowHeight: GRID_DEFAULT_ROW_HEIGHT,
    scrollTop: 0,
    viewportHeight: 900,
  })

  useEffect(() => {
    if (!shouldVirtualize) return
    const grid = gridRef.current
    if (!grid) return
    const pane = grid.closest<HTMLElement>('.workspace-pane')
    const usesPaneScroll = Boolean(pane && getComputedStyle(pane).overflowY !== 'visible')
    const scrollTarget: HTMLElement | Window = usesPaneScroll && pane ? pane : window
    let frame = 0
    void folders.length
    void currentPath

    const measure = () => {
      frame = 0
      const cs = getComputedStyle(grid)
      const width = grid.clientWidth || 900
      const gap = Number.parseFloat(cs.rowGap) || Number.parseFloat(cs.gap) || 12
      const tileMinToken = Number.parseFloat(cs.getPropertyValue('--tile-min'))
      const minTileWidth = tileMinToken > 0 ? tileMinToken : 180
      const rawCols = cs.gridTemplateColumns.trim()
      const trackCount =
        rawCols && rawCols !== 'none'
          ? rawCols.split(/\s+/).filter(Boolean).length
          : 0
      const cols = trackCount > 0 ? trackCount : undefined
      const firstTile = grid.querySelector<HTMLElement>('.tile.v1')
      const measuredH = firstTile ? Math.round(firstTile.getBoundingClientRect().height) : 0
      const rowHeight = measuredH >= 80 ? measuredH : GRID_DEFAULT_ROW_HEIGHT

      let scrollTop = 0
      let viewportHeight = window.innerHeight
      if (usesPaneScroll && pane) {
        const paneRect = pane.getBoundingClientRect()
        const gridRect = grid.getBoundingClientRect()
        const gridOffsetInPane = gridRect.top - paneRect.top + pane.scrollTop
        scrollTop = Math.max(0, pane.scrollTop - gridOffsetInPane)
        viewportHeight = pane.clientHeight || window.innerHeight
      } else {
        scrollTop = Math.max(0, -grid.getBoundingClientRect().top)
        viewportHeight = window.innerHeight
      }

      setGridMetrics((prev) =>
        prev.width === width &&
        prev.minTileWidth === minTileWidth &&
        prev.cols === cols &&
        prev.gap === gap &&
        prev.rowHeight === rowHeight &&
        prev.scrollTop === scrollTop &&
        prev.viewportHeight === viewportHeight
          ? prev
          : { width, minTileWidth, cols, gap, rowHeight, scrollTop, viewportHeight }
      )
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }

    measure()
    scrollTarget.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    const ro = new ResizeObserver(schedule)
    ro.observe(grid)
    if (pane) ro.observe(pane)
    return () => {
      scrollTarget.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      ro.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [shouldVirtualize, folders.length, currentPath])

  const pinnedIndices = useMemo(() => {
    if (!shouldVirtualize) return undefined
    const out: number[] = []
    if (focusedFileId) {
      const idx = indexById.get(focusedFileId)
      if (idx !== undefined) out.push(idx)
    }
    if (anchorFileId) {
      const idx = indexById.get(anchorFileId)
      if (idx !== undefined) out.push(idx)
    }
    if (openMenuId?.startsWith('gfile:')) {
      const idx = indexById.get(openMenuId.slice(6))
      if (idx !== undefined) out.push(idx)
    }
    return out
  }, [shouldVirtualize, focusedFileId, anchorFileId, openMenuId, indexById])

  const win = useMemo(
    () =>
      computeGridWindow({
        count: files.length,
        containerWidth: gridMetrics.width,
        minTileWidth: gridMetrics.minTileWidth,
        cols: gridMetrics.cols,
        gap: gridMetrics.gap,
        rowHeight: gridMetrics.rowHeight,
        scrollTop: gridMetrics.scrollTop,
        viewportHeight: gridMetrics.viewportHeight,
        overscanRows: GRID_OVERSCAN_ROWS,
        pinnedIndices,
      }),
    [files.length, gridMetrics, pinnedIndices]
  )

  const renderTile = (file: FileMeta, idx: number) => {
    const menuId = `gfile:${file.id}`
    return (
      <FileTile
        key={file.id}
        file={file}
        rowIndex={idx}
        selected={selectedSet.has(file.id)}
        canDrag={canDrag}
        menuOpen={openMenuId === menuId}
        trash={trash}
        searchMode={searchMode}
        folderPath={where && where[file.id] !== undefined ? where[file.id] : undefined}
        orderedIds={orderedIds}
        loadBytes={loadBytes}
        onSelectFile={onSelectFile}
        onOpenFile={onOpenFile}
        onGoToFolder={onGoToFolder}
        fileCommands={fileCommands}
        onToggleMenu={toggleMenu}
        onCloseMenu={closeMenu}
        lastPointerTypeRef={lastPointerTypeRef}
        dragDrop={dragDrop}
        onStartDrag={onStartFileDrag}
        onEndDrag={onEndDrag}
        onPointerTrack={onPointerTrack}
        onFocusFile={shouldVirtualize ? setFocusedFileId : undefined}
        onAnchorFile={shouldVirtualize ? setAnchorFileId : undefined}
      />
    )
  }

  return (
    <section
      className={`files files-pane${selecting ? ' is-selecting' : ''}`}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType
        dragBlockedRef.current = isDragExcludedTarget(e.target)
      }}
      onPointerUp={() => {
        dragBlockedRef.current = false
      }}
    >
      {folders.length > 0 && (
        <div className="folders-section">
          <h2 className="list-section-label">{t('files.folders')}</h2>
          <div className="folder-grid">
            {folders.map((folder, idx) => {
              const menuId = `gfolder:${folder.path}`
              return (
                <FolderTile
                  key={folder.path}
                  folder={folder}
                  rowIndex={idx}
                  canDrag={canDrag}
                  menuOpen={openMenuId === menuId}
                  folderCommands={folderCommands}
                  onToggleMenu={toggleMenu}
                  onCloseMenu={closeMenu}
                  onOpenFolder={onOpenFolder}
                  dragDrop={dragDrop}
                  lastPointerTypeRef={lastPointerTypeRef}
                  dragBlockedRef={dragBlockedRef}
                  onEndDrag={onEndDrag}
                />
              )
            })}
          </div>
        </div>
      )}
      {files.length > 0 ? (
        <>
          <div className="file-grid-head">
            {folders.length > 0 && <h2 className="list-section-label">{t('files.files')}</h2>}
            <SelectAllBox
              total={files.length}
              selected={selectedIds.length}
              onChange={onToggleAll}
              text={t('files.selectAll')}
            />
          </div>
          {win.virtualized && win.pinnedBefore.length > 0 && (
            <div className="vgrid-pinned" data-vgrid-pinned="before">
              {win.pinnedBefore.map((idx) => renderTile(files[idx], idx))}
            </div>
          )}
          <div
            ref={gridRef}
            className="grid"
            style={
              win.virtualized
                ? { paddingTop: win.paddingTop, paddingBottom: win.paddingBottom }
                : undefined
            }
          >
            {files.slice(win.start, win.end).map((file, offset) =>
              renderTile(file, win.start + offset)
            )}
          </div>
          {win.virtualized && win.pinnedAfter.length > 0 && (
            <div className="vgrid-pinned" data-vgrid-pinned="after">
              {win.pinnedAfter.map((idx) => renderTile(files[idx], idx))}
            </div>
          )}
        </>
      ) : emptyFiles ? (
        <>
          {folders.length > 0 && (
            <div className="file-grid-head">
              <h2 className="list-section-label">{t('files.files')}</h2>
            </div>
          )}
          {emptyFiles}
        </>
      ) : null}
    </section>
  )
})
