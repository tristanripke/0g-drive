import { useCallback, useEffect, useRef, type RefObject } from 'react'

export const SHEET_DRAG_SLOP = 4
export const SHEET_CLOSE_DISTANCE = 100
export const SHEET_CLOSE_SHARE = 1 / 3
export const SHEET_FLICK_SPEED = 0.5
export const SHEET_FLICK_DISTANCE = 24
export const SHEET_SPEED_WINDOW_MS = 100

export type ExternalDragPhase = 'start' | 'move' | 'end' | 'cancel'

export interface ExternalDragMessage {
  phase: ExternalDragPhase
  dy: number
  t: number
}

const EXTERNAL_DRAG_PHASES = new Set<string>(['start', 'move', 'end', 'cancel'])

export function parseSheetDragMessage(raw: unknown): ExternalDragMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const m = raw as Record<string, unknown>
  if (m.type !== '0ga:drag') return null
  if (typeof m.phase !== 'string' || !EXTERNAL_DRAG_PHASES.has(m.phase)) return null
  if (typeof m.dy !== 'number' || !Number.isFinite(m.dy) || Math.abs(m.dy) > 10000) return null
  if (typeof m.t !== 'number' || !Number.isFinite(m.t) || m.t < 0) return null
  return { phase: m.phase as ExternalDragPhase, dy: m.dy, t: m.t }
}

const GRAB = ':scope > .sheet-grab'
const FIELDS =
  'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"], [contenteditable=""]'

export interface DragMark {
  y: number
  time: number
}

export function sheetDragDecision(dx: number, dy: number): 'wait' | 'claim' | 'reject' {
  const across = Math.abs(dx)
  if (Math.hypot(across, dy) < SHEET_DRAG_SLOP) return 'wait'
  return dy > across ? 'claim' : 'reject'
}

export function sheetDragSpeed(marks: readonly DragMark[], time: number): number {
  const recent = marks.filter((mark) => time - mark.time <= SHEET_SPEED_WINDOW_MS)
  if (recent.length < 2) return 0
  const first = recent[0]
  const last = recent[recent.length - 1]
  return (last.y - first.y) / Math.max(1, time - first.time)
}

export function shouldCloseSheet({
  distance,
  height,
  speed,
}: {
  distance: number
  height: number
  speed: number
}): boolean {
  return (
    distance >= Math.min(SHEET_CLOSE_DISTANCE, height * SHEET_CLOSE_SHARE) ||
    (distance >= SHEET_FLICK_DISTANCE && speed >= SHEET_FLICK_SPEED)
  )
}

export function sheetScrimShown(offset: number, height: number): number {
  if (height <= 0) return 1
  return Math.max(0, Math.min(1, 1 - offset / height))
}

export function isScrollableY(
  box: { scrollHeight: number; clientHeight: number },
  overflowY: string
): boolean {
  return /auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight
}

export function scrollRoomAbove(
  box: { scrollHeight: number; clientHeight: number; scrollTop: number },
  flexDirection: string
): number {
  return flexDirection === 'column-reverse'
    ? box.scrollHeight - box.clientHeight + box.scrollTop
    : box.scrollTop
}

function isShown(element: Element | null): boolean {
  return element !== null && element.getClientRects().length > 0
}

function isScrolledDown(target: EventTarget | null, sheet: HTMLElement): boolean {
  for (let box = target instanceof Element ? target : null; box && sheet.contains(box); box = box.parentElement) {
    const style = getComputedStyle(box)
    if (isScrollableY(box, style.overflowY) && scrollRoomAbove(box, style.flexDirection) >= 1) return true
  }
  return false
}

