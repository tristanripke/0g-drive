// Focus rescue when the focused control is removed, hidden, or made inert
// (folder open, breadcrumb navigation, selection bar dismissal, or responsive move).
// Order: data-focus-fallback, data-focus-place on navigation, last toggled
// selection checkbox, recreated control, row at the same index, list start, place.

import { useEffect, useRef } from 'react'

const ROWS = 'tr, .tile, .folder-tile'
const NAMES = '.fname-btn, .folder-open, .tile-media'
const HOLDERS = '[data-file-id], [data-folder-path]'
// the drive's actions are a region of their own: they move between the bar and the end of the list
const REGIONS = '.drive-actions, .sidebar, .header, .action-bar, .files-pane, .selection-bar, .upload-drawer, .toast-stack, .assist-panel, main'
const FOCUSABLE = 'a[href], button, input, select, textarea, summary, iframe, [tabindex]'
const DIALOGS = '[role="dialog"], [role="alertdialog"], .modal-backdrop'
const PLACE = '[data-focus-place]'
const SELECTION_BAR = '.selection-bar'
const ROW_BOX = 'input[type="checkbox"][data-file-id]'
const ALL_BOX = 'input[type="checkbox"][data-select-all]'

interface Lost {
  el: HTMLElement
  place: string
  id: string
  name: string
  kind: string
  region: string
  holder: string
  dialog: Element | null
  selecting: boolean
  fallback: string | null
  row: { list: Element; index: number; kind: string } | null
}

// the checkbox that the user toggled last: a row's file id, or null for Select all
interface Toggled {
  fileId: string | null
  place: string
}

const usable = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLElement &&
  el.isConnected &&
  el.getClientRects().length > 0 &&
  el.checkVisibility({ visibilityProperty: true }) &&
  !el.closest('[inert]') &&
  !el.matches(':disabled')

const nameOf = (el: Element) => (el.getAttribute('aria-label') || el.textContent || '').trim()
const kindOf = (el: Element) => [el.tagName, el.getAttribute('type') ?? '', el.getAttribute('role') ?? '', el.classList[0] ?? ''].join(' ')
const regionOf = (el: Element) => {
  const region = el.closest(REGIONS)
  return region ? `${region.tagName} ${region.classList[0] ?? ''}` : ''
}
const holderOf = (el: Element) => {
  const holder = el.closest<HTMLElement>(HOLDERS)
  return holder ? `${holder.dataset.fileId ?? ''}|${holder.dataset.folderPath ?? ''}` : ''
}
const rowsOf = (list: Element) => [...list.children].filter((child) => child.matches(ROWS) && !child.classList.contains('vlist-spacer'))

// on screen and not covered: the window, a sticky head or a floating bar does not hide its middle
function shown(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  const x = r.left + r.width / 2
  const y = r.top + r.height / 2
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false
  const hit = document.elementFromPoint(x, y)
  return Boolean(hit && (el.contains(hit) || hit.contains(el) || el.closest('label')?.contains(hit)))
}

// focus without a jump of the list: a hidden target comes just into view, at the nearest edge
function take(el: Element | null | undefined): boolean {
  if (!usable(el ?? null)) return false
  const target = el as HTMLElement
  target.focus({ preventScroll: true })
  if (document.activeElement !== target) return false
  if (!shown(target)) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  return true
}

function rowIndexOf(list: Element, rowEl: Element): number {
  if (rowEl instanceof HTMLElement && rowEl.dataset.rowIndex !== undefined) {
    const parsed = Number(rowEl.dataset.rowIndex)
    if (Number.isInteger(parsed) && parsed >= 0) return parsed
  }
  if (rowEl.tagName === 'TR') {
    const idx = (rowEl as HTMLTableRowElement).sectionRowIndex
    if (idx >= 0) return idx
  }
  return rowsOf(list).indexOf(rowEl)
}

