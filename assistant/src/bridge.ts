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

function resolveParentOrigin(): string | null {
  if (window.parent === window) return null
  const ancestors = location.ancestorOrigins
  if (ancestors && ancestors.length > 0) {
    for (let i = 0; i < ancestors.length; i++) {
      if (!allowed(ancestors[i])) return null
    }
    const immediate = ancestors[0]
    if (requested && requested !== immediate) return null
    return immediate
  }
  return requested && allowed(requested) ? requested : null
}

/** the drive's origin, if we are embedded by an allowed one */
export const parentOrigin: string | null = resolveParentOrigin()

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

type ReplyKind = 'status' | 'show'

const SCREENS = new Set(['start', 'drive'])
const RECOVERY_STATES = new Set(['on', 'off', 'checking', 'unknown'])
const PASSWORD_STATES = new Set(['set', 'not-set', 'unknown'])
const AI_STATES = new Set(['off', 'ready', 'loading', 'error'])
const VIEWS = new Set(['drive', 'trash'])

function validateDriveStatus(raw: unknown): DriveStatus | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const s = raw as Record<string, unknown>
  if (
    typeof s.screen !== 'string' ||
    !SCREENS.has(s.screen) ||
    typeof s.walletConnected !== 'boolean' ||
    typeof s.network !== 'string' ||
    s.network.length > 120 ||
    typeof s.driveOpen !== 'boolean' ||
    typeof s.readOnly !== 'boolean' ||
    typeof s.recovery !== 'string' ||
    !RECOVERY_STATES.has(s.recovery) ||
    typeof s.password !== 'string' ||
    !PASSWORD_STATES.has(s.password) ||
    typeof s.onDeviceAi !== 'string' ||
    !AI_STATES.has(s.onDeviceAi) ||
    typeof s.view !== 'string' ||
    !VIEWS.has(s.view) ||
    typeof s.uploading !== 'boolean' ||
    typeof s.lowBalance !== 'boolean' ||
    (s.stopped !== undefined && typeof s.stopped !== 'boolean')
  ) {
    return null
  }
  return {
    screen: s.screen as DriveStatus['screen'],
    walletConnected: s.walletConnected,
    network: s.network,
    driveOpen: s.driveOpen,
    readOnly: s.readOnly,
    recovery: s.recovery as DriveStatus['recovery'],
    password: s.password as DriveStatus['password'],
    onDeviceAi: s.onDeviceAi as DriveStatus['onDeviceAi'],
    view: s.view as DriveStatus['view'],
    uploading: s.uploading,
    lowBalance: s.lowBalance,
    ...(s.stopped !== undefined ? { stopped: s.stopped } : {}),
  }
}

function validateShowReply(raw: unknown): { shown: boolean; reason?: string } | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.shown !== 'boolean') return null
  if (r.reason !== undefined && typeof r.reason !== 'string') return null
  return {
    shown: r.shown,
    ...(typeof r.reason === 'string' ? { reason: r.reason.slice(0, 200) } : {}),
  }
}

let seq = 0
const pending = new Map<number, { kind: ReplyKind; resolve: (v: unknown) => void }>()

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
    const entry = pending.get(m.id)
    if (entry) {
      pending.delete(m.id)
      const validated = entry.kind === 'status' ? validateDriveStatus(m.result) : validateShowReply(m.result)
      entry.resolve(validated)
    }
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

function ask<T>(kind: ReplyKind, type: string, payload: object = {}, signal?: AbortSignal): Promise<T | null> {
  const origin = parentOrigin
  if (!origin) return Promise.resolve(null)
  if (signal?.aborted) return Promise.reject(new DOMException('Stopped', 'AbortError'))
  const id = ++seq
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      if (pending.delete(id)) {
        clearTimeout(timer)
        reject(new DOMException('Stopped', 'AbortError'))
      }
    }
    const done = (v: unknown) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      resolve(v as T | null)
    }
    const timer = setTimeout(() => {
      if (pending.delete(id)) {
        signal?.removeEventListener('abort', onAbort)
        resolve(null)
      }
    }, 3000)
    pending.set(id, { kind, resolve: done })
    signal?.addEventListener('abort', onAbort, { once: true })
    window.parent.postMessage({ type, id, ...payload }, origin)
  })
}

export const getDriveStatus = (signal?: AbortSignal) => ask<DriveStatus>('status', '0ga:status', {}, signal)
export const showInDrive = (target: ShowTarget, signal?: AbortSignal) =>
  ask<{ shown: boolean; reason?: string }>('show', '0ga:show', { target }, signal)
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
