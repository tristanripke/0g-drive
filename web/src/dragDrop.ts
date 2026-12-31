// Internal drag-and-drop move for files, selections, and folders.
// Uses a custom MIME type plus module-scoped active state (DataTransfer.getData
// is restricted during dragover) and an external store so hover only re-renders
// the active target and dragged items.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type DragEvent as ReactDragEvent,
} from 'react'
import { ICON_PATHS } from './icons'

export const INTERNAL_DRAG_MIME = 'application/x-0gdrive-items'

const DRAG_EXCLUDED_SELECTOR =
  '.item-check, .row-actions, .menu-anchor, .action-menu, .more-btn, .acts, .tile-acts, .kebab, .menu, .result-folder, .link.in-text, input, [role="menu"], [role="menuitem"]'

const CANCEL_CLICK_SUPPRESS_MS = 250

export interface DraggedFileItem {
  id: string
  name: string
  folder: string
}

export type InternalDragPayload =
  | {
      kind: 'files'
      items: DraggedFileItem[]
      label: string
    }
  | {
      kind: 'folder'
      path: string
      label: string
    }

export interface DropTargetHandlers {
  onDragEnter: (e: ReactDragEvent) => void
  onDragOver: (e: ReactDragEvent) => void
  onDragLeave: (e: ReactDragEvent) => void
  onDrop: (e: ReactDragEvent) => void
}

interface DragStoreSnapshot {
  activeDrag: InternalDragPayload | null
  draggedFileIds: Set<string> | null
  dropTargetKey: string | null
}

export interface InternalDragController {
  canDrag: boolean
  startDrag: (e: ReactDragEvent, payload: InternalDragPayload, badgeText: string) => void
  endDrag: () => void
  getDropHandlers: (targetKey: string, destPath: string) => DropTargetHandlers
  wasDragJustCancelled: () => boolean
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => DragStoreSnapshot
}

const NOOP_UNSUB = () => undefined
const EMPTY_SNAPSHOT: DragStoreSnapshot = {
  activeDrag: null,
  draggedFileIds: null,
  dropTargetKey: null,
}

/** Narrow reactive subscription: re-renders ONLY when this targetKey enters or leaves drop hover. */
export function useDropTargetActive(
  dragDrop: InternalDragController | null | undefined,
  targetKey: string | null
): boolean {
  const subscribe = dragDrop?.subscribe ?? (() => NOOP_UNSUB)
  const getSnap = () =>
    targetKey !== null && (dragDrop?.getSnapshot().dropTargetKey ?? null) === targetKey
  return useSyncExternalStore(subscribe, getSnap, () => false)
}

/** Narrow reactive subscription: re-renders ONLY when this specific file enters or leaves drag state. */
export function useIsFileDragging(
  dragDrop: InternalDragController | null | undefined,
  fileId: string
): boolean {
  const subscribe = dragDrop?.subscribe ?? (() => NOOP_UNSUB)
  const getSnap = () => Boolean(dragDrop?.getSnapshot().draggedFileIds?.has(fileId))
  return useSyncExternalStore(subscribe, getSnap, () => false)
}

/** Narrow reactive subscription: re-renders ONLY when this specific folder enters or leaves drag state. */
export function useIsFolderDragging(
  dragDrop: InternalDragController | null | undefined,
  folderPath: string
): boolean {
  const subscribe = dragDrop?.subscribe ?? (() => NOOP_UNSUB)
  const getSnap = () => {
    const active = dragDrop?.getSnapshot().activeDrag
    return active?.kind === 'folder' && active.path === folderPath
  }
  return useSyncExternalStore(subscribe, getSnap, () => false)
}

let activeInternalDrag: InternalDragPayload | null = null

export function getActiveInternalDrag(): InternalDragPayload | null {
  return activeInternalDrag
}

export function setActiveInternalDrag(payload: InternalDragPayload | null): void {
  activeInternalDrag = payload
}

/** True when a drag event belongs to an in-app item drag rather than an external desktop file drop. */
export function isInternalDragEvent(e: { dataTransfer?: DataTransfer | null }): boolean {
  if (activeInternalDrag !== null) return true
  const types = e.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes(INTERNAL_DRAG_MIME)
}