function record(el: HTMLElement, place: string): Lost {
  const rowEl = el.closest(ROWS)
  const rawList = rowEl?.parentElement
  const list =
    rawList?.classList.contains('vgrid-pinned')
      ? rawList.parentElement?.querySelector('.grid') ?? rawList
      : rawList?.classList.contains('vlist-pinned-body')
        ? rawList.parentElement?.querySelector('tbody:not(.vlist-spacer-body):not(.vlist-pinned-body)') ?? rawList
        : rawList
  return {
    el,
    place,
    id: el.id,
    name: nameOf(el),
    kind: kindOf(el),
    region: regionOf(el),
    holder: holderOf(el),
    dialog: el.closest(DIALOGS),
    selecting: Boolean(document.querySelector(SELECTION_BAR)),
    fallback: el.closest<HTMLElement>('[data-focus-fallback]')?.dataset.focusFallback ?? null,
    row: rowEl && list ? { list, index: rowIndexOf(list, rowEl), kind: kindOf(el) } : null,
  }
}

function sameControl(lost: Lost): HTMLElement | undefined {
  if (lost.id) {
    const byId = document.getElementById(lost.id)
    if (usable(byId)) return byId
  }
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].find(
    (el) => kindOf(el) === lost.kind && nameOf(el) === lost.name && regionOf(el) === lost.region && holderOf(el) === lost.holder && usable(el)
  )
}

function rowInPlace(lost: Lost): HTMLElement | undefined {
  if (!lost.row?.list.isConnected) return undefined
  const rows = rowsOf(lost.row.list)
  if (rows.length === 0) return undefined
  const targetIdx = lost.row.index
  let row: Element | undefined
  const hasLogicalIndices = rows.some((r) => r instanceof HTMLElement && r.dataset.rowIndex !== undefined)
  if (hasLogicalIndices) {
    let atOrAfter: { el: Element; idx: number } | null = null
    let before: { el: Element; idx: number } | null = null
    for (const candidate of rows) {
      if (!(candidate instanceof HTMLElement) || candidate.dataset.rowIndex === undefined) continue
      const idx = Number(candidate.dataset.rowIndex)
      if (!Number.isInteger(idx) || idx < 0) continue
      if (idx >= targetIdx) {
        if (!atOrAfter || idx < atOrAfter.idx) atOrAfter = { el: candidate, idx }
      } else if (!before || idx > before.idx) {
        before = { el: candidate, idx }
      }
    }
    row = atOrAfter?.el ?? before?.el
  }
  if (!row) row = rows[Math.min(targetIdx, rows.length - 1)]
  if (!row) return undefined
  const controls = [...row.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable)
  return controls.find((el) => kindOf(el) === lost.row?.kind) ?? controls[0]
}

function selectionTarget(toggled: Toggled | null, place: string): boolean {
  if (toggled?.fileId && toggled.place === place) {
    if (take(document.querySelector(`${ROW_BOX}[data-file-id="${CSS.escape(toggled.fileId)}"]`))) return true
  }
  return take([...document.querySelectorAll(ALL_BOX)].find(usable))
}

function rescue(lost: Lost, place: string, toggled: Toggled | null) {
  const moved = lost.place !== place
  if (lost.dialog?.isConnected && !moved) return
  if (lost.fallback && take([...document.querySelectorAll(lost.fallback)].find(usable))) return
  if (moved && take(document.querySelector(PLACE))) return
  if (lost.selecting && !document.querySelector(SELECTION_BAR) && selectionTarget(toggled, place)) return
  if (take(sameControl(lost))) return
  if (take(rowInPlace(lost))) return
  if (take([...document.querySelectorAll(`.files-pane :is(${NAMES})`)].find(usable))) return
  take(document.querySelector(PLACE))
}

const isLost = (active: Element | null) => !active || active === document.body || !usable(active)

