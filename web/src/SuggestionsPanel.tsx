// Option C AI Suggestions side panel / phone modal drawer.
// Shared shell for Organize suggestions (files view) and Suggested tags (tags view).
// Desktop >= 1100 px: 336 px card beside the list.
// Medium 761-1099 px: 336 px floating card over the list (sidebar folds < 942 px).
// Phone <= 760 px: full-width 85svh scrollable modal drawer with inert backdrop.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FileMeta } from '@0gdrive/core'
import type { MoveSuggestion } from './ai/searchcore'
import { FileIcon } from './fileIcons'
import { useI18n } from './i18n'
import { FolderGlyph, Icon } from './icons'
import {
  formatDestPath,
  groupMoveSuggestions,
  nextTagAfterDecision,
  SUGGEST_COUNT_FROM,
  SUGGEST_FILES_SHOWN,
  SUGGEST_NAME_MAX,
} from './suggestHelpers'
import type { DriveGrouping, Suggestion } from './useCategories'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'

export type SuggestionsMode =
  | {
      kind: 'files'
      moves: MoveSuggestion<FileMeta>[]
      busy: boolean
      onApplyMoves: (chosen: MoveSuggestion<FileMeta>[]) => void
    }
  | {
      kind: 'tags'
      list: Suggestion[] | null
      error: string | null
      files: DriveGrouping['files']
      nameProblem: (name: string) => string | null
      onKeepTag: (name: string, fileIds: string[], key: string) => void
      onDismissTag: (key: string) => void
    }

function slugOf(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'root'
}

function clearPointedRows(): void {
  for (const el of document.querySelectorAll('.files-pane .is-pointed')) {
    el.classList.remove('is-pointed')
  }
}

function setPointedFile(fileId: string | null): void {
  clearPointedRows()
  if (!fileId) return
  const escaped = CSS.escape(fileId)
  for (const el of document.querySelectorAll(`.files-pane :is(tr, .tile)[data-file-id="${escaped}"]`)) {
    el.classList.add('is-pointed')
  }
}

