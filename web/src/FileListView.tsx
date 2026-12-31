import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type { FileMeta } from '@0gdrive/core'
import { RowCommands, type CommandItem } from './ActionMenu'
import {
  isDragExcludedTarget,
  useDropTargetActive,
  useIsFileDragging,
  useIsFolderDragging,
  type InternalDragController,
} from './dragDrop'
import { FileIcon } from './fileIcons'
import {
  baseName,
  fmtDay,
  fmtSize,
  fmtTime,
  trashFromLabel,
  trashGoesColumn,
  trashLeftShort,
} from './format'
import { getLanguage, useI18n } from './i18n'
import { FolderGlyph, Icon } from './icons'
import { canPreview, FileThumb, type BytesLoader } from './Preview'
import {
  hasSelectionModifier,
  isFolderActionExcludedTarget,
  isSelectionExcludedTarget,
  isTouchInteraction,
  modifiersFromEvent,
  type SelectFileHandler,
  type SelectionModifiers,
} from './selection'
import {
  computeListWindow,
  LIST_OVERSCAN,
  LIST_ROW_HEIGHT,
  VIRTUAL_THRESHOLD,
} from './virtualWindow'

type SortKey = 'name' | 'size' | 'date'
type SortState = { key: SortKey; dir: 'asc' | 'desc' }
type FolderSortKey = 'name' | 'date'
type FolderSortState = { key: FolderSortKey; dir: 'asc' | 'desc' }

export function SelectAllBox({
  total,
  selected,
  onChange,
  text,
}: {
  total: number
  selected: number
  onChange: () => void
  text?: string
}) {
  const { t } = useI18n()
  return (
    <label className={`item-check${text ? ' with-text' : ''}`}>
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = selected > 0 && selected < total
        }}
        checked={total > 0 && selected === total}
        onChange={onChange}
        // the focus keeper returns the focus here when a selection made by Select all ends
        data-select-all=""
        aria-label={text ? undefined : t('files.selectAll')}
      />
      {text}
    </label>
  )
}

/** Row/tile selection checkbox that preserves Shift/Ctrl/Meta modifiers across click, label click, and Space/Enter. */
export function FileSelectBox({
  fileId,
  fileName,
  checked,
  className,
  inputClassName,
  onSelect,
}: {
  fileId: string
  fileName: string
  checked: boolean
  className?: string
  inputClassName?: string
  onSelect: (modifiers: SelectionModifiers) => void
}) {
  const { t } = useI18n()
  const pendingModsRef = useRef<SelectionModifiers | null>(null)

  return (
    <label
      className={className ? `item-check ${className}` : 'item-check'}
      onMouseDown={(e) => {
        pendingModsRef.current = modifiersFromEvent(e)
        if (e.shiftKey) e.preventDefault()
      }}
    >
      <input
        type="checkbox"
        className={inputClassName}
        data-file-id={fileId}
        checked={checked}
        onClick={(e) => {
          e.stopPropagation()
          if (!pendingModsRef.current) {
            pendingModsRef.current = modifiersFromEvent(e)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            pendingModsRef.current = null
            onSelect(modifiersFromEvent(e))
          } else if (e.key === ' ') {
            pendingModsRef.current = modifiersFromEvent(e)
          }
        }}
        onBlur={() => {
          pendingModsRef.current = null
        }}
        onChange={() => {
          const mods = pendingModsRef.current ?? { shiftKey: false, ctrlOrMetaKey: false }
          pendingModsRef.current = null
          onSelect(mods)
        }}
        aria-label={t('files.selectItem', { name: fileName })}
      />
    </label>
  )
}

export interface FolderRowItem {
  path: string
  summary: string
  updatedAt?: number
}

