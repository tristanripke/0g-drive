// Accessible modal focus management: traps Tab inside the active dialog, moves
// initial focus on open, and restores focus to the opener on close.

import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'a[href]:not([tabindex="-1"]), button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([type="hidden"]):not([tabindex="-1"]), select:not(:disabled):not([tabindex="-1"]), textarea:not(:disabled):not([tabindex="-1"]), iframe:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'

let lastOutsideFocus: HTMLElement | null = null

if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (e) => {
      if (e.target instanceof HTMLElement && !e.target.closest('[role="dialog"], [role="alertdialog"]')) {
        lastOutsideFocus = e.target
      }
    },
    { capture: true, passive: true }
  )
}

function getFocusables(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.tagName !== 'IFRAME' && el.tabIndex < 0) return false
    if (el.closest('[inert], [aria-hidden="true"]')) return false
    if (el.getClientRects().length === 0) return false
    const cs = getComputedStyle(el)
    return cs.display !== 'none' && cs.visibility !== 'hidden'
  })
}

export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  options?: {
    active?: boolean
    restoreFocus?: () => boolean
    initialFocus?: () => HTMLElement | null
  }
) {
  const active = options?.active ?? true
  const restoreRef = useRef(options?.restoreFocus)
  const initialRef = useRef(options?.initialFocus)
  restoreRef.current = options?.restoreFocus
  initialRef.current = options?.initialFocus

  useEffect(() => {
    if (!active) return
    const container = ref.current
    const activeEl = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null
    // Capture the opener inside the effect so React StrictMode double-renders do not overwrite it,
    // falling back to lastOutsideFocus when autoFocus moves focus inside container before effects run.
    const prev =
      activeEl && activeEl !== document.body && !container?.contains(activeEl)
        ? activeEl
        : lastOutsideFocus

    if (container) {
      const target = initialRef.current?.()
      if (target) {
        target.focus({ preventScroll: true })
      } else if (!container.contains(document.activeElement)) {
        const first = getFocusables(container)[0]
        ;(first ?? container).focus({ preventScroll: true })
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const el = ref.current
      if (!el) return
      const backdrops = document.querySelectorAll('.modal-backdrop, .sheet-backdrop')
      const topBackdrop = backdrops[backdrops.length - 1]
      if (topBackdrop && !topBackdrop.contains(el)) return
      const focusables = getFocusables(el)
      if (focusables.length === 0) {
        e.preventDefault()
        el.focus({ preventScroll: true })
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const current = document.activeElement
      if (e.shiftKey) {
        if (current === first || current === el || !el.contains(current)) {
          e.preventDefault()
          last.focus()
        }
      } else if (current === last || !el.contains(current)) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      const shouldRestore = restoreRef.current ? restoreRef.current() : true
      if (!shouldRestore || !prev) return
      const cur = document.activeElement
      if (prev.isConnected && (!cur || cur === document.body || container?.contains(cur))) {
        prev.focus({ preventScroll: true })
      }
    }
  }, [active, ref])
}