/** True when pointer activation landed on an interactive child control that must not initiate drag. */
export function isDragExcludedTarget(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(DRAG_EXCLUDED_SELECTOR) !== null
}

export function parentFolderPath(path: string): string {
  const slash = path.lastIndexOf('/')
  return slash >= 0 ? path.slice(0, slash) : ''
}

/** Reject drops onto the item's current parent folder, a dragged folder itself, or any descendant. */
export function canDropOnFolder(payload: InternalDragPayload, destPath: string): boolean {
  if (payload.kind === 'folder') {
    if (destPath === payload.path) return false
    if (destPath.startsWith(`${payload.path}/`)) return false
    if (destPath === parentFolderPath(payload.path)) return false
    return true
  }
  if (payload.items.length === 0) return false
  return payload.items.some((item) => item.folder !== destPath)
}

export function readInternalDragPayload(dt: DataTransfer | null | undefined): InternalDragPayload | null {
  if (activeInternalDrag !== null) return activeInternalDrag
  if (!dt) return null
  try {
    const raw = dt.getData(INTERNAL_DRAG_MIME)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<InternalDragPayload>
    if (parsed.kind === 'folder' && typeof parsed.path === 'string' && typeof parsed.label === 'string') {
      return { kind: 'folder', path: parsed.path, label: parsed.label }
    }
    if (
      parsed.kind === 'files' &&
      Array.isArray(parsed.items) &&
      typeof parsed.label === 'string' &&
      parsed.items.every(
        (it) =>
          typeof it === 'object' &&
          it !== null &&
          typeof it.id === 'string' &&
          typeof it.name === 'string' &&
          typeof it.folder === 'string'
      )
    ) {
      return { kind: 'files', items: parsed.items, label: parsed.label }
    }
  } catch {
    return null
  }
  return null
}

const SVG_NS = 'http://www.w3.org/2000/svg'

type DragGhostKind = 'file' | 'folder' | 'multi'

const GHOST_ICON_PATH: Record<DragGhostKind, string> = {
  file: ICON_PATHS.file,
  folder: ICON_PATHS.folder,
  multi: ICON_PATHS.copy,
}

interface ActiveDragGhost {
  el: HTMLDivElement
  width: number
  height: number
  offset: number
  edge: number
  cleanup: () => void
}

let emptyDragCanvas: HTMLCanvasElement | null = null
let activeDragGhost: ActiveDragGhost | null = null

function getEmptyDragCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (!emptyDragCanvas) {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    emptyDragCanvas = canvas
  }
  return emptyDragCanvas
}

function dragGhostKind(payload: InternalDragPayload): DragGhostKind {
  if (payload.kind === 'folder') return 'folder'
  return payload.items.length > 1 ? 'multi' : 'file'
}

function positionDragGhost(ghost: ActiveDragGhost, clientX: number, clientY: number): void {
  if (ghost.el.hidden) {
    ghost.el.hidden = false
  }
  if (ghost.width === 0 || ghost.height === 0) {
    ghost.width = ghost.el.offsetWidth
    ghost.height = ghost.el.offsetHeight
  }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 0
  const vh = typeof window !== 'undefined' ? window.innerHeight : 0
  const maxX = Math.max(0, vw - ghost.width - ghost.edge)
  const minX = Math.min(ghost.edge, maxX)
  const maxY = Math.max(0, vh - ghost.height - ghost.edge)
  const minY = Math.min(ghost.edge, maxY)
  const x = Math.round(Math.min(Math.max(minX, clientX + ghost.offset), maxX))
  const y = Math.round(Math.min(Math.max(minY, clientY + ghost.offset), maxY))
  ghost.el.style.setProperty('--drag-x', `${x}px`)
  ghost.el.style.setProperty('--drag-y', `${y}px`)
}

function removeDragGhost(): void {
  if (!activeDragGhost) return
  const current = activeDragGhost
  activeDragGhost = null
  current.cleanup()
}

function createGhostIcon(kind: DragGhostKind): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'drag-ghost-ico')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(SVG_NS, 'path')
  path.setAttribute('d', GHOST_ICON_PATH[kind])
  svg.append(path)
  return svg
}

