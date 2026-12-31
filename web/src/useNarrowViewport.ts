import { useSyncExternalStore } from 'react'

const NARROW_MEDIA = '(max-width: 760px)'

let mediaQuery: MediaQueryList | null = null
const listeners = new Set<() => void>()

function getMediaQuery(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null
  if (!mediaQuery) {
    mediaQuery = window.matchMedia(NARROW_MEDIA)
    mediaQuery.addEventListener('change', () => {
      listeners.forEach((fn) => {
        fn()
      })
    })
  }
  return mediaQuery
}

export function isNarrowViewport(): boolean {
  return getMediaQuery()?.matches ?? false
}

function subscribeNarrowViewport(listener: () => void): () => void {
  getMediaQuery()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useNarrowViewport(): boolean {
  return useSyncExternalStore(subscribeNarrowViewport, isNarrowViewport, () => false)
}
