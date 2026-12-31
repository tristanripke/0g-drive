// The keys of every menu (the WAI-ARIA menu pattern), for the drive and for the assistant. Plain
// DOM, no React: the assistant is a separate app with its own React.
//
// ArrowDown and ArrowUp move and wrap at the ends, Home and End go to the ends, a letter moves to
// the next item that starts with it. Escape closes the menu and Tab closes it and moves on: the
// caller puts the focus back on the menu's button for both. An item that is disabled, or
// aria-disabled, or hidden by the window width takes no focus.

interface MenuKeyEvent {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  preventDefault(): void
}

export type MenuKeyOutcome = 'close' | 'leave' | 'handled' | 'ignored'

const usable = (item: HTMLElement) =>
  item.getClientRects().length > 0 && !item.matches(':disabled') && item.getAttribute('aria-disabled') !== 'true'

export const menuItems = (menu: HTMLElement | null): HTMLElement[] =>
  [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].filter(usable)

export function focusMenuItem(menu: HTMLElement | null, which: 'first' | 'last') {
  const items = menuItems(menu)
  items[which === 'first' ? 0 : items.length - 1]?.focus()
}

// the key that opens a menu from its button on the first or the last item; Enter and Space reach
// a button as a click, which opens on the first item
export function menuOpener(e: MenuKeyEvent): 'first' | 'last' | null {
  if (e.key === 'ArrowDown') return 'first'
  if (e.key === 'ArrowUp') return 'last'
  return null
}

const TYPEAHEAD_MS = 600
let menuTyped = ''
let menuTypedAt = 0
let menuTypedEl: HTMLElement | null = null

export function resetMenuTypeAhead() {
  menuTyped = ''
  menuTypedAt = 0
  menuTypedEl = null
}

const typedKey = (e: MenuKeyEvent) =>
  e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey ? e.key.toLocaleLowerCase() : ''

function matchTypeAhead(menu: HTMLElement, items: HTMLElement[], at: number, key: string): HTMLElement | null {
  const now = Date.now()
  if (menuTypedEl !== menu || now - menuTypedAt > TYPEAHEAD_MS) menuTyped = ''
  if (key === ' ' && !menuTyped) return null
  menuTypedEl = menu
  menuTypedAt = now
  menuTyped += key
  const textOf = (item: HTMLElement) => (item.textContent ?? '').trim().toLocaleLowerCase()
  const start = at + (menuTyped.length === 1 ? 1 : 0)
  const ordered = [...items.slice(start), ...items.slice(0, start)]
  const hit = ordered.find((item) => textOf(item).startsWith(menuTyped))
  if (hit) return hit
  if (menuTyped.length > 1 && key !== ' ') {
    menuTyped = key
    const singleStart = at + 1
    return [...items.slice(singleStart), ...items.slice(0, singleStart)].find((item) => textOf(item).startsWith(key)) ?? null
  }
  return null
}

const MOVE_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End'])

export function menuKey(e: MenuKeyEvent, menu: HTMLElement | null): MenuKeyOutcome {
  if (e.key === 'Escape') {
    resetMenuTypeAhead()
    e.preventDefault()
    return 'close'
  }
  if (e.key === 'Tab') {
    resetMenuTypeAhead()
    return 'leave'
  }
  const isMove = MOVE_KEYS.has(e.key)
  const key = isMove ? '' : typedKey(e)
  if (!isMove && (!key || !menu)) return 'ignored'
  const items = menuItems(menu)
  if (items.length === 0) return 'ignored'
  const at = items.indexOf(document.activeElement as HTMLElement)
  if (isMove) {
    const next =
      e.key === 'ArrowDown'
        ? (at + 1) % items.length
        : e.key === 'ArrowUp'
          ? at <= 0
            ? items.length - 1
            : at - 1
          : e.key === 'Home'
            ? 0
            : items.length - 1
    e.preventDefault()
    items[next].focus()
    return 'handled'
  }
  if (!menu) return 'ignored'
  const hit = matchTypeAhead(menu, items, at, key)
  if (key === ' ' && !hit) return 'ignored'
  e.preventDefault()
  hit?.focus()
  return 'handled'
}
