// Multi-file selection state (click, Shift+Click range, Ctrl/Cmd+Click toggle)
// shared across list, grid, search results, and tags views.

import { useCallback, useMemo, useState } from 'react'

export interface SelectionModifiers {
  shiftKey: boolean
  ctrlOrMetaKey: boolean
  /** Plain desktop pointer click on a row or tile surface replaces selection with this single file. */
  replace?: boolean
}

export interface SelectionRowContext {
  /** Unique visual row key (for views like Tags where one file appears in multiple groups). */
  key: string
  /** Visual row keys matching `orderedIds` position-for-position. */
  orderedKeys: string[]
  /** Index of the clicked row within `orderedIds` / `orderedKeys`. */
  index: number
}

export type SelectFileHandler = (
  id: string,
  orderedIds: string[],
  modifiers: SelectionModifiers,
  row?: SelectionRowContext
) => void

export interface SelectionAnchor {
  id: string
  key: string
}

export interface FileSelectionState {
  ids: string[]
  anchor: SelectionAnchor | null
}

const ACTION_EXCLUDED_SELECTOR =
  '.item-check, .row-actions, .menu-anchor, .action-menu, .more-btn, .acts, .tile-acts, .kebab, .menu, .result-folder, .link.in-text'

const EXCLUDED_SELECTOR = `${ACTION_EXCLUDED_SELECTOR}, .folder-row, .folder-tile`

export function modifiersFromEvent(e: {
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}): SelectionModifiers {
  return {
    shiftKey: e.shiftKey,
    ctrlOrMetaKey: e.ctrlKey || e.metaKey,
  }
}

export function hasSelectionModifier(e: {
  shiftKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}): boolean {
  return e.shiftKey || e.ctrlKey || e.metaKey
}

/** True when the event target is a row action, menu, checkbox wrapper, inline link, or folder control. */
export function isSelectionExcludedTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(EXCLUDED_SELECTOR) !== null
}

/** True when the event target is an interactive action control or inline link inside a folder row or tile. */
export function isFolderActionExcludedTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(ACTION_EXCLUDED_SELECTOR) !== null
}

/** True when the current pointer activation came from a touch screen rather than a fine desktop pointer. */
export function isTouchInteraction(lastPointerType: string | null): boolean {
  if (lastPointerType === 'touch') return true
  if (lastPointerType === 'mouse' || lastPointerType === 'pen') return false
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  )
}

/** Compute the next selection and anchor for a file click in the current visual order. */
export function applyFileSelection(
  prev: FileSelectionState,
  id: string,
  orderedIds: string[],
  modifiers: SelectionModifiers,
  row?: SelectionRowContext
): FileSelectionState {
  const clickedKey = row ? row.key : id

  if (!modifiers.shiftKey) {
    if (modifiers.replace && !modifiers.ctrlOrMetaKey) {
      if (prev.ids.length === 1 && prev.ids[0] === id && prev.anchor?.key === clickedKey) {
        return prev
      }
      return {
        ids: [id],
        anchor: { id, key: clickedKey },
      }
    }
    const exists = prev.ids.includes(id)
    const nextIds = exists ? prev.ids.filter((x) => x !== id) : [...prev.ids, id]
    return {
      ids: nextIds,
      anchor: nextIds.length === 0 ? null : { id, key: clickedKey },
    }
  }

  const keys = row ? row.orderedKeys : orderedIds
  const clickedIdx = row ? row.index : orderedIds.indexOf(id)
  let anchorIdx = -1
  if (prev.anchor !== null) {
    anchorIdx = keys.indexOf(prev.anchor.key)
    if (anchorIdx === -1 && !row) {
      anchorIdx = orderedIds.indexOf(prev.anchor.id)
    }
  }

  if (anchorIdx >= 0 && clickedIdx >= 0) {
    const start = Math.min(anchorIdx, clickedIdx)
    const end = Math.max(anchorIdx, clickedIdx)
    const rangeIds: string[] = []
    const seen = new Set<string>()
    for (let i = start; i <= end; i++) {
      const itemId = orderedIds[i]
      if (!seen.has(itemId)) {
        seen.add(itemId)
        rangeIds.push(itemId)
      }
    }
    if (modifiers.ctrlOrMetaKey) {
      const existing = new Set(prev.ids)
      const nextIds = [...prev.ids, ...rangeIds.filter((itemId) => !existing.has(itemId))]
      return { ids: nextIds, anchor: prev.anchor }
    }
    return { ids: rangeIds, anchor: prev.anchor }
  }

  const nextIds = modifiers.ctrlOrMetaKey
    ? prev.ids.includes(id)
      ? prev.ids
      : [...prev.ids, id]
    : [id]
  return { ids: nextIds, anchor: { id, key: clickedKey } }
}

export function useFileSelection() {
  const [state, setState] = useState<FileSelectionState>({ ids: [], anchor: null })

  const selectFile = useCallback<SelectFileHandler>((id, orderedIds, modifiers, row) => {
    setState((prev) => applyFileSelection(prev, id, orderedIds, modifiers, row))
  }, [])

  const clearSelection = useCallback(() => {
    setState((prev) => (prev.ids.length === 0 && prev.anchor === null ? prev : { ids: [], anchor: null }))
  }, [])

  const toggleAllSelection = useCallback((allIds: string[]) => {
    setState((prev) => {
      if (allIds.length > 0 && prev.ids.length === allIds.length) {
        return { ids: [], anchor: null }
      }
      return { ids: [...allIds], anchor: null }
    })
  }, [])

  const pruneSelection = useCallback((validIds: ReadonlySet<string>) => {
    setState((prev) => {
      const nextIds = prev.ids.filter((id) => validIds.has(id))
      const nextAnchor =
        nextIds.length > 0 && prev.anchor && validIds.has(prev.anchor.id) ? prev.anchor : null
      if (nextIds.length === prev.ids.length && nextAnchor === prev.anchor) return prev
      return { ids: nextIds, anchor: nextAnchor }
    })
  }, [])

  const selectedSet = useMemo<ReadonlySet<string>>(() => new Set(state.ids), [state.ids])

  return {
    selectedIds: state.ids,
    selectedSet,
    selectFile,
    clearSelection,
    toggleAllSelection,
    pruneSelection,
  }
}