// placeKey names the place on screen (view, folder, search). It changes when the user goes to
// another place.
export function useFocusKeeper(placeKey: string) {
  const placeRef = useRef(placeKey)
  placeRef.current = placeKey

  useEffect(() => {
    let last: Lost | null = null
    let toggled: Toggled | null = null
    let frame = 0

    const scheduleCheck = () => {
      if (last && !frame) frame = requestAnimationFrame(check)
    }

    const check = () => {
      frame = 0
      const active = document.activeElement
      if (!isLost(active)) {
        last = record(active as HTMLElement, placeRef.current)
        return
      }
      if (!last) return
      const gone = !usable(last.el) || last.place !== placeRef.current
      if (!gone) return
      const lost = last
      last = null
      rescue(lost, placeRef.current, toggled)
      if (!isLost(document.activeElement)) last = record(document.activeElement as HTMLElement, placeRef.current)
    }

    // the record follows focusin at once; a loss is judged a frame later, when React has run
    // its effects (a dialog gives the focus back in its own effect)
    const onFocusIn = () => {
      const active = document.activeElement
      if (!isLost(active)) last = record(active as HTMLElement, placeRef.current)
      else scheduleCheck()
    }

    const onFocusOut = () => {
      scheduleCheck()
    }

    // only a visibility transition on the focused control or an ancestor can hide it
    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.propertyName !== 'visibility' || !last || frame) return
      const target = e.target instanceof Node ? e.target : null
      if (!target || target === last.el || target.contains(last.el)) scheduleCheck()
    }

    // never flush layout synchronously inside MutationObserver: only schedule a rAF check when
    // a mutation could actually disconnect, disable, hide, or shift the focused control
    const onMutate = (records: MutationRecord[]) => {
      if (!last || frame) return
      const active = document.activeElement
      if (!active || active === document.body || !last.el.isConnected || last.place !== placeRef.current) {
        scheduleCheck()
        return
      }
      const rowList = last.row?.list ?? null
      for (const rec of records) {
        if (rec.type === 'attributes') {
          if (rec.target === last.el || rec.target.contains(last.el)) {
            scheduleCheck()
            return
          }
        } else if (rec.removedNodes.length > 0) {
          if (last.selecting || rec.target === rowList || rec.target.contains(last.el)) {
            scheduleCheck()
            return
          }
        }
      }
    }

    // a checkbox that the user toggles: by a click, a click on its label, Space or Enter; a file row
    // or tile click selects it and counts as a toggle of its checkbox
    const onToggle = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null
      if (!target) return
      const place = placeRef.current
      if (e.type === 'change' || (e instanceof KeyboardEvent && e.key === 'Enter')) {
        if (target.matches(ALL_BOX)) toggled = { fileId: null, place }
        else if (target.matches(ROW_BOX)) toggled = { fileId: (target as HTMLElement).dataset.fileId ?? null, place }
      } else if (e instanceof MouseEvent && e.detail >= 1 && !target.closest('.item-check, .row-actions, .menu-anchor, .action-menu, .more-btn, .result-folder, .link.in-text')) {
        const box = target.closest(ROWS)?.querySelector<HTMLElement>(ROW_BOX)
        if (box) toggled = { fileId: box.dataset.fileId ?? null, place }
      }
    }

    const observer = new MutationObserver(onMutate)
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'disabled', 'hidden', 'inert', 'style'],
    })
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)
    document.addEventListener('transitionend', onTransitionEnd, true)
    document.addEventListener('change', onToggle, true)
    document.addEventListener('keydown', onToggle, true)
    document.addEventListener('click', onToggle, true)
    return () => {
      observer.disconnect()
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
      document.removeEventListener('transitionend', onTransitionEnd, true)
      document.removeEventListener('change', onToggle, true)
      document.removeEventListener('keydown', onToggle, true)
      document.removeEventListener('click', onToggle, true)
      cancelAnimationFrame(frame)
    }
  }, [])
}
