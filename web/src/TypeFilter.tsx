// Multi-select toolbar file-type filter: desktop popover listbox and phone
// bottom sheet, with extension-to-category classification and empty-filter UI.

import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { closeOnBackdrop } from './backdrop'
import { useI18n, type PlainMessageKey } from './i18n'
import { FilterIcon, Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useNarrowViewport } from './useNarrowViewport'
import { useSheetDrag } from './useSheetDrag'

export type FileTypeId = 'documents' | 'images' | 'videos' | 'audio' | 'archives' | 'other'

export const FILE_TYPE_IDS: readonly FileTypeId[] = [
  'documents',
  'images',
  'videos',
  'audio',
  'archives',
  'other',
]

export type TypeCounts = Record<'all' | FileTypeId, number>

const CATEGORY_EXTENSIONS: Record<Exclude<FileTypeId, 'other'>, readonly string[]> = {
  documents: ['pdf', 'doc', 'docx', 'txt', 'md', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'rtf', 'odt', 'ods', 'odp'],
  images: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico', 'heic'],
  videos: ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'],
  audio: ['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac', 'opus'],
  archives: ['zip', 'tar', 'gz', 'tgz', '7z', 'rar', 'bz2', 'xz'],
}

const EXT_TO_TYPE = new Map<string, FileTypeId>()
for (const [id, exts] of Object.entries(CATEGORY_EXTENSIONS) as Array<[Exclude<FileTypeId, 'other'>, readonly string[]]>) {
  for (const ext of exts) EXT_TO_TYPE.set(ext, id)
}

/** Classify a file name into one of the six toolbar filter categories. */
export function fileTypeOf(name: string): FileTypeId {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 && dot < name.length - 1 ? name.slice(dot + 1).toLowerCase() : ''
  return EXT_TO_TYPE.get(ext) ?? 'other'
}

/** Count files per type category (computed before applying the type filter). */
export function countFileTypes(files: readonly { name: string }[]): TypeCounts {
  const counts: TypeCounts = {
    all: files.length,
    documents: 0,
    images: 0,
    videos: 0,
    audio: 0,
    archives: 0,
    other: 0,
  }
  for (const file of files) {
    counts[fileTypeOf(file.name)]++
  }
  return counts
}

/** Filter a file list by the active set of file types (empty set keeps all). */
export function filterFilesByType<T extends { name: string }>(
  files: readonly T[],
  selected: ReadonlySet<FileTypeId>
): T[] {
  if (selected.size === 0) return files as T[]
  return files.filter((file) => selected.has(fileTypeOf(file.name)))
}

const CATEGORY_LABEL_KEYS: Record<FileTypeId, PlainMessageKey> = {
  documents: 'files.typeFilter.cat.documents',
  images: 'files.typeFilter.cat.images',
  videos: 'files.typeFilter.cat.videos',
  audio: 'files.typeFilter.cat.audio',
  archives: 'files.typeFilter.cat.archives',
  other: 'files.typeFilter.cat.other',
}

const EMPTY_FOLDER_KEYS: Record<FileTypeId, PlainMessageKey> = {
  documents: 'files.typeFilter.emptyFolder.documents',
  images: 'files.typeFilter.emptyFolder.images',
  videos: 'files.typeFilter.emptyFolder.videos',
  audio: 'files.typeFilter.emptyFolder.audio',
  archives: 'files.typeFilter.emptyFolder.archives',
  other: 'files.typeFilter.emptyFolder.other',
}

const EMPTY_SEARCH_KEYS: Record<FileTypeId, PlainMessageKey> = {
  documents: 'files.typeFilter.emptySearch.documents',
  images: 'files.typeFilter.emptySearch.images',
  videos: 'files.typeFilter.emptySearch.videos',
  audio: 'files.typeFilter.emptySearch.audio',
  archives: 'files.typeFilter.emptySearch.archives',
  other: 'files.typeFilter.emptySearch.other',
}

const EMPTY_TRASH_KEYS: Record<FileTypeId, PlainMessageKey> = {
  documents: 'files.typeFilter.emptyTrash.documents',
  images: 'files.typeFilter.emptyTrash.images',
  videos: 'files.typeFilter.emptyTrash.videos',
  audio: 'files.typeFilter.emptyTrash.audio',
  archives: 'files.typeFilter.emptyTrash.archives',
  other: 'files.typeFilter.emptyTrash.other',
}

type OptionId = 'all' | FileTypeId
const ALL_OPTIONS: readonly OptionId[] = ['all', ...FILE_TYPE_IDS]

