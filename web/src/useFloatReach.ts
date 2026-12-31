// How far the floating parts (messages, the selection bar, the upload list) reach up from the bottom
// of the window, or null while none shows. The hook writes --float-reach directly onto the two
// elements that consume it (documentElement for phone scroll-padding and .workspace-pane for
// desktop bottom room). Because --float-reach is registered with inherits: false in tokens.css,
// updating it never invalidates computed styles across file table rows or grid tiles.

import { useLayoutEffect, useState } from 'react'

const REACH = '--float-reach'
const ROOT_CLASS = 'has-floating-chrome'

function visiblePartTop(part: HTMLElement, containerTop: number): number | null {
  if (part.offsetHeight <= 0) return null
  if (getComputedStyle(part).visibility === 'hidden') return null
  // offsetTop ignores slide-in transforms on a new toast, so the reach is its final position.
  const parentTop =
    part.offsetParent instanceof HTMLElement ? part.offsetParent.getBoundingClientRect().top : containerTop
  return parentTop + part.offsetTop
}

export function useFloatReach(): [boolean, (container: HTMLElement | null) => void] {
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [hasFloat, setHasFloat] = useState(false)

  useLayoutEffect(() => {
    const rootEl = document.documentElement
    const findPane = () =>
      box?.closest('.app')?.querySelector<HTMLElement>('.workspace-pane') ??
      document.querySelector<HTMLElement>('.workspace-pane')
    const clear = () => {
      rootEl.style.removeProperty(REACH)
      rootEl.classList.remove(ROOT_CLASS)
      findPane()?.style.removeProperty(REACH)
      setHasFloat(false)
    }
    if (!box) {
      clear()
      return
    }
    let lastReach: number | null = null
    let lastPane: HTMLElement | null = null
    let pending = false

    const measure = () => {
      pending = false
      const containerTop = box.getBoundingClientRect().top
      const tops: number[] = []
      for (const child of Array.from(box.children)) {
        if (!(child instanceof HTMLElement)) continue
        const top = visiblePartTop(child, containerTop)
        if (top !== null) tops.push(top)
      }
      if (tops.length === 0) {
        if (lastReach !== null) {
          lastReach = null
          lastPane = null
          clear()
        }
        return
      }
      const next = Math.max(0, window.innerHeight - Math.min(...tops))
      const pane = findPane()
      if (lastReach !== next || lastPane !== pane) {
        lastReach = next
        lastPane = pane
        const value = `${next}px`
        rootEl.style.setProperty(REACH, value)
        rootEl.classList.add(ROOT_CLASS)
        pane?.style.setProperty(REACH, value)
      }
      setHasFloat(true)
    }

    const schedule = () => {
      if (pending) return
      pending = true
      queueMicrotask(measure)
    }

    const resizeObserver = new ResizeObserver(schedule)
    resizeObserver.observe(box)
    for (const child of Array.from(box.children)) {
      if (child instanceof HTMLElement) resizeObserver.observe(child)
    }
    const mutationObserver = new MutationObserver(() => {
      for (const child of Array.from(box.children)) {
        if (child instanceof HTMLElement) resizeObserver.observe(child)
      }
      schedule()
    })
    mutationObserver.observe(box, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['class', 'hidden'],
    })
    const onMotionEnd = (e: Event) => {
      if (e.target instanceof Element && box.contains(e.target)) schedule()
    }
    window.addEventListener('resize', schedule)
    box.addEventListener('transitionend', onMotionEnd)
    box.addEventListener('animationend', onMotionEnd)
    measure()

    return () => {
      resizeObserver.disconnect()
      mutationObserver.disconnect()
      window.removeEventListener('resize', schedule)
      box.removeEventListener('transitionend', onMotionEnd)
      box.removeEventListener('animationend', onMotionEnd)
      clear()
    }
  }, [box])

  return [hasFloat, setBox]
}
