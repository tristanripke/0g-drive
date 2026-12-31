// Files by category in the UI (D35): the Tags view (one table grouped by tag
// headings plus a "No tag" group for untagged files) and suggested tag cards.

import { memo, useMemo, useRef, useState, type ReactNode } from 'react'
import type { FileMeta } from '@0gdrive/core'
import { RowCommands, type CommandItem } from './ActionMenu'
import type { Category } from './ai/categories'
import { FileIcon } from './fileIcons'
import { FileSelectBox, SelectAllBox } from './FileListView'
import { fmtDay, fmtSize, fmtTime } from './format'
import { categoryLabel, useI18n } from './i18n'
import { Icon } from './icons'
import { canPreview, FileThumb, type BytesLoader } from './Preview'
import {
  hasSelectionModifier,
  isSelectionExcludedTarget,
  isTouchInteraction,
  modifiersFromEvent,
  type SelectFileHandler,
} from './selection'
import type { DriveGrouping } from './useCategories'

export { useCategories, useSuggestions, type DriveGrouping, type Suggestion } from './useCategories'

interface TagTableGroup {
  id: string
  label: string
  category: Category | null
  items: { meta: FileMeta; folder: string }[]
}

export const CategoriesView = memo(function CategoriesView({
  data,
  hint,
  canEdit,
  selectedIds,
  onSelectFile,
  onToggleAll,
  onRename,
  onDelete,
  onTakeOut,
  loadBytes,
  onOpen,
  onGoToFolder,
  fileCommands,
}: {
  data: DriveGrouping
  /** why there are no topics yet, if there aren't */
  hint: ReactNode
  canEdit: boolean
  selectedIds: string[]
  onSelectFile: SelectFileHandler
  onToggleAll: () => void
  onRename: (c: Category) => void
  onDelete: (c: Category) => void
  onTakeOut: (meta: FileMeta, c: Category) => void
  loadBytes: BytesLoader
  onOpen: (meta: FileMeta) => void
  onGoToFolder: (path: string) => void
  fileCommands: (meta: FileMeta) => CommandItem[]
}) {
  const { t, renderWithSlots } = useI18n()
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const lastPointerTypeRef = useRef<string | null>(null)
  const { grouping, files } = data
  const selecting = selectedIds.length > 0
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const groups = useMemo<TagTableGroup[]>(() => {
    if (!grouping) return []
    const out: TagTableGroup[] = []
    const taggedIds = new Set<string>()
    const ownCats = grouping.categories.filter((c) => c.kind === 'own')
    const topicCats = grouping.categories.filter((c) => c.kind === 'topic')

    for (const cat of [...ownCats, ...topicCats]) {
      const items = (grouping.files.get(cat.id) ?? []).flatMap((id) => {
        const found = files.get(id)
        if (!found) return []
        taggedIds.add(id)
        return [found]
      })
      if (items.length === 0 && cat.kind !== 'own') continue
      out.push({
        id: cat.id,
        label: categoryLabel(cat.id, cat.name),
        category: cat,
        items,
      })
    }

    const untagged = [...files.values()]
      .filter(({ meta }) => !taggedIds.has(meta.id))
      .sort((a, b) => b.meta.uploadedAt - a.meta.uploadedAt)

    if (untagged.length > 0) {
      out.push({
        id: '__untagged__',
        label: t('tags.untagged'),
        category: null,
        items: untagged,
      })
    }
    return out
  }, [grouping, files, t])

  // Visual row order across all tag groups so Shift+Click spans the exact
  // rendered rows even when a file appears in more than one group.
  const visualOrder = useMemo(() => {
    const orderedIds: string[] = []
    const orderedKeys: string[] = []
    const rowIndices = new Map<string, number>()
    for (const group of groups) {
      for (const { meta } of group.items) {
        const key = `${group.id}:${meta.id}`
        rowIndices.set(key, orderedIds.length)
        orderedIds.push(meta.id)
        orderedKeys.push(key)
      }
    }
    return { orderedIds, orderedKeys, rowIndices }
  }, [groups])

  const totalFiles = files.size

  return (
    <section
      className={`files files-pane categories${selecting ? ' is-selecting' : ''}`}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType
      }}
    >
      {hint && <p className="cat-hint muted">{hint}</p>}

      {groups.length === 0 ? (
        <div className="empty-state">
          <Icon name="tag" className="empty-glyph" strokeWidth="1.5" />
          <p>{t('tags.emptyDrive')}</p>
        </div>
      ) : (
        <table className="file-table tags-table">
          <thead>
            <tr>
              <th className="th-check">
                <SelectAllBox total={totalFiles} selected={selectedIds.length} onChange={onToggleAll} />
              </th>
              <th className="col-name">{t('files.col.name')}</th>
              <th className="col-wide col-size">{t('files.col.size')}</th>
              <th className="col-wide col-date">{t('files.col.uploaded')}</th>
              <th className="col-acts">
                <span className="sr-only">{t('files.col.actions')}</span>
              </th>
            </tr>
          </thead>
          {groups.map((group) => {
            const groupCat = group.category
            return (
            <tbody key={group.id} className="tag-group">
              <tr className="tag-group-row">
                <th colSpan={2} scope="rowgroup">
                  <div className="tag-group-row-head">
                    <h2>{group.label}</h2>
                    {groupCat && groupCat.kind === 'own' && canEdit && (
                      <span className="tag-group-acts">
                        <button
                          className="btn small ghost"
                          type="button"
                          onClick={() => onRename(groupCat)}
                        >
                          <Icon name="rename" />
                          {t('common.rename')}
                        </button>
                        <button
                          className="btn small ghost danger"
                          type="button"
                          onClick={() => onDelete(groupCat)}
                        >
                          <Icon name="trash" />
                          {t('common.delete')}
                        </button>
                      </span>
                    )}
                  </div>
                </th>
                <td className="col-wide" />
                <td className="col-wide" />
                <td />
              </tr>
              {group.items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="muted">
                    {renderWithSlots('tags.emptyTag', { action: <strong>{t('common.addTag')}</strong> })}
                  </td>
                </tr>
              ) : (
                group.items.map(({ meta, folder }) => {
                  const selected = selectedSet.has(meta.id)
                  const previewable = canPreview(meta)
                  const sizeText = fmtSize(meta.size)
                  const dayText = fmtDay(meta.uploadedAt)
                  const sub = t('files.metaSizeDate', { size: sizeText, date: dayText })
                  const baseCommands = fileCommands(meta)
                  let commands: CommandItem[] = baseCommands
                  if (canEdit && groupCat) {
                    const untag: CommandItem = {
                      id: `untag:${groupCat.id}`,
                      label: t('tags.removeTag', { name: group.label }),
                      icon: 'minus',
                      wide: true,
                      run: () => onTakeOut(meta, groupCat),
                    }
                    const dangerIdx = baseCommands.findIndex((c) => c.danger)
                    commands =
                      dangerIdx >= 0
                        ? [...baseCommands.slice(0, dangerIdx), untag, ...baseCommands.slice(dangerIdx)]
                        : [...baseCommands, untag]
                  }

                  const rowKey = `${group.id}:${meta.id}`
                  const rowMenuId = `tag:${rowKey}`
                  const rowIndex = visualOrder.rowIndices.get(rowKey) ?? -1
                  const rowContext = {
                    key: rowKey,
                    orderedKeys: visualOrder.orderedKeys,
                    index: rowIndex,
                  }

                  return (
                    <tr
                      key={rowKey}
                      data-file-id={meta.id}
                      className={[selected ? 'row-selected' : '', openMenuId === rowMenuId ? 'menu-open' : ''].filter(Boolean).join(' ') || undefined}
                      onMouseDown={(e) => {
                        if (hasSelectionModifier(e) && !isSelectionExcludedTarget(e.target)) {
                          e.preventDefault()
                        }
                      }}
                      onClick={(e) => {
                        if (isSelectionExcludedTarget(e.target) || e.detail === 0) return
                        if (hasSelectionModifier(e)) {
                          e.preventDefault()
                          e.stopPropagation()
                          onSelectFile(meta.id, visualOrder.orderedIds, modifiersFromEvent(e), rowContext)
                          return
                        }
                        if (isTouchInteraction(lastPointerTypeRef.current)) {
                          onOpen(meta)
                          return
                        }
                        onSelectFile(meta.id, visualOrder.orderedIds, { ...modifiersFromEvent(e), replace: true }, rowContext)
                      }}
                      onDoubleClick={(e) => {
                        if (isSelectionExcludedTarget(e.target) || hasSelectionModifier(e)) return
                        onOpen(meta)
                      }}
                    >
                      <td className="td-check">
                        <FileSelectBox
                          fileId={meta.id}
                          fileName={meta.name}
                          checked={selected}
                          onSelect={(mods) => onSelectFile(meta.id, visualOrder.orderedIds, mods, rowContext)}
                        />
                      </td>
                      <td className="fname">
                        <div className="item-name">
                          <FileThumb meta={meta} load={loadBytes} fallback={<FileIcon meta={meta} />} />
                          <span className="fname-text">
                            <span className="item-name-line">
                              <button
                                type="button"
                                className="fname-btn"
                                title={meta.name}
                                onClick={(e) => {
                                  if (e.detail !== 0) return
                                  if (hasSelectionModifier(e)) {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    onSelectFile(meta.id, visualOrder.orderedIds, modifiersFromEvent(e), rowContext)
                                    return
                                  }
                                  e.stopPropagation()
                                  onOpen(meta)
                                }}
                                aria-label={previewable ? t('files.previewItem', { name: meta.name }) : meta.name}
                              >
                                {meta.name}
                              </button>
                              <span className="muted fname-from">
                                {renderWithSlots('format.inFolder', {
                                  folder: (
                                    <button
                                      type="button"
                                      className="crumb result-folder"
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        onGoToFolder(folder)
                                      }}
                                    >
                                      {folder || t('common.myDrive')}
                                    </button>
                                  ),
                                })}
                              </span>
                            </span>
                            <span className="fname-sub muted">{sub}</span>
                          </span>
                        </div>
                      </td>
                      <td className="col-wide col-size">{sizeText}</td>
                      <td className="col-wide col-date">
                        <span className="item-day">{dayText}</span>
                        <span className="item-time">, {fmtTime(meta.uploadedAt)}</span>
                      </td>
                      <td className="row-actions">
                        <RowCommands
                          itemName={meta.name}
                          commands={commands}
                          menuId={`tag:${group.id}:${meta.id}`}
                          openMenuId={openMenuId}
                          setOpenMenuId={setOpenMenuId}
                        />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
            )
          })}
        </table>
      )}
    </section>
  )
})