export function TypeFilter({
  selected,
  counts,
  onChange,
  triggerRef: externalTriggerRef,
}: {
  selected: ReadonlySet<FileTypeId>
  counts: TypeCounts
  onChange: (next: ReadonlySet<FileTypeId>) => void
  triggerRef?: RefObject<HTMLButtonElement>
}) {
  const { t, tp, formatNumber } = useI18n()
  const [open, setOpen] = useState(false)
  const phoneSheet = useNarrowViewport()
  const listId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const localTriggerRef = useRef<HTMLButtonElement>(null)
  const triggerRef = externalTriggerRef ?? localTriggerRef
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const pendingFocusRef = useRef<number | null>(null)
  const typeBufRef = useRef('')
  const typeAtRef = useRef(0)

  const activeCategories = FILE_TYPE_IDS.filter((id) => selected.has(id))
  const active = activeCategories.length > 0

  const pillLabel =
    activeCategories.length === 0
      ? t('files.typeFilter.label')
      : activeCategories.length === 1
        ? t(CATEGORY_LABEL_KEYS[activeCategories[0]])
        : tp('files.typeFilter.selectedCount', activeCategories.length)

  const triggerAria = active
    ? t('files.typeFilter.activeAria', { selection: pillLabel })
    : t('files.typeFilter.title')

  const closeAndRefocus = () => {
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const clearAll = (closeMenu: boolean) => {
    onChange(new Set())
    if (closeMenu) setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const toggleCategory = (id: FileTypeId) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange(next)
  }

  const activateOption = (opt: OptionId) => {
    if (opt === 'all') {
      clearAll(true)
      return
    }
    toggleCategory(opt)
  }

  useModalLayer(sheetRef, {
    active: open && phoneSheet,
    initialFocus: () => optionRefs.current[pendingFocusRef.current ?? 0] ?? null,
  })
  useSheetDrag(sheetRef, {
    active: open && phoneSheet,
    onClose: closeAndRefocus,
  })

  useEffect(() => {
    typeBufRef.current = ''
    typeAtRef.current = 0
    if (!open) return
    const idx = pendingFocusRef.current ?? 0
    pendingFocusRef.current = null
    if (!phoneSheet) {
      optionRefs.current[idx]?.focus({ preventScroll: true })
    }
  }, [open, phoneSheet])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (wrapRef.current?.contains(target) || sheetRef.current?.contains(target)) return
      // The sheet backdrop closes on its own click, so the tap never reaches the page below.
      if (target instanceof Element && target.closest('.sheet-backdrop')) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, triggerRef])

  const handleOptionKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number, opt: OptionId) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      optionRefs.current[Math.min(idx + 1, ALL_OPTIONS.length - 1)]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      optionRefs.current[Math.max(idx - 1, 0)]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      optionRefs.current[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      optionRefs.current[ALL_OPTIONS.length - 1]?.focus()
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      activateOption(opt)
    } else if (e.key === 'Tab' && !phoneSheet) {
      setOpen(false)
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const key = e.key.toLocaleLowerCase()
      const now = Date.now()
      if (now - typeAtRef.current > 600) typeBufRef.current = ''
      typeAtRef.current = now
      typeBufRef.current += key
      const labelOf = (i: number) =>
        (optionRefs.current[i]?.querySelector('.ui-select-option-label')?.textContent ?? '').trim().toLocaleLowerCase()
      const find = (needle: string, start: number) => {
        for (let offset = 0; offset < ALL_OPTIONS.length; offset++) {
          const i = (start + offset) % ALL_OPTIONS.length
          if (labelOf(i).startsWith(needle)) return i
        }
        return -1
      }
      const start = idx + (typeBufRef.current.length === 1 ? 1 : 0)
      let hit = find(typeBufRef.current, start)
      if (hit < 0 && typeBufRef.current.length > 1) {
        typeBufRef.current = key
        hit = find(key, idx + 1)
      }
      if (hit >= 0) {
        e.preventDefault()
        optionRefs.current[hit]?.focus()
      }
    }
  }

  const renderOptions = () => (
    <>
      <button
        ref={(el) => {
          optionRefs.current[0] = el
        }}
        type="button"
        role="option"
        data-type-value="all"
        aria-selected={!active}
        className={`type-filter-all${!active ? ' selected' : ''}`}
        onClick={() => activateOption('all')}
        onKeyDown={(e) => handleOptionKeyDown(e, 0, 'all')}
      >
        <Icon name="check" className="ico type-filter-all-check" />
        <span className="ui-select-option-label">{t('files.typeFilter.all')}</span>
        <span className="type-filter-count">{formatNumber(counts.all)}</span>
      </button>
      <hr className="type-filter-sep" />
      {FILE_TYPE_IDS.map((id, i) => {
        const optIdx = i + 1
        const isSelected = selected.has(id)
        const count = counts[id]
        const cls = [isSelected ? 'selected' : '', !isSelected && count === 0 ? 'is-zero' : '']
          .filter(Boolean)
          .join(' ')
        return (
          <button
            key={id}
            ref={(el) => {
              optionRefs.current[optIdx] = el
            }}
            type="button"
            role="option"
            data-type-value={id}
            aria-selected={isSelected}
            className={cls || undefined}
            onClick={() => activateOption(id)}
            onKeyDown={(e) => handleOptionKeyDown(e, optIdx, id)}
          >
            <span className="type-filter-box" data-state={isSelected ? 'all' : 'none'} aria-hidden="true">
              {isSelected && <Icon name="check" strokeWidth="3" />}
            </span>
            <span className="ui-select-option-label">{t(CATEGORY_LABEL_KEYS[id])}</span>
            <span className="type-filter-count">{formatNumber(count)}</span>
          </button>
        )
      })}
    </>
  )

  const portalHost =
    typeof document !== 'undefined' ? (document.querySelector('.app') ?? document.body) : null

  const dataValue = active ? activeCategories.join(',') : 'all'

  return (
    <div ref={wrapRef} className={`type-filter-wrap${active ? ' is-active' : ''}`} data-type-filter={dataValue}>
      <div className={active ? 'type-filter-pill' : 'type-filter-slot'}>
        <button
          ref={triggerRef}
          type="button"
          className="type-filter-trigger"
          aria-label={triggerAria}
          title={triggerAria}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => {
            pendingFocusRef.current = 0
            setOpen((v) => !v)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              pendingFocusRef.current = e.key === 'ArrowDown' ? 0 : ALL_OPTIONS.length - 1
              setOpen(true)
            }
          }}
        >
          <FilterIcon />
          <span className="type-filter-label">{pillLabel}</span>
          {!active && <Icon name="chevronDown" className="ico type-filter-chevron" />}
        </button>
        {active && (
          <button
            type="button"
            className="type-filter-clear"
            aria-label={t('files.typeFilter.clearAria')}
            title={t('files.typeFilter.clearAria')}
            onClick={(e) => {
              e.stopPropagation()
              clearAll(true)
            }}
          >
            <Icon name="close" />
          </button>
        )}
      </div>

      {open && !phoneSheet && (
        <div className="type-filter-menu">
          <div
            id={listId}
            className="type-filter-opts"
            role="listbox"
            aria-label={t('files.typeFilter.title')}
            aria-multiselectable="true"
            tabIndex={-1}
          >
            {renderOptions()}
          </div>
        </div>
      )}

      {open &&
        phoneSheet &&
        portalHost &&
        createPortal(
          <div className="sheet-backdrop" {...closeOnBackdrop(closeAndRefocus)}>
            <div
              ref={sheetRef}
              className="ui-select-sheet type-filter-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={t('files.typeFilter.title')}
            >
              <div className="sheet-grab" aria-hidden="true" />
              <div className="sheet-head">
                <span className="sheet-title">{t('files.typeFilter.title')}</span>
              </div>
              <div
                id={listId}
                className="sheet-list type-filter-opts"
                role="listbox"
                aria-label={t('files.typeFilter.title')}
                aria-multiselectable="true"
                tabIndex={-1}
              >
                {renderOptions()}
              </div>
              <div className="type-filter-foot">
                {active && (
                  <button type="button" className="btn small" onClick={() => clearAll(true)}>
                    {t('files.typeFilter.clear')}
                  </button>
                )}
                <button type="button" className="btn primary small type-filter-done" onClick={closeAndRefocus}>
                  {t('common.done')}
                </button>
              </div>
            </div>
          </div>,
          portalHost
        )}
    </div>
  )
}

export function TypeFilterEmptyState({
  context,
  selected,
  query = '',
  onClear,
}: {
  context: 'folder' | 'search' | 'trash'
  selected: ReadonlySet<FileTypeId>
  query?: string
  onClear: () => void
}) {
  const { t } = useI18n()
  const activeCategories = FILE_TYPE_IDS.filter((id) => selected.has(id))
  const single = activeCategories.length === 1 ? activeCategories[0] : null

  const message =
    context === 'search'
      ? single
        ? t(EMPTY_SEARCH_KEYS[single], { query })
        : t('files.typeFilter.emptySearch.multiple', { query })
      : context === 'trash'
        ? single
          ? t(EMPTY_TRASH_KEYS[single])
          : t('files.typeFilter.emptyTrash.multiple')
        : single
          ? t(EMPTY_FOLDER_KEYS[single])
          : t('files.typeFilter.emptyFolder.multiple')

  return (
    <div className="empty-state" role="status">
      <FilterIcon className="empty-glyph" strokeWidth="1.5" />
      <p>{message}</p>
      <button type="button" className="btn small" onClick={onClear}>
        {t('files.typeFilter.clearFilter')}
      </button>
    </div>
  )
}