function swallowNextClick(): void {
  const swallow = (event: MouseEvent) => {
    if (!event.isTrusted) return
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', swallow, true)
  requestAnimationFrame(() => window.removeEventListener('click', swallow, true))
}

interface ActiveDrag {
  sheet: HTMLElement
  scrim: HTMLElement | null
  bridged: boolean
  x: number
  y: number
  origin: number | null
  height: number
  marks: DragMark[]
}

function placeDrag(drag: ActiveDrag, offset: number): void {
  drag.sheet.style.setProperty('--sheet-y', `${offset}px`)
  drag.scrim?.style.setProperty('--sheet-shown', String(sheetScrimShown(offset, drag.height)))
}

function clearDrag(sheet: HTMLElement, scrim: HTMLElement | null): void {
  sheet.classList.remove('sheet-armed', 'sheet-moving', 'sheet-bridged', 'is-released')
  scrim?.classList.remove('scrim-moving', 'is-released')
  sheet.style.removeProperty('--sheet-y')
  scrim?.style.removeProperty('--sheet-shown')
  if (!isShown(sheet)) {
    sheet.classList.remove('is-settled')
    scrim?.classList.remove('is-settled')
  }
}

export function useSheetDrag(
  sheetRef: RefObject<HTMLElement | null>,
  options: {
    scrimRef?: RefObject<HTMLElement | null>
    active?: boolean
    onClose: () => void
  }
): (msg: ExternalDragMessage) => void {
  const { scrimRef, active = true, onClose } = options
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const externalRef = useRef<((msg: ExternalDragMessage) => void) | null>(null)

  useEffect(() => {
    const sheet = sheetRef.current
    if (!active || !sheet) {
      externalRef.current = null
      return
    }

    let drag: ActiveDrag | null = null
    let closing = false
    let disposed = false
    let lastScrim: HTMLElement | null = null

    const resolveScrim = (): HTMLElement | null =>
      scrimRef?.current ?? sheet.closest<HTMLElement>('.modal-backdrop, .sheet-backdrop')

    const el = sheet

    function begin(target: EventTarget | null, x: number, y: number, time: number): void {
      drag = null
      if (closing || !(target instanceof Element)) return
      if (!el.contains(target) || !isShown(el.querySelector(GRAB))) return
      if (target.closest(FIELDS) || isScrolledDown(target, el)) return
      const scrim = resolveScrim()
      lastScrim = scrim
      drag = {
        sheet: el,
        scrim,
        bridged: false,
        x,
        y,
        origin: null,
        height: el.offsetHeight,
        marks: [{ y, time }],
      }
    }

    function claim(x: number, y: number): boolean {
      if (!drag) return false
      const decision = sheetDragDecision(x - drag.x, y - drag.y)
      if (decision === 'wait') return false
      if (decision === 'reject') {
        drag.sheet.classList.remove('sheet-armed')
        drag = null
        return false
      }
      const { sheet: el, scrim } = drag
      drag.origin = y - new DOMMatrix(getComputedStyle(el).transform).m42
      el.classList.remove('is-released')
      el.classList.add('is-settled', 'sheet-moving')
      scrim?.classList.remove('is-released')
      scrim?.classList.add('is-settled', 'scrim-moving')
      if (getSelection()?.type === 'Range') getSelection()?.empty()
      return true
    }

    function move(x: number, y: number, time: number): boolean {
      if (drag && !drag.sheet.isConnected) drag = null
      if (!drag || drag.bridged || (drag.origin === null && !claim(x, y)) || drag.origin === null) return false
      drag.marks.push({ y, time })
      placeDrag(drag, Math.max(0, y - drag.origin))
      return true
    }

    async function release(moved: ActiveDrag, closes: boolean): Promise<void> {
      closing = closes
      moved.sheet.classList.add('is-released')
      moved.scrim?.classList.add('is-released')
      placeDrag(moved, closes ? moved.height : 0)
      const parts = moved.scrim ? [moved.sheet, moved.scrim] : [moved.sheet]
      await Promise.allSettled(
        parts.flatMap((part) => part.getAnimations()).map((animation) => animation.finished)
      )
      if (disposed || !moved.sheet.classList.contains('is-released')) return
      closing = false
      if (closes) {
        onCloseRef.current()
        if (!moved.sheet.isConnected || !isShown(moved.sheet)) {
          clearDrag(moved.sheet, moved.scrim)
        } else {
          // If onClose did not dismiss the sheet, restore it on the next frame.
          requestAnimationFrame(() => {
            if (!disposed && moved.sheet.isConnected && isShown(moved.sheet)) {
              clearDrag(moved.sheet, moved.scrim)
            }
          })
        }
      } else {
        clearDrag(moved.sheet, moved.scrim)
      }
    }

    function end(time: number): void {
      const moved = drag
      drag = null
      el.classList.remove('sheet-armed')
      if (!moved || moved.origin === null) return
      if (!moved.bridged) swallowNextClick()
      const last = moved.marks[moved.marks.length - 1]
      const distance = moved.bridged ? Math.max(0, last.y - moved.origin) : last.y - moved.y
      const endTime = moved.bridged ? last.time : time
      void release(
        moved,
        shouldCloseSheet({
          distance,
          height: moved.height,
          speed: sheetDragSpeed(moved.marks, endTime),
        })
      )
    }

    function cancel(allowBridged = false): void {
      if (drag?.bridged && !allowBridged) return
      const moved = drag
      drag = null
      el.classList.remove('sheet-armed')
      if (moved && moved.origin !== null) void release(moved, false)
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        cancel()
        return
      }
      const touch = event.touches[0]
      if (touch) begin(event.target, touch.clientX, touch.clientY, event.timeStamp)
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!drag) return
      if (!event.cancelable) {
        cancel()
        return
      }
      const touch = event.touches[0]
      if (touch && move(touch.clientX, touch.clientY, event.timeStamp)) {
        event.preventDefault()
      }
    }

    const onTouchEnd = (event: TouchEvent) => end(event.timeStamp)
    const onTouchCancel = () => cancel()

    const byTouch = (event: PointerEvent) => event.pointerType === 'touch'

    const onPointerDown = (event: PointerEvent) => {
      if (byTouch(event) || event.button !== 0) return
      begin(event.target, event.clientX, event.clientY, event.timeStamp)
      if (!drag) return
      // Keep an embedded cross-origin iframe (Assistant) from swallowing pointermove
      // before the 4 px drag slop is crossed, without retargeting clicks on buttons.
      el.classList.add('sheet-armed')
      if (event.target instanceof Element && event.target.closest('.sheet-grab')) {
        try {
          el.setPointerCapture(event.pointerId)
        } catch {
          // Synthetic pointer events in automated tests may not have an active pointerId.
        }
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (byTouch(event) || !move(event.clientX, event.clientY, event.timeStamp)) return
      event.preventDefault()
      try {
        if (!drag?.sheet.hasPointerCapture(event.pointerId)) {
          drag?.sheet.setPointerCapture(event.pointerId)
        }
      } catch {
        // Synthetic pointer events in automated tests may not have an active pointerId.
      }
    }

    const onPointerUp = (event: PointerEvent) => {
      if (!byTouch(event)) end(event.timeStamp)
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (!byTouch(event)) cancel()
    }

    const onDragStart = (event: DragEvent) => {
      if (!drag) return
      event.preventDefault()
      event.stopPropagation()
    }

    externalRef.current = (msg: ExternalDragMessage) => {
      if (msg.phase === 'start') {
        if (closing || !el.isConnected || !isShown(el.querySelector(GRAB))) return
        const scrim = resolveScrim()
        lastScrim = scrim
        const origin = -new DOMMatrix(getComputedStyle(el).transform).m42
        drag = {
          sheet: el,
          scrim,
          bridged: true,
          x: 0,
          y: 0,
          origin,
          height: el.offsetHeight,
          marks: [{ y: 0, time: msg.t }],
        }
        el.classList.remove('is-released')
        el.classList.add('is-settled', 'sheet-moving', 'sheet-bridged')
        scrim?.classList.remove('is-released')
        scrim?.classList.add('is-settled', 'scrim-moving')
        if (msg.dy !== 0) {
          drag.marks.push({ y: msg.dy, time: msg.t })
          placeDrag(drag, Math.max(0, msg.dy - origin))
        }
        return
      }
      if (msg.phase === 'move') {
        if (!drag?.bridged || !drag.sheet.isConnected || drag.origin === null) return
        drag.marks.push({ y: msg.dy, time: msg.t })
        placeDrag(drag, Math.max(0, msg.dy - drag.origin))
        return
      }
      if (msg.phase === 'end') {
        if (!drag?.bridged) return
        const moved = drag
        drag = null
        if (moved.origin === null) return
        moved.marks.push({ y: msg.dy, time: msg.t })
        const distance = Math.max(0, msg.dy - moved.origin)
        void release(
          moved,
          shouldCloseSheet({
            distance,
            height: moved.height,
            speed: sheetDragSpeed(moved.marks, msg.t),
          })
        )
        return
      }
      cancel(true)
    }

    sheet.addEventListener('touchstart', onTouchStart, { passive: true })
    sheet.addEventListener('touchmove', onTouchMove, { passive: false })
    sheet.addEventListener('touchend', onTouchEnd)
    sheet.addEventListener('touchcancel', onTouchCancel)
    sheet.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    sheet.addEventListener('dragstart', onDragStart, true)

    return () => {
      disposed = true
      externalRef.current = null
      sheet.removeEventListener('touchstart', onTouchStart)
      sheet.removeEventListener('touchmove', onTouchMove)
      sheet.removeEventListener('touchend', onTouchEnd)
      sheet.removeEventListener('touchcancel', onTouchCancel)
      sheet.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      sheet.removeEventListener('dragstart', onDragStart, true)
      clearDrag(sheet, lastScrim ?? resolveScrim())
    }
  }, [sheetRef, scrimRef, active])

  return useCallback((msg: ExternalDragMessage) => {
    externalRef.current?.(msg)
  }, [])
}