function mountDragGhost(e: ReactDragEvent, payload: InternalDragPayload, text: string): void {
  removeDragGhost()
  if (typeof document === 'undefined') return

  const dt = e.dataTransfer
  if (dt && typeof dt.setDragImage === 'function') {
    const canvas = getEmptyDragCanvas()
    if (canvas) {
      try {
        dt.setDragImage(canvas, 0, 0)
      } catch {
        // synthetic DataTransfer without full drag image support
      }
    }
  }

  const kind = dragGhostKind(payload)
  const el = document.createElement('div')
  el.className = 'drag-ghost'
  el.setAttribute('aria-hidden', 'true')
  el.dataset.kind = kind

  const label = document.createElement('span')
  label.className = 'drag-ghost-label'
  label.textContent = text

  el.append(createGhostIcon(kind), label)
  document.body.append(el)

  const cs = getComputedStyle(el)
  const offset = Number.parseFloat(cs.getPropertyValue('--drag-ghost-offset')) || 0
  const edge = Number.parseFloat(cs.getPropertyValue('--drag-ghost-edge')) || 0

  const ghost: ActiveDragGhost = {
    el,
    width: el.offsetWidth,
    height: el.offsetHeight,
    offset,
    edge,
    cleanup: () => {},
  }

  let seedX = e.clientX
  let seedY = e.clientY
  if (seedX === 0 && seedY === 0 && e.currentTarget instanceof Element) {
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width > 0 || rect.height > 0) {
      seedX = rect.left
      seedY = rect.top
    }
  }
  positionDragGhost(ghost, seedX, seedY)

  const onDragOver = (evt: DragEvent) => {
    if (!activeDragGhost) return
    if (evt.clientX || evt.clientY) {
      positionDragGhost(activeDragGhost, evt.clientX, evt.clientY)
    }
  }
  const onDragLeave = (evt: DragEvent) => {
    if (!activeDragGhost) return
    if (!evt.relatedTarget) {
      activeDragGhost.el.hidden = true
    }
  }

  document.addEventListener('dragover', onDragOver, true)
  document.addEventListener('dragleave', onDragLeave, true)

  ghost.cleanup = () => {
    document.removeEventListener('dragover', onDragOver, true)
    document.removeEventListener('dragleave', onDragLeave, true)
    el.remove()
  }

  activeDragGhost = ghost
}

