// A layer that lies over the page and holds the keyboard: the phone assistant sheet and the
// navigation drawer. While it is active, everything beside it (at each level up to the body)
// is inert, so neither Tab nor a screen reader reaches the page behind it. The focus moves in,
// Tab stays in, and on close the focus goes back (useDialogFocus).

import { useLayoutEffect, type RefObject } from 'react'
import { useDialogFocus } from './useDialogFocus'

// what stays usable beside a layer: dim layers that close it on a press, and live regions
const KEEP =
  '.assist-scrim, .assist-peek, .suggest-scrim, .nav-backdrop, .modal-backdrop, .sheet-backdrop, .action-menu-backdrop, .toast-stack, .sr-only'

export function useModalLayer(
  ref: RefObject<HTMLElement | null>,
  options: {
    active: boolean
    initialFocus?: () => HTMLElement | null
    restoreFocus?: () => boolean
  }
) {
  const { active } = options

  // declared before useDialogFocus, so the page is usable again before the focus goes back to it
  useLayoutEffect(() => {
    const layer = ref.current
    if (!active || !layer) return
    const marked: HTMLElement[] = []
    for (let node: HTMLElement = layer; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (!(sibling instanceof HTMLElement) || sibling === node || sibling.matches(KEEP) || sibling.inert) continue
        sibling.inert = true
        marked.push(sibling)
      }
    }
    return () => {
      for (const el of marked) el.inert = false
    }
  }, [active, ref])

  useDialogFocus(ref, options)
}