const FolderRow = memo(function FolderRow({
  folder,
  canDrag,
  menuOpen,
  folderCommands,
  setOpenMenuId,
  onOpenFolder,
  dragDrop,
  lastPointerTypeRef,
  dragBlockedRef,
  onEndDrag,
}: {
  folder: FolderRowItem
  canDrag: boolean
  menuOpen: boolean
  folderCommands?: (path: string) => CommandItem[]
  setOpenMenuId: (id: string | null) => void
  onOpenFolder?: (path: string) => void
  dragDrop?: InternalDragController | null
  lastPointerTypeRef: RefObject<string | null>
  dragBlockedRef: React.MutableRefObject<boolean>
  onEndDrag: () => void
}) {
  const { t } = useI18n()
  const name = baseName(folder.path)
  const folderMenuId = `folder:${folder.path}`
  const folderDay = folder.updatedAt !== undefined ? fmtDay(folder.updatedAt) : ''
  const folderDropKey = `folder-row:${folder.path}`
  const folderDropActive = useDropTargetActive(dragDrop, folderDropKey)
  const folderDragging = useIsFolderDragging(dragDrop, folder.path)
  const folderDropHandlers = useMemo(
    () => (dragDrop ? dragDrop.getDropHandlers(folderDropKey, folder.path) : undefined),
    [dragDrop, folderDropKey, folder.path]
  )
  const cmds = useMemo(
    () => (folderCommands ? folderCommands(folder.path) : []),
    [folderCommands, folder.path]
  )
  const folderCls = [
    'folder-row',
    menuOpen ? 'menu-open' : '',
    folderDragging ? 'is-dragging' : '',
    folderDropActive ? 'is-drop-target' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <tr
      className={folderCls}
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
      {...folderDropHandlers}
    >
      <td className="td-check" />
      <td className="fname">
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
            <span className="folder-meta muted folder-meta-desk">{folder.summary}</span>
            <span className="folder-meta muted folder-meta-phone">
              {folder.updatedAt !== undefined
                ? t('files.folderMetaDate', { summary: folder.summary, date: folderDay })
                : folder.summary}
            </span>
          </span>
        </button>
      </td>
      <td className="col-wide col-size" />
      <td className="col-wide col-date">
        {folder.updatedAt !== undefined && (
          <>
            <span className="item-day">{folderDay}</span>
            <span className="item-time">, {fmtTime(folder.updatedAt)}</span>
          </>
        )}
      </td>
      <td className="folder-acts row-actions">
        {cmds.length > 0 && (
          <RowCommands
            itemName={name}
            commands={cmds}
            menuId={folderMenuId}
            openMenuId={menuOpen ? folderMenuId : null}
            setOpenMenuId={setOpenMenuId}
          />
        )}
      </td>
    </tr>
  )
})

