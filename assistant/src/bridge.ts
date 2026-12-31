// The assistant's only channel to the drive page that embeds it: postMessage,
// with a fixed message list. The drive answers with on/off facts about its
// state (never addresses, file names or keys) and can highlight a control.
// Its counterpart is web/src/Assistant.tsx.

export interface DriveStatus {
  screen: 'start' | 'drive'
  walletConnected: boolean
  network: string
  /** a drive key is loaded in this browser */
  driveOpen: boolean
  readOnly: boolean
  recovery: 'on' | 'off' | 'checking' | 'unknown'
  password: 'set' | 'not-set' | 'unknown'
  onDeviceAi: 'off' | 'ready' | 'loading' | 'error'
  view: 'drive' | 'trash'
  uploading: boolean
  lowBalance: boolean
  /** storage account is stopped (uploads paused) */
  stopped?: boolean
}

export type Theme = 'dark' | 'light'
export type LayoutMode = 'desk' | 'phone'

export const SHOW_TARGETS = [
  'connect',
  'lost-wallet',
  'storage',
  'security',
  'recovery',
  'password',
  'key-file',
  'upload',
  'new-folder',
  'trash',
  'search',
  'on-device-ai',
  'share',
  'sync',
  'layout',
] as const
export type ShowTarget = (typeof SHOW_TARGETS)[number]

/** drive origins allowed to embed and talk to the assistant; an entry may
 *  use * for one hostname part, for Vercel preview URLs like
 *  https://0g-drive-*-team.vercel.app */
export function allowedParents(): string[] {
  const env = import.meta.env.VITE_DRIVE_ORIGINS as string | undefined
  if (env) return env.split(',').map((s) => s.trim()).filter(Boolean)
  return ['http://localhost:5173']
}

function allowed(origin: string): boolean {
  return allowedParents().some((pattern) => {
    if (!pattern.includes('*')) return pattern === origin
    const re = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')
    return new RegExp(`^${re}$`).test(origin)
  })
}

const params = new URLSearchParams(location.search)
const requested = params.get('parent')
/** the drive's origin, if we are embedded by an allowed one */
export const parentOrigin: string | null =
  window.parent !== window && requested && allowed(requested) ? requested : null

export function initialTheme(): Theme {
  const fromQuery = params.get('theme')
  if (fromQuery === 'light' || fromQuery === 'dark') return fromQuery
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

export function initialLayout(): LayoutMode {
  const fromQuery = params.get('layout')
  if (fromQuery === 'phone' || fromQuery === 'desk') return fromQuery
  return window.matchMedia('(pointer: coarse)').matches ? 'phone' : 'desk'
}

/** language passed by the drive in the iframe query string, if any */
export function initialLang(): string | null {
  return params.get('lang')
}

const themeListeners = new Set<(theme: Theme) => void>()
const layoutListeners = new Set<(layout: LayoutMode) => void>()
const langListeners = new Set<(lang: string) => void>()
const focusListeners = new Set<() => void>()

export function subscribeTheme(fn: (theme: Theme) => void): () => void {
  themeListeners.add(fn)
  return () => themeListeners.delete(fn)
}

export function subscribeLayout(fn: (layout: LayoutMode) => void): () => void {
  layoutListeners.add(fn)
  return () => layoutListeners.delete(fn)
}

export function subscribeLang(fn: (lang: string) => void): () => void {
  langListeners.add(fn)
  return () => langListeners.delete(fn)
}

// The drive can ask for the focus before the app has subscribed (its effects
// run after the frame's load event), so a request with no listener waits here.
let focusPending = false

export function subscribeFocus(fn: () => void): () => void {
  focusListeners.add(fn)
  if (focusPending) {
    focusPending = false
    fn()
  }
  return () => focusListeners.delete(fn)
}

let seq = 0
const pending = new Map<number, (v: unknown) => void>()

window.addEventListener('message', (e) => {
  if (!parentOrigin || e.source !== window.parent || e.origin !== parentOrigin) return
  const m = e.data as {
    type?: string
    id?: number
    result?: unknown
    theme?: unknown
    phone?: unknown
    lang?: unknown
  }
  if (m?.type === '0ga:reply' && typeof m.id === 'number') {
    pending.get(m.id)?.(m.result)
    pending.delete(m.id)
  } else if (m?.type === '0ga:theme' && (m.theme === 'dark' || m.theme === 'light')) {
    themeListeners.forEach((fn) => {
      fn(m.theme as Theme)
    })
  } else if (m?.type === '0ga:layout' && typeof m.phone === 'boolean') {
    layoutListeners.forEach((fn) => {
      fn(m.phone ? 'phone' : 'desk')
    })
  } else if (m?.type === '0ga:lang' && typeof m.lang === 'string') {
    langListeners.forEach((fn) => {
      fn(m.lang as string)
    })
  } else if (m?.type === '0ga:focus') {
    if (focusListeners.size === 0) focusPending = true
    else {
      focusListeners.forEach((fn) => {
        fn()
      })
    }
  }
})

function ask<T>(type: string, payload: object = {}): Promise<T | null> {
  const origin = parentOrigin
  if (!origin) return Promise.resolve(null)
  const id = ++seq
  return new Promise((resolve) => {
    pending.set(id, resolve as (v: unknown) => void)
    window.parent.postMessage({ type, id, ...payload }, origin)
    setTimeout(() => {
      if (pending.delete(id)) resolve(null)
    }, 3000)
  })
}

export const getDriveStatus = () => ask<DriveStatus>('0ga:status')
export const showInDrive = (target: ShowTarget) => ask<{ shown: boolean; reason?: string }>('0ga:show', { target })
export const closePanel = () => {
  if (parentOrigin) window.parent.postMessage({ type: '0ga:close' }, parentOrigin)
}
export type SheetDragPhase = 'start' | 'move' | 'end' | 'cancel'
/** forward header swipe-down-to-close gestures from the isolated frame to the parent tray */
export const sendSheetDrag = (phase: SheetDragPhase, dy: number, t: number) => {
  if (parentOrigin) window.parent.postMessage({ type: '0ga:drag', phase, dy, t }, parentOrigin)
}
/** tell the drive whether a turn is running or finished (used by the phone peek pill) */
export const notifyState = (state: 'idle' | 'working' | 'ready') => {
  if (parentOrigin) window.parent.postMessage({ type: '0ga:state', state }, parentOrigin)
}