export function useInternalDrag({
  enabled,
  onDropPayload,
}: {
  enabled: boolean
  onDropPayload: (payload: InternalDragPayload, destPath: string) => void
}): InternalDragController {
  const snapshotRef = useRef<DragStoreSnapshot>(EMPTY_SNAPSHOT)
  const listenersRef = useRef(new Set<() => void>())
  const cancelledAtRef = useRef(0)
  const onDropRef = useRef(onDropPayload)
  onDropRef.current = onDropPayload
  const windowCleanupRef = useRef<(() => void) | null>(null)

  const emit = useCallback(() => {
    listenersRef.current.forEach((l) => {
      l()
    })
  }, [])

  const updateSnapshot = useCallback(
    (next: DragStoreSnapshot) => {
      snapshotRef.current = next
      emit()
    },
    [emit]
  )

  const clearTarget = useCallback(
    (onlyKey?: string) => {
      const cur = snapshotRef.current
      if (onlyKey !== undefined && cur.dropTargetKey !== onlyKey) return
      if (cur.dropTargetKey === null) return
      updateSnapshot({ ...cur, dropTargetKey: null })
    },
    [updateSnapshot]
  )

  const setTarget = useCallback(
    (nextKey: string) => {
      const cur = snapshotRef.current
      if (cur.dropTargetKey === nextKey) return
      updateSnapshot({ ...cur, dropTargetKey: nextKey })
    },
    [updateSnapshot]
  )

  const detachWindowListeners = useCallback(() => {
    windowCleanupRef.current?.()
    windowCleanupRef.current = null
  }, [])

  const endDrag = useCallback(() => {
    detachWindowListeners()
    setActiveInternalDrag(null)
    removeDragGhost()
    if (snapshotRef.current !== EMPTY_SNAPSHOT) {
      updateSnapshot(EMPTY_SNAPSHOT)
    }
  }, [detachWindowListeners, updateSnapshot])

  useEffect(() => {
    if (!enabled && activeInternalDrag !== null) {
      endDrag()
    }
  }, [enabled, endDrag])

  useEffect(() => {
    return () => {
      detachWindowListeners()
      setActiveInternalDrag(null)
      removeDragGhost()
    }
  }, [detachWindowListeners])

  const startDrag = useCallback(
    (e: ReactDragEvent, payload: InternalDragPayload, badgeText: string) => {
      if (!enabled) {
        e.preventDefault()
        return
      }
      detachWindowListeners()
      setActiveInternalDrag(payload)
      const draggedFileIds = payload.kind === 'files' ? new Set(payload.items.map((item) => item.id)) : null
      updateSnapshot({ activeDrag: payload, draggedFileIds, dropTargetKey: null })

      const onBlur = () => endDrag()
      const onDragEnd = () => endDrag()
      const onWindowDrop = () => endDrag()
      const onKeyDown = (evt: KeyboardEvent) => {
        if (evt.key !== 'Escape') return
        evt.preventDefault()
        evt.stopImmediatePropagation()
        cancelledAtRef.current = Date.now()
        endDrag()
      }
      window.addEventListener('blur', onBlur)
      window.addEventListener('dragend', onDragEnd)
      window.addEventListener('drop', onWindowDrop)
      window.addEventListener('keydown', onKeyDown, true)
      windowCleanupRef.current = () => {
        window.removeEventListener('blur', onBlur)
        window.removeEventListener('dragend', onDragEnd)
        window.removeEventListener('drop', onWindowDrop)
        window.removeEventListener('keydown', onKeyDown, true)
      }

      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        try {
          e.dataTransfer.setData(INTERNAL_DRAG_MIME, JSON.stringify(payload))
        } catch {
          // ignore read-only synthetic DataTransfer
        }
      }
      mountDragGhost(e, payload, badgeText)
    },
    [enabled, detachWindowListeners, updateSnapshot, endDrag]
  )

  const getDropHandlers = useCallback(
    (targetKey: string, destPath: string): DropTargetHandlers => ({
      onDragEnter: (e) => {
        if (!enabled || !isInternalDragEvent(e)) return
        const payload = readInternalDragPayload(e.dataTransfer)
        if (!payload || !canDropOnFolder(payload, destPath)) {
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
          clearTarget(targetKey)
          return
        }
        e.preventDefault()
        e.stopPropagation()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        setTarget(targetKey)
      },
      onDragOver: (e) => {
        if (!enabled || !isInternalDragEvent(e)) return
        const payload = readInternalDragPayload(e.dataTransfer)
        if (!payload || !canDropOnFolder(payload, destPath)) {
          if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
          clearTarget(targetKey)
          return
        }
        e.preventDefault()
        e.stopPropagation()
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
        setTarget(targetKey)
      },
      onDragLeave: (e) => {
        if (!isInternalDragEvent(e)) return
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return
        clearTarget(targetKey)
      },
      onDrop: (e) => {
        if (!isInternalDragEvent(e)) return
        e.preventDefault()
        e.stopPropagation()
        const payload = readInternalDragPayload(e.dataTransfer)
        endDrag()
        if (!enabled || !payload || !canDropOnFolder(payload, destPath)) return
        onDropRef.current(payload, destPath)
      },
    }),
    [enabled, clearTarget, setTarget, endDrag]
  )

  const wasDragJustCancelled = useCallback(
    () => Date.now() - cancelledAtRef.current < CANCEL_CLICK_SUPPRESS_MS,
    []
  )

  const subscribe = useCallback((listener: () => void) => {
    listenersRef.current.add(listener)
    return () => {
      listenersRef.current.delete(listener)
    }
  }, [])

  const getSnapshot = useCallback(() => snapshotRef.current, [])

  return useMemo(
    () => ({
      canDrag: enabled,
      startDrag,
      endDrag,
      getDropHandlers,
      wasDragJustCancelled,
      subscribe,
      getSnapshot,
    }),
    [enabled, startDrag, endDrag, getDropHandlers, wasDragJustCancelled, subscribe, getSnapshot]
  )
}
