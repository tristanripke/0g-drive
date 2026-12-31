// One behaviour for every button that opens a menu: sidebar New, the breadcrumb's ⋯, and the ⋯ of a
// row or a tile. Enter, Space and ArrowDown open on the first item, ArrowUp on the last. The keys
// inside the menu come from @0gdrive/menu-keys. Escape closes and puts focus back on the button. Tab and a
// press outside close.
//
// A row or a tile menu passes its open state in, because its list keeps one menu open at a time.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { focusMenuItem, menuKey, menuOpener, resetMenuTypeAhead } from '@0gdrive/menu-keys'

export function useMenuButton(control?: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const menuId = useId()
  const [ownOpen, setOwnOpen] = useState(false)
  const open = control ? control.open : ownOpen
  const setOpen = control ? control.onOpenChange : setOwnOpen
  const setOpenRef = useRef(setOpen)
  setOpenRef.current = setOpen
  const [focusLast, setFocusLast] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) {
      resetMenuTypeAhead()
      return
    }
    focusMenuItem(menuRef.current, focusLast ? 'last' : 'first')
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (target instanceof Element && target.closest('.action-menu-backdrop')) return
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpenRef.current(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, focusLast])

  const show = (last: boolean) => {
    setFocusLast(last)
    setOpen(true)
  }

  // close first and put focus back on the button, so a dialog that an item opens returns there
  const close = () => {
    flushSync(() => setOpen(false))
    triggerRef.current?.focus()
  }

  const onTriggerKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const opener = menuOpener(e)
    if (!opener) return
    e.preventDefault()
    show(opener === 'last')
  }

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const outcome = menuKey(e, menuRef.current)
    if (outcome === 'close') {
      e.stopPropagation()
      close()
    } else if (outcome === 'leave') {
      // Tab leaves from the button, so focus moves on to the control after it
      close()
    }
  }

  return {
    open,
    close,
    triggerProps: {
      ref: triggerRef,
      'aria-haspopup': 'menu' as const,
      'aria-expanded': open,
      'aria-controls': open ? menuId : undefined,
      onClick: () => (open ? setOpen(false) : show(false)),
      onKeyDown: onTriggerKeyDown,
    },
    menuProps: {
      id: menuId,
      ref: menuRef,
      role: 'menu' as const,
      onKeyDown: onMenuKeyDown,
    },
  }
}