export const SuggestionsPanel = memo(function SuggestionsPanel({
  mode,
  narrow,
  onClose,
}: {
  mode: SuggestionsMode
  narrow: boolean
  onClose: () => void
}) {
  const { t, tp, formatNumber } = useI18n()
  const panelRef = useRef<HTMLElement>(null)
  const scrimRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  // ─── Organize suggestions state ────────────────────────────────────
  const moves = mode.kind === 'files' ? mode.moves : null
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(moves ? moves.map((m) => m.item.id) : []))
  useEffect(() => {
    if (moves) setChosen(new Set(moves.map((m) => m.item.id)))
  }, [moves])

  const groupedMoves = useMemo(() => (moves ? groupMoveSuggestions(moves) : []), [moves])
  const pickedMoves = useMemo(
    () => (moves ? moves.filter((m) => chosen.has(m.item.id)) : []),
    [moves, chosen]
  )

  const toggleMove = useCallback((id: string) => {
    setChosen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  // ─── Suggested tags state ──────────────────────────────────────────
  const tagList = mode.kind === 'tags' ? mode.list : null
  const [activeKey, setActiveKey] = useState<string | null>(() => tagList?.[0]?.key ?? null)
  const [editedNames, setEditedNames] = useState<Record<string, string>>({})
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set())
  const pendingFocusActionRef = useRef<'keep' | 'dismiss' | null>(null)

  useEffect(() => {
    if (!tagList) {
      setActiveKey(null)
      return
    }
    setActiveKey((prev) => {
      if (prev !== null && tagList.some((g) => g.key === prev)) return prev
      return tagList[0]?.key ?? null
    })
  }, [tagList])

  // Move focus to the same decision button (or name field if Keep is disabled) after Keep/Dismiss advances
  useEffect(() => {
    const action = pendingFocusActionRef.current
    if (!action || !activeKey) return
    pendingFocusActionRef.current = null
    requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const btn = panel.querySelector<HTMLButtonElement>(`[data-suggest-act="${action}"]:not(:disabled)`)
      const input = panel.querySelector<HTMLInputElement>('#suggest-tag-name')
      ;(btn ?? input)?.focus({ preventScroll: true })
    })
  }, [activeKey])

  // ─── Modal layer (phone) & initial focus to title (desktop + phone) ─
  useModalLayer(panelRef, {
    active: narrow,
    initialFocus: () => titleRef.current,
    restoreFocus: () => false,
  })
  useSheetDrag(panelRef, {
    scrimRef,
    active: narrow,
    onClose,
  })

  useEffect(() => {
    const el = panelRef.current
    if (!el) return
    if (narrow) el.setAttribute('aria-modal', 'true')
    else el.removeAttribute('aria-modal')
  }, [narrow])

  useEffect(() => {
    if (narrow) return
    titleRef.current?.focus({ preventScroll: true })
  }, [narrow])

  // Escape closes the panel when focus is inside it (or anywhere on phone modal)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const panel = panelRef.current
      if (!panel) return
      if (!narrow && !panel.contains(e.target as Node | null)) return
      e.preventDefault()
      onCloseRef.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [narrow])

  // Clean up any .is-pointed highlight on unmount
  useEffect(() => () => clearPointedRows(), [])

  const handlePointOver = useCallback((e: React.SyntheticEvent<HTMLElement>) => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-points-to]')
    setPointedFile(target?.dataset.pointsTo ?? null)
  }, [])

  const handlePointLeave = useCallback(() => {
    setPointedFile(null)
  }, [])

  const handlePointBlur = useCallback((e: React.FocusEvent<HTMLElement>) => {
    const next = (e.relatedTarget as HTMLElement | null)?.closest<HTMLElement>('[data-points-to]')
    setPointedFile(next && panelRef.current?.contains(next) ? (next.dataset.pointsTo ?? null) : null)
  }, [])

  const isFiles = mode.kind === 'files'
  const filled = isFiles
    ? mode.moves.length > 0
    : Boolean(mode.list && mode.list.length > 0 && !mode.error)
  const title = isFiles ? t('search.organizeTitle') : t('tags.suggested.title')
  const closeLabel = isFiles ? t('search.dismissSuggestions') : t('tags.suggested.close')

  const handleTagDecision = (group: Suggestion, action: 'keep' | 'dismiss', trimmedName?: string) => {
    if (mode.kind !== 'tags' || !mode.list) return
    const nextKey = nextTagAfterDecision(mode.list, group.key)
    clearPointedRows()
    if (nextKey !== null) {
      pendingFocusActionRef.current = action
      setActiveKey(nextKey)
    }
    if (action === 'keep' && trimmedName !== undefined) {
      mode.onKeepTag(trimmedName, group.fileIds, group.key)
    } else {
      mode.onDismissTag(group.key)
    }
  }

  return (
    <>
      <div ref={scrimRef} className="suggest-scrim" aria-hidden="true" onClick={onClose} />
      <section
        ref={panelRef}
        className="suggest-panel"
        id="suggest-panel"
        data-view={mode.kind}
        role={narrow ? 'dialog' : 'region'}
        aria-labelledby="suggest-title"
        onMouseOver={handlePointOver}
        onMouseLeave={handlePointLeave}
        onFocus={handlePointOver}
        onBlur={handlePointBlur}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <header className="suggest-head">
          <h2 id="suggest-title" ref={titleRef} tabIndex={-1}>
            <Icon name="sparkles" />
            {title}
          </h2>
          <button
            type="button"
            className="btn small ghost icon-only suggest-close tray-close"
            data-suggest-act="close"
            aria-label={closeLabel}
            title={closeLabel}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
          {filled && <p className="suggest-note muted">{t('tags.suggested.note')}</p>}
        </header>

        <div className="suggest-body">
          {isFiles ? (
            mode.moves.length === 0 ? (
              <p className="suggest-empty">{t('search.allOrganized')}</p>
            ) : (
              groupedMoves.map((group) => {
                const headingId = `suggest-place-${slugOf(group.to)}`
                const destLabel = formatDestPath(group.to, t('common.myDrive'))
                return (
                  <section key={group.to} className="suggest-place">
                    <h3 id={headingId}>
                      <FolderGlyph />
                      <span className="suggest-name" title={destLabel}>
                        {destLabel}
                      </span>
                    </h3>
                    <ul className="suggest-rows" aria-labelledby={headingId}>
                      {group.items.map((move) => (
                        <li key={move.item.id}>
                          <label className="suggest-move" data-points-to={move.item.id}>
                            <span className="item-check">
                              <input
                                type="checkbox"
                                data-suggest-act="toggle"
                                data-id={move.item.id}
                                checked={chosen.has(move.item.id)}
                                onChange={() => toggleMove(move.item.id)}
                              />
                            </span>
                            <FileIcon meta={move.item} />
                            <span className="suggest-name" title={move.item.name}>
                              {move.item.name}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })
            )
          ) : mode.error ? (
            <p className="error-text" role="alert">
              <Icon name="alert" />
              {mode.error}
            </p>
          ) : !mode.list || mode.list.length === 0 ? (
            <p className="suggest-empty">{t('tags.suggested.none')}</p>
          ) : (
            <ul className="suggest-tags">
              {mode.list.map((group) => {
                const isOpen = activeKey === group.key
                const rawName = editedNames[group.key] ?? group.name
                const displayName = rawName.trim() || group.name
                const metas = group.fileIds.flatMap((id) => {
                  const found = mode.files.get(id)?.meta
                  return found ? [found] : []
                })
                const expanded = expandedKeys.has(group.key)
                const shown = expanded ? metas : metas.slice(0, SUGGEST_FILES_SHOWN)
                const rest = metas.length - shown.length
                const problem = isOpen ? mode.nameProblem(rawName) : null
                const showCounter = rawName.length >= SUGGEST_COUNT_FROM
                const describedBy = [problem ? 'suggest-problem' : '', showCounter ? 'suggest-length' : '']
                  .filter(Boolean)
                  .join(' ')
                const btnId = `suggest-tag-${slugOf(group.key)}`

                return (
                  <li key={group.key} className="suggest-tag">
                    <h3>
                      <button
                        type="button"
                        className="suggest-tag-btn"
                        id={btnId}
                        data-suggest-act="open"
                        data-key={group.key}
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? 'suggest-review' : undefined}
                        onClick={() => setActiveKey((prev) => (prev === group.key ? null : group.key))}
                      >
                        <Icon name="tag" />
                        {isOpen ? (
                          <span className="suggest-label">{t('tags.suggested.nameLabel')}</span>
                        ) : (
                          <span className="suggest-name">{displayName}</span>
                        )}
                        <span className="suggest-count">{tp('common.fileCount', metas.length)}</span>
                        <Icon name="chevronDown" className="ico suggest-chevron" />
                      </button>
                    </h3>
                    {isOpen && (
                      <div className="suggest-review" id="suggest-review" role="group" aria-labelledby={btnId}>
                        <div className="suggest-field">
                          <input
                            className="key-input item-text"
                            id="suggest-tag-name"
                            aria-label={t('tags.suggested.nameLabel')}
                            placeholder={t('tags.suggested.nameLabel')}
                            value={rawName}
                            maxLength={SUGGEST_NAME_MAX}
                            autoComplete="off"
                            spellCheck={false}
                            aria-invalid={problem ? 'true' : undefined}
                            aria-describedby={describedBy || undefined}
                            onChange={(e) =>
                              setEditedNames((prev) => ({ ...prev, [group.key]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.nativeEvent.isComposing && problem === null) {
                                e.preventDefault()
                                handleTagDecision(group, 'keep', rawName.trim())
                              }
                            }}
                          />
                          <div className="suggest-notes">
                            <div className="inline-error">
                              {problem && (
                                <p className="error-text" id="suggest-problem" role="alert">
                                  <Icon name="alert" />
                                  {problem}
                                </p>
                              )}
                            </div>
                            {showCounter && (
                              <p className="suggest-length muted" id="suggest-length">
                                {t('tags.suggested.charCount', {
                                  count: formatNumber(rawName.length),
                                  max: formatNumber(SUGGEST_NAME_MAX),
                                })}
                              </p>
                            )}
                          </div>
                        </div>
                        <ul className="suggest-rows suggest-files" aria-label={tp('common.fileCount', metas.length)}>
                          {shown.map((file) => (
                            <li key={file.id} data-points-to={file.id}>
                              <FileIcon meta={file} />
                              <span className="suggest-name" title={file.name}>
                                {file.name}
                              </span>
                            </li>
                          ))}
                        </ul>
                        {rest > 0 && (
                          <button
                            type="button"
                            className="link suggest-more"
                            data-suggest-act="expand"
                            onClick={() => {
                              setExpandedKeys((prev) => {
                                const next = new Set(prev)
                                next.add(group.key)
                                return next
                              })
                              requestAnimationFrame(() => {
                                panelRef.current?.querySelector<HTMLInputElement>('#suggest-tag-name')?.focus({
                                  preventScroll: true,
                                })
                              })
                            }}
                          >
                            {tp('tags.suggested.more', rest)}
                          </button>
                        )}
                        <div className="suggest-acts">
                          <button
                            type="button"
                            className="btn small ghost"
                            data-suggest-act="dismiss"
                            onClick={() => handleTagDecision(group, 'dismiss')}
                          >
                            {t('common.dismiss')}
                          </button>
                          <button
                            type="button"
                            className="btn small primary"
                            data-suggest-act="keep"
                            disabled={problem !== null}
                            onClick={() => handleTagDecision(group, 'keep', rawName.trim())}
                          >
                            {t('tags.suggested.keep')}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {isFiles && mode.moves.length > 0 && (
          <footer className="suggest-foot">
            <button
              type="button"
              className="btn primary"
              data-suggest-act="move"
              disabled={mode.busy || pickedMoves.length === 0}
              onClick={() => mode.onApplyMoves(pickedMoves)}
            >
              {pickedMoves.length > 0
                ? tp('search.moveSelectedFiles', pickedMoves.length)
                : t('search.moveFilesEmpty')}
            </button>
          </footer>
        )}
      </section>
    </>
  )
})