const FileRow = memo(function FileRow({
  file,
  rowIndex,
  virtualized,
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
  setOpenMenuId,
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
  virtualized: boolean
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
  setOpenMenuId: (id: string | null) => void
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
  const from = trash
    ? trashFromLabel(file)
    : folderPath !== undefined
      ? t('format.inFolder', { folder: folderPath || t('common.myDrive') })
      : ''
  const sizeText = fmtSize(file.size)
  const dayText = trash ? '' : fmtDay(file.uploadedAt)
  const trashLeft = trash ? trashLeftShort(file) : ''
  const sub = trash
    ? trashLeft
      ? t('files.metaSizeTrash', { size: sizeText, left: trashLeft })
      : sizeText
    : t('files.metaSizeDate', { size: sizeText, date: dayText })
  const previewable = !trash && canPreview(file)
  const tags = searchMode ? file.search?.g : undefined
  const excerpt = searchMode ? file.search?.t : undefined
  const menuId = `file:${file.id}`
  const commands = useMemo(() => fileCommands(file), [fileCommands, file])
  const fallback = useMemo(() => <FileIcon meta={file} />, [file])
  const rowCls = [
    searchMode ? 'result' : '',
    selected ? 'row-selected' : '',
    menuOpen ? 'menu-open' : '',
    dragging ? 'is-dragging' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <tr
      className={rowCls || undefined}
      data-file-id={file.id}
      data-row-index={rowIndex}
      aria-rowindex={virtualized ? rowIndex + 2 : undefined}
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
    >
      <td className="td-check">
        <FileSelectBox
          fileId={file.id}
          fileName={file.name}
          checked={selected}
          onSelect={(mods) => {
            onAnchorFile?.(file.id)
            onSelectFile(file.id, orderedIds, mods)
          }}
        />
      </td>
      <td className="fname">
        <div className="item-name">
          <FileThumb meta={file} load={loadBytes} fallback={fallback} />
          <span className="fname-text">
            <span className="item-name-line">
              <button
                type="button"
                className="fname-btn"
                title={file.name}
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
                aria-label={previewable ? t('files.previewItem', { name: file.name }) : file.name}
              >
                {file.name}
              </button>
              {searchMode && folderPath !== undefined && onGoToFolder ? (
                <span className="muted fname-from">
                  {renderWithSlots(
                    tags && tags.length > 0 ? 'files.metaInFolderTags' : 'format.inFolder',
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
                    tags && tags.length > 0 ? { tags: tags.join(', ') } : undefined
                  )}
                </span>
              ) : from ? (
                <span className="muted fname-from" title={from}>
                  {from}
                </span>
              ) : null}
            </span>
            {excerpt && <span className="result-excerpt muted">{excerpt}</span>}
            <span className="fname-sub muted">{sub}</span>
          </span>
        </div>
      </td>
      <td className="col-wide col-size">{sizeText}</td>
      <td className="col-wide col-date">
        {trash ? (
          trashGoesColumn(file)
        ) : (
          <>
            <span className="item-day">{dayText}</span>
            <span className="item-time">, {fmtTime(file.uploadedAt)}</span>
          </>
        )}
      </td>
      <td className="row-actions">
        <RowCommands
          itemName={file.name}
          commands={commands}
          menuId={menuId}
          openMenuId={menuOpen ? menuId : null}
          setOpenMenuId={setOpenMenuId}
        />
      </td>
    </tr>
  )
})

export const FileListView = memo(function FileListView({
  files,
  folders = [],
  selectedIds,
  onSelectFile,
  onToggleAll,
  trash = false,
  searchMode = false,
  resetSortKey,
  currentPath = '',
  where,
  loadBytes,
  onOpenFile,
  onOpenFolder,
  onGoToFolder,
  fileCommands,
  folderCommands,
  emptyFiles,
  dragDrop,
}: {
  files: FileMeta[]
  folders?: FolderRowItem[]
  selectedIds: string[]
  onSelectFile: SelectFileHandler
  onToggleAll: () => void
  trash?: boolean
  searchMode?: boolean
  resetSortKey?: string
  currentPath?: string
  where?: Record<string, string>
  loadBytes: BytesLoader
  onOpenFile: (meta: FileMeta) => void
  onOpenFolder?: (path: string) => void
  onGoToFolder?: (path: string) => void
  fileCommands: (meta: FileMeta) => CommandItem[]
  folderCommands?: (path: string) => CommandItem[]
  emptyFiles?: ReactNode
  dragDrop?: InternalDragController | null
}) {
  const { lang, t, tp } = useI18n()
  const nameCollator = useMemo(
    () => new Intl.Collator(lang || getLanguage(), { numeric: true, sensitivity: 'base' }),
    [lang]
  )
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const ranked = trash || searchMode
  const [sort, setSort] = useState<SortState | null>(() => (ranked ? null : { key: 'date', dir: 'desc' }))
  const [folderSort, setFolderSort] = useState<FolderSortState>({ key: 'name', dir: 'asc' })
  const selecting = selectedIds.length > 0
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  useEffect(() => {
    if (resetSortKey !== undefined || ranked) {
      setSort(ranked ? null : { key: 'date', dir: 'desc' })
    } else {
      setSort({ key: 'date', dir: 'desc' })
    }
  }, [ranked, resetSortKey])

  const filesHeadingId = useId()
  const lastPointerTypeRef = useRef<string | null>(null)
  const dragBlockedRef = useRef(false)
  const tableRef = useRef<HTMLTableElement>(null)
  const [focusedFileId, setFocusedFileId] = useState<string | null>(null)
  const [anchorFileId, setAnchorFileId] = useState<string | null>(null)
  const canDrag = Boolean(dragDrop?.canDrag) && !trash && !isTouchInteraction(null)

  const toggleSort = useCallback((key: SortKey) => {
    setSort((prev) => {
      if (prev?.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
      }
      return { key, dir: key === 'name' ? 'asc' : 'desc' }
    })
  }, [])

  const toggleFolderSort = useCallback((key: FolderSortKey) => {
    setFolderSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
      }
      return { key, dir: key === 'name' ? 'asc' : 'desc' }
    })
  }, [])

  const sortedFolders = useMemo(() => {
    const mult = folderSort.dir === 'asc' ? 1 : -1
    return folders.toSorted((a, b) => {
      if (folderSort.key === 'date') {
        const aTime = a.updatedAt
        const bTime = b.updatedAt
        const aHas = typeof aTime === 'number'
        const bHas = typeof bTime === 'number'
        if (aHas !== bHas) return aHas ? -1 : 1
        if (aHas && bHas && aTime !== bTime) {
          return (aTime - bTime) * mult
        }
        return nameCollator.compare(baseName(a.path), baseName(b.path))
      }
      return nameCollator.compare(baseName(a.path), baseName(b.path)) * mult
    })
  }, [folders, folderSort, nameCollator])

  const folderAriaSort = (key: FolderSortKey): 'ascending' | 'descending' | 'none' => {
    if (folderSort.key !== key) return 'none'
    return folderSort.dir === 'asc' ? 'ascending' : 'descending'
  }

  const sortedFiles = useMemo(() => {
    if (!sort) return files
    const mult = sort.dir === 'asc' ? 1 : -1
    return files.toSorted((a, b) => {
      let diff = 0
      if (sort.key === 'name') {
        diff = nameCollator.compare(a.name, b.name)
      } else if (sort.key === 'size') {
        diff = a.size - b.size
      } else {
        const aTime = trash ? (a.trashedAt ?? 0) : a.uploadedAt
        const bTime = trash ? (b.trashedAt ?? 0) : b.uploadedAt
        diff = aTime - bTime
      }
      if (diff !== 0) return diff * mult
      return nameCollator.compare(a.name, b.name)
    })
  }, [files, sort, trash, nameCollator])

  const orderedIds = useMemo(() => sortedFiles.map((f) => f.id), [sortedFiles])
  const indexById = useMemo(() => {
    const map = new Map<string, number>()
    for (let i = 0; i < sortedFiles.length; i++) map.set(sortedFiles[i].id, i)
    return map
  }, [sortedFiles])

  // Keep drag lookup inputs in a ref so onStartFileDrag stays referentially stable across selection clicks.
  const dragMetaRef = useRef({ selectedSet, sortedFiles, where, currentPath })
  dragMetaRef.current = { selectedSet, sortedFiles, where, currentPath }

  const onStartFileDrag = useCallback(
    (e: ReactDragEvent, file: FileMeta) => {
      if (!dragDrop || !canDrag || dragBlockedRef.current || isTouchInteraction(lastPointerTypeRef.current)) {
        e.preventDefault()
        return
      }
      const { selectedSet: sel, sortedFiles: list, where: loc, currentPath: cur } = dragMetaRef.current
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

  // Threshold-gated viewport windowing: active only above VIRTUAL_THRESHOLD files.
  const shouldVirtualize = sortedFiles.length > VIRTUAL_THRESHOLD
  const [viewport, setViewport] = useState({ scrollTop: 0, height: 900, rowHeight: LIST_ROW_HEIGHT })

  useEffect(() => {
    if (!shouldVirtualize) return
    const table = tableRef.current
    if (!table) return
    const pane = table.closest<HTMLElement>('.workspace-pane')
    const usesPaneScroll = Boolean(pane && getComputedStyle(pane).overflowY !== 'visible')
    const scrollTarget: HTMLElement | Window = usesPaneScroll && pane ? pane : window
    let frame = 0

    const measure = () => {
      frame = 0
      const firstBody = table.tBodies[0]
      const firstRealRow = table.querySelector<HTMLTableRowElement>('tbody tr:not(.vlist-spacer)')
      const measuredRowH = firstRealRow ? firstRealRow.getBoundingClientRect().height : 0
      const rowHeight = measuredRowH >= 32 ? Math.round(measuredRowH) : LIST_ROW_HEIGHT

      let scrollTop = 0
      let height = window.innerHeight
      if (usesPaneScroll && pane) {
        const paneRect = pane.getBoundingClientRect()
        const bodyRect = (firstBody ?? table).getBoundingClientRect()
        const bodyOffsetInPane = bodyRect.top - paneRect.top + pane.scrollTop
        scrollTop = Math.max(0, pane.scrollTop - bodyOffsetInPane)
        height = pane.clientHeight || window.innerHeight
      } else {
        const bodyTop = (firstBody ?? table).getBoundingClientRect().top
        scrollTop = Math.max(0, -bodyTop)
        height = window.innerHeight
      }
      setViewport((prev) =>
        prev.scrollTop === scrollTop && prev.height === height && prev.rowHeight === rowHeight
          ? prev
          : { scrollTop, height, rowHeight }
      )
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }

    void sortedFolders.length
    void currentPath
    measure()
    scrollTarget.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule, { passive: true })
    const ro = new ResizeObserver(schedule)
    if (pane) ro.observe(pane)
    ro.observe(table)
    return () => {
      scrollTarget.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      ro.disconnect()
      if (frame) cancelAnimationFrame(frame)
    }
  }, [shouldVirtualize, sortedFolders.length, currentPath])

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
    if (openMenuId?.startsWith('file:')) {
      const idx = indexById.get(openMenuId.slice(5))
      if (idx !== undefined) out.push(idx)
    }
    return out
  }, [shouldVirtualize, focusedFileId, anchorFileId, openMenuId, indexById])

  const win = useMemo(
    () =>
      computeListWindow({
        count: sortedFiles.length,
        scrollTop: viewport.scrollTop,
        viewportHeight: viewport.height,
        rowHeight: viewport.rowHeight,
        overscan: LIST_OVERSCAN,
        pinnedIndices,
      }),
    [sortedFiles.length, viewport, pinnedIndices]
  )

  const ariaSortFor = (key: SortKey): 'ascending' | 'descending' | 'none' => {
    if (sort?.key !== key) return 'none'
    return sort.dir === 'asc' ? 'ascending' : 'descending'
  }

  const renderFileRow = (file: FileMeta, idx: number) => {
    const menuId = `file:${file.id}`
    return (
      <FileRow
        key={file.id}
        file={file}
        rowIndex={idx}
        virtualized={win.virtualized}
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
        setOpenMenuId={setOpenMenuId}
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
      className={`files files-pane${trash ? ' trash-view' : ''}${selecting ? ' is-selecting' : ''}`}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType
        dragBlockedRef.current = isDragExcludedTarget(e.target)
      }}
      onPointerUp={() => {
        dragBlockedRef.current = false
      }}
    >
      {sortedFolders.length > 0 && (
        <div className="folders-section">
          <h2 className="list-section-label">{t('files.folders')}</h2>
          <table className="folder-list" aria-label={t('files.folders')}>
            <thead>
              <tr>
                <th className="th-check" />
                <th className="col-name" aria-sort={folderAriaSort('name')}>
                  <button type="button" className="sort-btn" onClick={() => toggleFolderSort('name')}>
                    <span>{t('files.col.name')}</span>
                    <Icon name={folderAriaSort('name') === 'ascending' ? 'sortUp' : 'sortDown'} className="ico sort-ico" />
                  </button>
                </th>
                <th className="col-wide col-size" />
                <th className="col-wide col-date" aria-sort={folderAriaSort('date')}>
                  <button type="button" className="sort-btn" onClick={() => toggleFolderSort('date')}>
                    <span>{t('files.colModified')}</span>
                    <Icon name={folderAriaSort('date') === 'ascending' ? 'sortUp' : 'sortDown'} className="ico sort-ico" />
                  </button>
                </th>
                <th className="col-acts">
                  <span className="sr-only">{t('files.col.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sortedFolders.map((folder) => {
                const folderMenuId = `folder:${folder.path}`
                return (
                  <FolderRow
                    key={folder.path}
                    folder={folder}
                    canDrag={canDrag}
                    menuOpen={openMenuId === folderMenuId}
                    folderCommands={folderCommands}
                    setOpenMenuId={setOpenMenuId}
                    onOpenFolder={onOpenFolder}
                    dragDrop={dragDrop}
                    lastPointerTypeRef={lastPointerTypeRef}
                    dragBlockedRef={dragBlockedRef}
                    onEndDrag={onEndDrag}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {sortedFiles.length > 0 ? (
        <>
          {sortedFolders.length > 0 && (
            <div className="file-list-head">
              <h2 className="list-section-label" id={filesHeadingId}>{t('files.files')}</h2>
            </div>
          )}
          <table
            ref={tableRef}
            className="file-table"
            aria-rowcount={win.virtualized ? sortedFiles.length + 1 : undefined}
            aria-labelledby={sortedFolders.length > 0 ? filesHeadingId : undefined}
            aria-label={sortedFolders.length > 0 ? undefined : t('files.files')}
          >
            <thead>
              <tr>
                <th className="th-check">
                  <SelectAllBox total={files.length} selected={selectedIds.length} onChange={onToggleAll} />
                </th>
                <th className="col-name" aria-sort={ariaSortFor('name')}>
                  <button type="button" className="sort-btn" onClick={() => toggleSort('name')}>
                    <span>{t('files.col.name')}</span>
                    <Icon name={ariaSortFor('name') === 'ascending' ? 'sortUp' : 'sortDown'} className="ico sort-ico" />
                  </button>
                </th>
                <th className="col-wide col-size" aria-sort={ariaSortFor('size')}>
                  <button type="button" className="sort-btn" onClick={() => toggleSort('size')}>
                    <span>{t('files.col.size')}</span>
                    <Icon name={ariaSortFor('size') === 'ascending' ? 'sortUp' : 'sortDown'} className="ico sort-ico" />
                  </button>
                </th>
                <th className="col-wide col-date" aria-sort={ariaSortFor('date')}>
                  <button type="button" className="sort-btn" onClick={() => toggleSort('date')}>
                    <span>{trash ? t('files.col.autoDeletes') : t('files.col.uploaded')}</span>
                    <Icon name={ariaSortFor('date') === 'ascending' ? 'sortUp' : 'sortDown'} className="ico sort-ico" />
                  </button>
                </th>
                <th className="col-acts">
                  <span className="sr-only">{t('files.col.actions')}</span>
                </th>
              </tr>
            </thead>
            {win.virtualized && win.pinnedBefore.length > 0 && (
              <tbody className="vlist-pinned-body">
                {win.pinnedBefore.map((idx) => renderFileRow(sortedFiles[idx], idx))}
              </tbody>
            )}
            {win.virtualized && win.topPx > 0 && (
              <tbody className="vlist-spacer-body" aria-hidden="true">
                <tr className="vlist-spacer" style={{ height: win.topPx }}>
                  <td colSpan={5} />
                </tr>
              </tbody>
            )}
            <tbody>
              {sortedFiles.slice(win.start, win.end).map((file, offset) =>
                renderFileRow(file, win.start + offset)
              )}
            </tbody>
            {win.virtualized && win.bottomPx > 0 && (
              <tbody className="vlist-spacer-body" aria-hidden="true">
                <tr className="vlist-spacer" style={{ height: win.bottomPx }}>
                  <td colSpan={5} />
                </tr>
              </tbody>
            )}
            {win.virtualized && win.pinnedAfter.length > 0 && (
              <tbody className="vlist-pinned-body">
                {win.pinnedAfter.map((idx) => renderFileRow(sortedFiles[idx], idx))}
              </tbody>
            )}
          </table>
        </>
      ) : emptyFiles ? (
        <>
          {sortedFolders.length > 0 && (
            <div className="file-list-head">
              <h2 className="list-section-label">{t('files.files')}</h2>
            </div>
          )}
          {emptyFiles}
        </>
      ) : null}
    </section>
  )
})
