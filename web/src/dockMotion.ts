// FLIP motion for bottom-dock siblings (.selection-bar and .toast-stack) when the
// upload drawer appears, closes, expands, or collapses. Mirrors dock-motion.js:
// moves in 220 ms (--drawer-motion / --drawer-ease) and skips motion under
// prefers-reduced-motion or when a side panel opens/closes.

const MOVING_SELECTORS = ['.dock-parts > .selection-bar', '.dock-parts > .toast-stack'] as const

export type TrayLayoutState = 'none' | 'collapsed' | 'open'

interface Point {
  x: number
  y: number
}

export interface DockSnapshot {
  trayState: TrayLayoutState
  sidePanel: string
  positions: (Point | null)[]
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export function drawerMotionTiming(element: HTMLElement): KeyframeAnimationOptions {
  const style = getComputedStyle(element)
  const rawDur = Number.parseFloat(style.getPropertyValue('--drawer-motion'))
  const duration = Number.isFinite(rawDur) && rawDur > 0 ? rawDur * 1000 : 220
  const easing = style.getPropertyValue('--drawer-ease').trim() || 'cubic-bezier(0.2, 0, 0, 1)'
  return { duration, easing }
}

function placeOf(part: Element | null): Point | null {
  if (!(part instanceof HTMLElement) || part.offsetHeight <= 0) return null
  const parent = part.offsetParent
  if (!(parent instanceof HTMLElement)) return null
  const dock = parent.getBoundingClientRect()
  return {
    x: dock.left + part.offsetLeft + part.offsetWidth / 2,
    y: dock.top + part.offsetTop + part.offsetHeight,
  }
}

export function trayStateOf(root: ParentNode | null): TrayLayoutState {
  const tray = root?.querySelector('.bottom-dock .upload-drawer')
  if (!tray) return 'none'
  return tray.classList.contains('open') ? 'open' : 'collapsed'
}

export function captureDockSnapshot(root: ParentNode | null, sidePanel: string): DockSnapshot {
  return {
    trayState: trayStateOf(root),
    sidePanel,
    positions: MOVING_SELECTORS.map((sel) => placeOf(root?.querySelector(sel) ?? null)),
  }
}

export function animateDockFromSnapshot(
  root: ParentNode | null,
  before: DockSnapshot | null,
  sidePanel: string
): void {
  if (!root || !before || prefersReducedMotion()) return
  if (before.sidePanel !== sidePanel) return
  if (before.trayState === trayStateOf(root)) return
  MOVING_SELECTORS.forEach((selector, index) => {
    const part = root.querySelector(selector)
    const from = before.positions[index]
    const to = placeOf(part)
    if (!(part instanceof HTMLElement) || !from || !to) return
    if (Math.abs(from.x - to.x) < 0.5 && Math.abs(from.y - to.y) < 0.5) return
    if (typeof part.animate !== 'function') return
    part.animate({ translate: [`${from.x - to.x}px ${from.y - to.y}px`, '0 0'] }, drawerMotionTiming(part))
  })
}
