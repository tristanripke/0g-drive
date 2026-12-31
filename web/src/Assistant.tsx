// The help assistant, embedded from its own origin (assistant/ — port 3000
// in dev; in production a *.0g.ai host, the only origins the 0G Router's
// CORS allows). The browser's same-origin rule keeps it away from everything this
// page stores: drive key, share key, cached files, thumbnails. It holds its
// own API key, which this page never sees. The only channel is postMessage:
//   assistant -> drive  0ga:status (on/off facts) · 0ga:show (highlight a control) · 0ga:close · 0ga:drag · 0ga:state
//   drive -> assistant  0ga:reply · 0ga:theme · 0ga:layout · 0ga:lang · 0ga:focus

import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { useI18n, type PlainMessageKey } from './i18n'
import { Icon } from './icons'
import type { Theme } from './theme'
import { useModalLayer } from './useModalLayer'
import { isNarrowViewport, useNarrowViewport } from './useNarrowViewport'
import { parseSheetDragMessage, useSheetDrag } from './useSheetDrag'

export interface DriveStatus {
  screen: 'start' | 'drive'
  walletConnected: boolean
  network: string
  driveOpen: boolean
  readOnly: boolean
  recovery: 'on' | 'off' | 'checking' | 'unknown'
  password: 'set' | 'not-set' | 'unknown'
  onDeviceAi: 'off' | 'ready' | 'loading' | 'error'
  view: 'drive' | 'trash'
  uploading: boolean
  lowBalance: boolean
  stopped: boolean
}
export type ShowResult = { shown: boolean; reason?: string }

export const ASSISTANT_URL =
  (import.meta.env.VITE_ASSISTANT_URL as string | undefined) ?? 'http://localhost:3000/'
const assistantOrigin = new URL(ASSISTANT_URL).origin

/** controls the assistant may point at, and how to find them on the page */
/** `section`: the settings section holding it, scrolled into view first */
const TARGETS: Record<
  string,
  { selector: string; sidebar?: boolean; view?: 'drive' | 'settings' | 'activity'; section?: string }
> = {
  connect: { selector: '[data-guide="connect"]' },
  'lost-wallet': { selector: '[data-guide="lost-wallet"]' },
  storage: { selector: '#account', view: 'settings', section: 'account' },
  security: { selector: '#security', view: 'settings', section: 'security' },
  recovery: { selector: '#security [data-row="recovery"]', view: 'settings', section: 'security' },
  password: { selector: '#security [data-row="password"]', view: 'settings', section: 'security' },
  'key-file': { selector: '#security [data-row="key-file"]', view: 'settings', section: 'security' },
  upload: { selector: '.upload-target, [data-guide="new"]', view: 'drive' },
  'new-folder': { selector: '[data-guide="new-folder"], [data-guide="new"]', view: 'drive' },
  trash: { selector: '[data-guide="trash"]', sidebar: true },
  search: { selector: '.searchbox, .search-open-btn' },
  'on-device-ai': { selector: '#search', view: 'settings', section: 'search' },
  share: { selector: '[data-guide="share"], .tile .more-btn', view: 'drive' },
  sync: { selector: '[data-guide="sync"], [data-guide="activity"]', view: 'activity' },
  layout: { selector: '.layout-toggle', view: 'drive' },
}

/** the notice for a screen reader when the assistant highlights a control */
const HIGHLIGHTED: Record<string, PlainMessageKey> = {
  connect: 'assistant.highlighted.connect',
  'lost-wallet': 'assistant.highlighted.lostWallet',
  storage: 'assistant.highlighted.storage',
  security: 'assistant.highlighted.security',
  recovery: 'assistant.highlighted.recovery',
  password: 'assistant.highlighted.password',
  'key-file': 'assistant.highlighted.keyFile',
  upload: 'assistant.highlighted.upload',
  'new-folder': 'assistant.highlighted.newFolder',
  trash: 'assistant.highlighted.trash',
  search: 'assistant.highlighted.search',
  'on-device-ai': 'assistant.highlighted.onDeviceAi',
  share: 'assistant.highlighted.share',
  sync: 'assistant.highlighted.sync',
  layout: 'assistant.highlighted.layout',
}

function isVisibleElement(el: HTMLElement): boolean {
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden') return false
  if (cs.display === 'contents') {
    return Array.from(el.children).some((child) => isVisibleElement(child as HTMLElement))
  }
  return el.getClientRects().length > 0
}

/**
 * Scroll a control into view and pulse it when the assistant points at it.
 */
