// How far the floating parts (messages, the selection bar, the upload list) reach up from the bottom
// of the window, or null while none shows. The hook writes --float-reach directly onto the two
// elements that consume it (documentElement for phone scroll-padding and .workspace-pane for
// desktop bottom room). Because --float-reach is registered with inherits: false in tokens.css,
// updating it never invalidates computed styles across file table rows or grid tiles.

import { useLayoutEffect, useState } from 'react'

const REACH = '--float-reach'
const ROOT_CLASS = 'has-floating-chrome'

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
    const measure = () => {
      // offsetTop ignores the slide-in transform of a new message, so the reach is its final one
      const tops = [...box.children]
        .filter((part): part is HTMLElement => part instanceof HTMLElement && part.offsetHeight > 0)
        .map((part) => part.offsetTop)
      if (tops.length === 0) {
        if (lastReach !== null) {
          lastReach = null
          lastPane = null
          clear()
        }
        return
      }
      const next = window.innerHeight - box.getBoundingClientRect().top - Math.min(...tops)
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
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      clear()
    }
  }, [box])

  return [hasFloat, setBox]
}