export async function highlight(
  target: string,
  prepare: (opts: { sidebar: boolean; view?: 'drive' | 'settings' | 'activity'; section?: string }) => void
): Promise<ShowResult> {
  if (!Object.hasOwn(TARGETS, target)) return { shown: false, reason: 'unknown control' }
  const t = TARGETS[target]
  prepare({ sidebar: !!t.sidebar, view: t.view, section: t.section })
  await new Promise((r) => setTimeout(r, 120))
  const candidates = Array.from(document.querySelectorAll<HTMLElement>(t.selector))
  const el = candidates.find(isVisibleElement) ?? candidates[0] ?? null
  if (!el || !isVisibleElement(el)) return { shown: false, reason: 'that control is not on this screen right now' }
  // a grid row is display: contents — pulse its cells instead
  const parts = getComputedStyle(el).display === 'contents' ? (Array.from(el.children) as HTMLElement[]) : [el]
  parts[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  for (const p of parts) p.classList.remove('guide-pulse')
  void parts[0]?.offsetWidth
  for (const p of parts) p.classList.add('guide-pulse')
  setTimeout(() => {
    for (const p of parts) p.classList.remove('guide-pulse')
  }, 4200)
  return { shown: true }
}

export const AssistantPanel = memo(function AssistantPanel({
  open,
  peek,
  navOpen,
  theme,
  onClose,
  onExpandPeek,
  getStatus,
  show,
}: {
  open: boolean
  peek: boolean
  navOpen: boolean
  theme: Theme
  onClose: () => void
  onExpandPeek: () => void
  getStatus: () => DriveStatus
  show: (target: string) => Promise<ShowResult>
}) {
  const { lang, t } = useI18n()
  const activeLang =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('lang')?.toLowerCase() === 'pseudo'
      ? 'pseudo'
      : lang
  const frame = useRef<HTMLIFrameElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const scrimRef = useRef<HTMLDivElement>(null)
  // mounted on first open, then kept (closing keeps the conversation)
  const [mounted, setMounted] = useState(false)
  const narrow = useNarrowViewport()
  const [peekState, setPeekState] = useState<'idle' | 'working' | 'ready'>('idle')
  const [liveNotice, setLiveNotice] = useState('')
  const initialSrcRef = useRef<string | null>(null)
  const loadedRef = useRef(false)
  const latest = useRef({ onClose, getStatus, show, theme, narrow, open, peek, activeLang, t })
  latest.current = { onClose, getStatus, show, theme, narrow, open, peek, activeLang, t }

  const shown = open && !peek

  // the phone sheet is modal: the page behind it is inert, so native cross-frame Tab and
  // Shift+Tab cannot leave the cross-origin frame
  useModalLayer(panelRef, {
    active: mounted && shown && narrow,
    // a frame focused before its page loads never hands the focus to that page
    initialFocus: () => (loadedRef.current ? frame.current : panelRef.current),
    // Entering peek mode keeps the conversation open and must not steal focus from the frame.
    restoreFocus: () => !latest.current.peek,
  })
  const onExternalDrag = useSheetDrag(panelRef, {
    scrimRef,
    active: mounted && shown && narrow,
    onClose,
  })

  const postToFrame = useCallback((msg: object) => {
    const win = frame.current?.contentWindow
    if (!win || assistantOrigin === location.origin) return
    win.postMessage(msg, assistantOrigin)
  }, [])

  useEffect(() => {
    if (open) {
      if (!initialSrcRef.current) {
        const u = new URL(ASSISTANT_URL)
        u.searchParams.set('parent', location.origin)
        u.searchParams.set('theme', theme)
        u.searchParams.set('layout', narrow ? 'phone' : 'desk')
        u.searchParams.set('lang', activeLang)
        initialSrcRef.current = u.toString()
      }
      setMounted(true)
    }
  }, [open, theme, narrow, activeLang])

  useEffect(() => {
    if (!mounted) return
    postToFrame({ type: '0ga:theme', theme })
  }, [mounted, theme, postToFrame])

  useEffect(() => {
    if (!mounted) return
    postToFrame({ type: '0ga:layout', phone: narrow })
  }, [mounted, narrow, postToFrame])

  useEffect(() => {
    if (!mounted) return
    postToFrame({ type: '0ga:lang', lang: activeLang })
  }, [mounted, activeLang, postToFrame])

  // The drive hands the focus to the frame, and the frame then moves it to its
  // own field. The frame never takes the focus itself: Chrome denies
  // focus-without-user-activation to a sandboxed frame.
  const delegateFocus = useCallback(() => {
    if (!loadedRef.current) return
    frame.current?.focus({ preventScroll: true })
    postToFrame({ type: '0ga:focus' })
  }, [postToFrame])

  useEffect(() => {
    if (!mounted || !open || peek) return
    delegateFocus()
  }, [mounted, open, peek, delegateFocus])

  useEffect(() => {
    if (!open || !peek) setPeekState('idle')
  }, [open, peek])

  useEffect(() => {
    const onMessage = async (e: MessageEvent) => {
      const win = frame.current?.contentWindow
      if (!win || e.source !== win || e.origin !== assistantOrigin) return
      const m = e.data as { type?: unknown; id?: unknown; target?: unknown; state?: unknown }
      const reply = (result: unknown) => win.postMessage({ type: '0ga:reply', id: m.id, result }, assistantOrigin)
      if (m?.type === '0ga:status' && typeof m.id === 'number') reply(latest.current.getStatus())
      else if (m?.type === '0ga:show' && typeof m.id === 'number') {
        const target = String(m.target)
        const res = await latest.current.show(target)
        if (res.shown) {
          setLiveNotice('')
          requestAnimationFrame(() =>
            setLiveNotice(latest.current.t(HIGHLIGHTED[target]))
          )
        }
        reply(res)
      } else if (m?.type === '0ga:close') latest.current.onClose()
      else if (m?.type === '0ga:drag') {
        const parsed = parseSheetDragMessage(m)
        if (parsed) onExternalDrag(parsed)
      } else if (m?.type === '0ga:state' && (m.state === 'idle' || m.state === 'working' || m.state === 'ready')) {
        setPeekState(m.state)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [onExternalDrag])

  useEffect(() => {
    if (!open || peek) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) latest.current.onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, peek])

  useEffect(() => {
    const el = panelRef.current
    if (!mounted || !open || !narrow) {
      if (el) {
        el.style.removeProperty('--ask-vv-top')
        el.style.removeProperty('--ask-kb-inset')
      }
      return
    }
    if (!el || peek) return
    const syncSheet = () => {
      const vv = window.visualViewport
      const vvTop = Math.max(0, Math.round(vv?.offsetTop ?? 0))
      const kbInset = vv ? Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop))) : 0
      el.style.setProperty('--ask-vv-top', `${vvTop}px`)
      el.style.setProperty('--ask-kb-inset', `${kbInset}px`)
    }
    syncSheet()
    const vv = window.visualViewport
    window.addEventListener('resize', syncSheet)
    vv?.addEventListener('resize', syncSheet)
    vv?.addEventListener('scroll', syncSheet)
    return () => {
      window.removeEventListener('resize', syncSheet)
      vv?.removeEventListener('resize', syncSheet)
      vv?.removeEventListener('scroll', syncSheet)
    }
  }, [open, peek, narrow, mounted])

  useEffect(() => {
    const el = panelRef.current
    if (!mounted || !el) return
    if (narrow && shown) el.setAttribute('aria-modal', 'true')
    else el.removeAttribute('aria-modal')
  }, [mounted, narrow, shown])

  if (!mounted) return null
  if (assistantOrigin === location.origin) {
    // same origin + allow-scripts + allow-same-origin would undo the isolation
    console.error('[assistant] VITE_ASSISTANT_URL must be a different origin from the drive')
    return null
  }

  const showScrim = shown && narrow
  const showPeek = open && peek && narrow && !navOpen
  const peekLabel =
    peekState === 'working'
      ? t('assistant.peekWorking')
      : peekState === 'ready'
        ? t('assistant.peekReady')
        : t('assistant.peekLabel')
  const peekAria =
    peekState === 'working'
      ? t('assistant.peekAriaWorking')
      : peekState === 'ready'
        ? t('assistant.peekAriaReady')
        : t('assistant.peekAria')

  return (
    <>
      {showScrim && (
        <div
          ref={scrimRef}
          className="assist-scrim"
          aria-hidden="true"
          onClick={() => onClose()}
        />
      )}
      <section
        ref={panelRef}
        id="assist-panel"
        className={`assist-panel${shown ? ' open' : ''}`}
        role={narrow ? 'dialog' : 'region'}
        aria-label={t('header.assistantTitle')}
        aria-hidden={!shown}
        tabIndex={narrow ? -1 : undefined}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <iframe
          ref={frame}
          title={t('header.assistantTitle')}
          src={initialSrcRef.current ?? ASSISTANT_URL}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow=""
          referrerPolicy="no-referrer"
          onLoad={() => {
            loadedRef.current = true
            postToFrame({ type: '0ga:theme', theme: latest.current.theme })
            postToFrame({ type: '0ga:layout', phone: latest.current.narrow })
            postToFrame({ type: '0ga:lang', lang: latest.current.activeLang })
            if (latest.current.open && !latest.current.peek) delegateFocus()
          }}
        />
      </section>
      {showPeek && (
        <button
          type="button"
          className="assist-peek"
          aria-label={peekAria}
          onClick={onExpandPeek}
        >
          <Icon name="ask" />
          <span className="assist-peek-label">{peekLabel}</span>
          {peekState === 'working' && <span className="assist-peek-spin" aria-hidden="true" />}
          {peekState === 'ready' && <span className="assist-peek-dot" aria-hidden="true" />}
        </button>
      )}
      <p className="sr-only" aria-live="polite">
        {liveNotice}
      </p>
    </>
  )
})

export const isNarrow = isNarrowViewport
