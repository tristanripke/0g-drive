import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { runTurn, type Step } from './agent'
import { checkKey, getPrice, KEYS_URL, DEPOSIT_URL, MODEL, type Price, type Usage } from './router'
import { Markdown } from './Markdown'
import { describeKnowledgeError, isAllowedExternalUrl, loadKnowledge, publicUrl, readText } from './knowledge'
import {
  closePanel,
  initialLayout,
  initialTheme,
  notifyState,
  parentOrigin,
  sendSheetDrag,
  subscribeFocus,
  subscribeLang,
  subscribeLayout,
  subscribeTheme,
  type Theme,
} from './bridge'
import { formatNumber, formatUsd, setLanguage, t as translate, useI18n, type PlainMessageKey } from './i18n'
import { Icon, MoreIcon } from './icons'
// the keys of every menu, shared with the drive
import { focusMenuItem, menuKey, menuOpener } from '@0gdrive/menu-keys'

const KEY_STORE = '0gassist:key'
const KEY_DB = '0gassist-key'
const KEY_IDB_STORE = 'kv'
const THEME_BAR: Record<Theme, string> = { dark: '#13131a', light: '#fefeff' }
const NEAR_BOTTOM_PX = 24
const HEADER_DRAG_SLOP = 4
const DRAG_SKIP_FIELDS =
  'input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"], [contenteditable=""]'

function openKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(KEY_DB, 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(KEY_IDB_STORE)) {
          req.result.createObjectStore(KEY_IDB_STORE)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function readIdbKey(): Promise<string | null> {
  const db = await openKeyDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(KEY_IDB_STORE, 'readonly')
      const req = tx.objectStore(KEY_IDB_STORE).get(KEY_STORE)
      req.onsuccess = () => {
        db.close()
        resolve(typeof req.result === 'string' && req.result ? req.result : null)
      }
      req.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

async function writeIdbKey(key: string | null): Promise<void> {
  const db = await openKeyDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(KEY_IDB_STORE, 'readwrite')
      const store = tx.objectStore(KEY_IDB_STORE)
      if (key) store.put(key, KEY_STORE)
      else store.delete(KEY_STORE)
      tx.oncomplete = tx.onerror = tx.onabort = () => {
        db.close()
        resolve()
      }
    } catch {
      db.close()
      resolve()
    }
  })
}

function loadKey(): string | null {
  try {
    return localStorage.getItem(KEY_STORE)
  } catch {
    return null
  }
}

function saveKey(key: string | null) {
  try {
    if (key) localStorage.setItem(KEY_STORE, key)
    else localStorage.removeItem(KEY_STORE)
  } catch {
    // private window: the key lasts for this session only
  }
  void writeIdbKey(key)
}

interface Turn {
  id: number
  question: string
  answer: string
  steps: Step[]
  thinking: boolean
  usage?: Usage
  error?: string
  emptyBalance?: boolean
  done: boolean
  stepsOpen: boolean
}

const SUGGESTION_KEYS: readonly PlainMessageKey[] = [
  'chat.suggestion.recover',
  'chat.suggestion.backup',
  'chat.suggestion.funds',
  'chat.suggestion.verify',
]

function formatCost(usage: Usage, price: Price | null): string | null {
  if (!price) return null
  const og = usage.prompt_tokens * price.prompt + usage.completion_tokens * price.completion
  const usd =
    price.promptUsd !== undefined && price.completionUsd !== undefined
      ? usage.prompt_tokens * price.promptUsd + usage.completion_tokens * price.completionUsd
      : null
  const digits = og < 0.001 ? 5 : 4
  const ogText = formatNumber(og, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  if (usd !== null) {
    return translate('chat.costOgUsd', { og: ogText, usd: formatUsd(usd, 4) })
  }
  return translate('chat.costOg', { og: ogText })
}

/** citation target: path plus optional #L12 or #L12-L30 */
function parseCite(href: string): { path: string; from?: number; to?: number } | null {
  const m = /^((?:0gdrive|docs|github):[^#]+)(?:#L(\d+)(?:-L?(\d+))?)?$/.exec(href)
  if (!m) return null
  return { path: m[1], from: m[2] ? Number(m[2]) : undefined, to: m[3] ? Number(m[3]) : undefined }
}

const VIEWER_FOCUSABLE =
  'a[href]:not([tabindex="-1"]), button:not(:disabled):not([tabindex="-1"]), input:not(:disabled):not([tabindex="-1"]), textarea:not(:disabled):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'

function SourceViewer({
  cite,
  onClose,
}: {
  cite: { path: string; from?: number; to?: number }
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const viewerRef = useRef<HTMLDivElement>(null)
  const focusLine = useRef<HTMLDivElement>(null)
  const backBtn = useRef<HTMLButtonElement>(null)
  const bodyRef = useRef<HTMLElement>(null)

  // Scrollable regions must be keyboard-focusable (WCAG 2.1.1) so keyboard users can scroll the source view.
  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.tabIndex = 0
  }, [])

  // Mark sibling content behind the dialog inert, trap Tab inside, and restore focus to the opener on close.
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const marked: HTMLElement[] = []
    for (let node: HTMLElement = viewer; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of Array.from(node.parentElement.children)) {
        if (!(sibling instanceof HTMLElement) || sibling === node || sibling.inert || sibling.matches('.sr-only')) continue
        sibling.inert = true
        marked.push(sibling)
      }
    }
    ;(backBtn.current ?? viewer).focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const focusables = Array.from(viewer.querySelectorAll<HTMLElement>(VIEWER_FOCUSABLE)).filter(
        (el) => el.getClientRects().length > 0 && !el.closest('[inert]')
      )
      if (focusables.length === 0) {
        e.preventDefault()
        viewer.focus({ preventScroll: true })
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const cur = document.activeElement
      if (e.shiftKey) {
        if (cur === first || cur === viewer || !viewer.contains(cur)) {
          e.preventDefault()
          last.focus()
        }
      } else if (cur === last || !viewer.contains(cur)) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      for (const el of marked) el.inert = false
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    let alive = true
    setText(null)
    setError(null)
    readText(cite.path).then(
      (r) => {
        if (alive) setText(r.text)
      },
      (e: unknown) => {
        if (alive) setError(describeKnowledgeError(e))
      }
    )
    return () => {
      alive = false
    }
  }, [cite.path])

  useEffect(() => {
    if (text !== null) focusLine.current?.scrollIntoView({ block: 'center' })
  }, [text])

  const base = publicUrl(cite.path)
  // GitHub opens at the cited lines
  const url =
    base?.startsWith('https://github.com/') && cite.from
      ? `${base}#L${cite.from}${cite.to ? `-L${cite.to}` : ''}`
      : base
  const from = cite.from ?? 0
  const to = cite.to ?? cite.from ?? 0
  const lines = useMemo(() => (text === null ? null : text.split('\n')), [text])
  const lineLabel =
    cite.from && cite.to && cite.to !== cite.from
      ? t('source.linesRange', { from: formatNumber(cite.from), to: formatNumber(cite.to) })
      : cite.from
        ? t('source.lineSingle', { line: formatNumber(cite.from) })
        : ''

  return (
    <div ref={viewerRef} className="viewer" role="dialog" aria-modal="true" aria-labelledby="vw-path" tabIndex={-1}>
      <div className="viewer-head">
        <button ref={backBtn} type="button" className="icon-btn" onClick={onClose} aria-label={t('source.backAria')}>
          <Icon name="back" />
        </button>
        <div className="viewer-title">
          <b id="vw-path">{cite.path.replace(/^\w+:/, '')}</b>
          {lineLabel && <span>{lineLabel}</span>}
        </div>
        {url && (
          <a className="btn ghost small" href={url} target="_blank" rel="noopener noreferrer">
            <Icon name="external" />
            <span>{t('source.openOriginal')}</span>
          </a>
        )}
      </div>
      <section ref={bodyRef} className="viewer-body" aria-label={t('source.bodyAria')}>
        {error && (
          <p className="as-err viewer-note" role="alert">
            <Icon name="alert" />
            <span>{error}</span>
          </p>
        )}
        {text === null && !error && <p className="muted viewer-note">{t('source.loading')}</p>}
        {lines?.map((l, i) => {
          const n = i + 1
          const hit = n >= from && n <= to
          return (
            <div key={`${cite.path}:${n}`} className={`vline${hit ? ' hit' : ''}`} ref={n === from ? focusLine : undefined}>
              <span className="vn">{n}</span>
              <span className="vt">{l || ' '}</span>
            </div>
          )
        })}
      </section>
    </div>
  )
}

function isEmptyBalanceError(err: unknown): boolean {
  const e = err as { status?: number; code?: string; message?: string } | null
  return Boolean(e && (e.status === 402 || e.code === 'insufficient_balance' || /balance is empty/i.test(e.message ?? '')))
}

function KeySetup({
  onSaved,
  initialError,
  inputRef,
}: {
  onSaved: (key: string) => void
  initialError?: { message: string; emptyBalance?: boolean }
  inputRef: React.RefObject<HTMLInputElement>
}) {
  const { t, renderWithSlots } = useI18n()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; emptyBalance?: boolean } | null>(initialError ?? null)

  useEffect(() => {
    setError(initialError ?? null)
  }, [initialError])

  const submit = async () => {
    const key = value.trim()
    if (!/^sk-\S{8,}$/.test(key)) {
      setError({ message: t('setup.invalidKey') })
      return
    }
    setBusy(true)
    setError(null)
    try {
      await checkKey(key)
      onSaved(key)
    } catch (e) {
      setError({ message: (e as Error).message, emptyBalance: isEmptyBalanceError(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="setup">
      <h1>{t('setup.title')}</h1>
      <p>{t('setup.body')}</p>
      <ol className="setup-steps">
        <li>
          <div className="step-body">
            <a className="btn" href={KEYS_URL} target="_blank" rel="noopener noreferrer">
              <Icon name="external" />
              <span>{t('setup.createKey')}</span>
            </a>
            <p className="step-help">{t('setup.stepHelp')}</p>
          </div>
        </li>
        <li>
          <div className="step-body">
            <form
              className="key-form"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
            >
              <input
                ref={inputRef}
                type="password"
                placeholder={t('setup.keyPlaceholder')}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                aria-label={t('setup.keyAria')}
                aria-invalid={error ? 'true' : undefined}
                aria-describedby={error ? 'key-err' : undefined}
              />
              <button className="btn primary" type="submit" disabled={busy || !value.trim()}>
                {busy ? t('setup.checking') : t('setup.saveKey')}
              </button>
            </form>
          </div>
        </li>
      </ol>
      {error && (
        <p className="as-err" id="key-err" role="alert">
          <Icon name="alert" />
          <span>
            {error.emptyBalance
              ? renderWithSlots('setup.emptyBalance', {
                  link: (
                    <a href={DEPOSIT_URL} target="_blank" rel="noopener noreferrer">
                      {t('setup.depositLink')}
                    </a>
                  ),
                })
              : error.message}
          </span>
        </p>
      )}
      <p className="privacy">
        <Icon name="lock" />
        <span>{t('setup.privacy')}</span>
      </p>
    </div>
  )
}

const TurnItem = memo(function TurnItem({
  turn,
  index,
  price,
  link,
  onToggleSteps,
}: {
  turn: Turn
  index: number
  price: Price | null
  link: (href: string, children: ReactNode, k: number) => ReactNode
  onToggleSteps: (index: number, open: boolean) => void
}) {
  const { t, tp, renderWithSlots, formatNumber } = useI18n()
  const doneSteps = turn.steps.filter((s) => s.done).length
  const totalTokens = turn.usage ? turn.usage.prompt_tokens + turn.usage.completion_tokens : 0
  const cost = turn.usage ? formatCost(turn.usage, price) : null
  const metaText =
    turn.done && turn.usage
      ? cost
        ? t('chat.metaWithCost', { tokens: tp('chat.tokenCount', totalTokens), cost })
        : tp('chat.tokenCount', totalTokens)
      : null
  return (
    <article className="turn">
      <div className="q">
        <span className="sr-only">{t('chat.speakerYou')}</span>
        <p>{turn.question}</p>
      </div>
      <div className="a-wrap" tabIndex={-1}>
        <span className="sr-only">{t('chat.speakerAssistant')}</span>
        {turn.steps.length > 0 && (
          <details
            className="steps"
            open={turn.stepsOpen}
            onToggle={(e) => onToggleSteps(index, e.currentTarget.open)}
          >
            <summary>
              <Icon name="chevron" />
              <span>
                {turn.done
                  ? tp('chat.stepsCount', turn.steps.length)
                  : t('chat.workingStep', {
                      step: formatNumber(Math.min(doneSteps + 1, turn.steps.length)),
                    })}
              </span>
            </summary>
            <ul>
              {turn.steps.map((s) => (
                <li key={s.id} className={s.done ? 'done' : 'running'}>
                  {s.done ? <Icon name="check" /> : <span className="spin" aria-hidden="true" />}
                  <span>{s.label}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {turn.answer && (
          <div className="a">
            <Markdown text={turn.answer} link={link} />
          </div>
        )}
        {!turn.done && !turn.answer && (
          <p className="thinking">{turn.thinking ? t('chat.thinking') : t('chat.working')}</p>
        )}
        {turn.error && (
          <p className="as-err" role="alert">
            <Icon name="alert" />
            <span>
              {turn.emptyBalance
                ? renderWithSlots('chat.emptyBalance', {
                    link: (
                      <a href={DEPOSIT_URL} target="_blank" rel="noopener noreferrer">
                        {t('setup.depositLink')}
                      </a>
                    ),
                  })
                : turn.error}
            </span>
          </p>
        )}
        {metaText && <p className="meta">{metaText}</p>}
      </div>
    </article>
  )
})

const Composer = memo(function Composer({
  busy,
  showLatest,
  hasTurns,
  inputRef,
  onAsk,
  onStop,
  onScrollToLatest,
}: {
  busy: boolean
  showLatest: boolean
  hasTurns: boolean
  inputRef: RefObject<HTMLTextAreaElement>
  onAsk: (question: string) => void
  onStop: () => void
  onScrollToLatest: () => void
}) {
  const { t } = useI18n()
  const [input, setInput] = useState('')

  const resizeComposer = useCallback((area: HTMLTextAreaElement | null) => {
    if (!area) return
    area.style.height = 'auto'
    area.style.height = `${Math.min(area.scrollHeight, 160)}px`
  }, [])

  const submit = () => {
    const clean = input.trim()
    if (!clean || busy) return
    setInput('')
    if (inputRef.current) inputRef.current.style.height = 'auto'
    onAsk(clean)
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {showLatest && hasTurns && (
        <button
          type="button"
          className="as-latest"
          aria-label={t('chat.latestAria')}
          onClick={onScrollToLatest}
        >
          <Icon name="down" />
          <span>{t('chat.latest')}</span>
        </button>
      )}
      <div className="as-field">
        <textarea
          ref={inputRef}
          value={input}
          placeholder={t('chat.inputPlaceholder')}
          rows={1}
          onChange={(e) => {
            setInput(e.target.value)
            resizeComposer(e.target)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          aria-label={t('chat.inputAria')}
        />
        {busy ? (
          <button className="as-stop" type="button" onClick={onStop}>
            <Icon name="stop" fill />
            <span>{t('chat.stop')}</span>
          </button>
        ) : (
          <button className="as-send" type="submit" disabled={!input.trim()} aria-label={t('chat.sendAria')}>
            <Icon name="send" />
          </button>
        )}
      </div>
    </form>
  )
})

export default function App() {
  const { t } = useI18n()
  const [key, setKey] = useState<string | null>(loadKey)
  const keyExplicitlyCleared = useRef(false)
  useEffect(() => {
    if (key) return
    let alive = true
    void readIdbKey().then((saved) => {
      if (!alive || !saved || keyExplicitlyCleared.current) return
      try {
        localStorage.setItem(KEY_STORE, saved)
      } catch {
        // ignore blocked storage
      }
      setKey(saved)
    })
    return () => {
      alive = false
    }
  }, [key])
  const [keyError, setKeyError] = useState<{ message: string; emptyBalance?: boolean } | undefined>()
  const [turns, setTurns] = useState<Turn[]>([])
  const nextTurnId = useRef(0)
  const [busy, setBusy] = useState(false)
  const [price, setPrice] = useState<Price | null>(null)
  const [viewing, setViewing] = useState<{ path: string; from?: number; to?: number } | null>(null)
  // the ⋯ menu: closed, or open with the focus on its first or last item
  const [menu, setMenu] = useState<false | 'first' | 'last'>(false)
  const menuBtnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [liveNotice, setLiveNotice] = useState('')
  const [showLatest, setShowLatest] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const chatRef = useRef<HTMLElement>(null)
  const nearBottomRef = useRef(true)
  // on a phone, Send hides the keyboard: the new answer takes the focus, so a screen reader goes
  // on from there and not from the top of the frame
  const focusAnswerRef = useRef<number | null>(null)
  useEffect(() => {
    const i = focusAnswerRef.current
    if (i === null || turns.length === 0) return
    focusAnswerRef.current = null
    chatRef.current?.querySelectorAll<HTMLElement>('.turn > .a-wrap')[i]?.focus({ preventScroll: true })
  }, [turns.length])
  const bottom = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const keyInputRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const topRef = useRef<HTMLElement>(null)

  // Bridge phone swipe-down-to-close from the isolated .top header to the parent tray.
  useEffect(() => {
    const header = topRef.current
    if (!header || !parentOrigin) return

    let active: {
      startX: number
      startScreenY: number
      claimed: boolean
      lastDy: number
      lastT: number
      pendingDy: number | null
      pendingT: number
      rafId: number
      pointerId: number | null
    } | null = null

    const cancelPendingFrame = () => {
      if (active?.rafId) {
        cancelAnimationFrame(active.rafId)
        active.rafId = 0
      }
    }

    const flushMove = () => {
      if (!active) return
      active.rafId = 0
      if (active.claimed && active.pendingDy !== null) {
        const dy = active.pendingDy
        const t = active.pendingT
        active.pendingDy = null
        sendSheetDrag('move', dy, t)
      }
    }

    const swallowNextClick = () => {
      const swallow = (event: MouseEvent) => {
        event.preventDefault()
        event.stopPropagation()
      }
      window.addEventListener('click', swallow, true)
      requestAnimationFrame(() => window.removeEventListener('click', swallow, true))
    }

    const begin = (target: EventTarget | null, x: number, screenY: number, t: number, pointerId: number | null) => {
      active = null
      if (document.documentElement.dataset.layout !== 'phone') return
      if (!(target instanceof Element) || !header.contains(target)) return
      if (target.closest(DRAG_SKIP_FIELDS) || target.closest('.menu')) return
      active = {
        startX: x,
        startScreenY: screenY,
        claimed: false,
        lastDy: 0,
        lastT: t,
        pendingDy: null,
        pendingT: t,
        rafId: 0,
        pointerId,
      }
    }

    const step = (x: number, screenY: number, t: number): boolean => {
      if (!active) return false
      const dx = x - active.startX
      const dy = screenY - active.startScreenY
      if (!active.claimed) {
        const across = Math.abs(dx)
        if (Math.hypot(across, dy) < HEADER_DRAG_SLOP) return false
        if (dy <= across) {
          active = null
          return false
        }
        active.claimed = true
        active.lastDy = Math.max(0, dy)
        active.lastT = t
        if (getSelection()?.type === 'Range') getSelection()?.empty()
        sendSheetDrag('start', active.lastDy, t)
        if (active.pointerId !== null) {
          try {
            header.setPointerCapture(active.pointerId)
          } catch {
            // Synthetic pointer events in automated tests may not have an active pointerId.
          }
        }
        return true
      }
      active.lastDy = Math.max(0, dy)
      active.lastT = t
      active.pendingDy = active.lastDy
      active.pendingT = t
      if (!active.rafId) active.rafId = requestAnimationFrame(flushMove)
      return true
    }

    const finish = (screenY: number | null, t: number) => {
      const state = active
      if (!state) return
      cancelPendingFrame()
      active = null
      if (!state.claimed) return
      const finalDy = screenY !== null ? Math.max(0, screenY - state.startScreenY) : state.lastDy
      swallowNextClick()
      sendSheetDrag('end', finalDy, t)
    }

    const abortDrag = (t: number) => {
      const state = active
      if (!state) return
      cancelPendingFrame()
      active = null
      if (state.claimed) sendSheetDrag('cancel', 0, t)
    }

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length > 1) {
        abortDrag(event.timeStamp)
        return
      }
      const touch = event.touches[0]
      if (touch) begin(event.target, touch.screenX, touch.screenY, event.timeStamp, null)
    }

    const onTouchMove = (event: TouchEvent) => {
      if (!active) return
      if (!event.cancelable) {
        abortDrag(event.timeStamp)
        return
      }
      const touch = event.touches[0]
      if (touch && step(touch.screenX, touch.screenY, event.timeStamp)) {
        event.preventDefault()
      }
    }

    const onTouchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0]
      finish(touch ? touch.screenY : null, event.timeStamp)
    }

    const onTouchCancel = (event: TouchEvent) => abortDrag(event.timeStamp)

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch' || event.button !== 0) return
      begin(event.target, event.screenX, event.screenY, event.timeStamp, event.pointerId)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return
      if (active && event.buttons === 0) {
        finish(event.screenY, event.timeStamp)
        return
      }
      if (step(event.screenX, event.screenY, event.timeStamp)) event.preventDefault()
    }

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') finish(event.screenY, event.timeStamp)
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') abortDrag(event.timeStamp)
    }

    const onLostCapture = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' && active?.claimed) finish(null, event.timeStamp)
    }

    const onDragStart = (event: DragEvent) => {
      if (!active) return
      event.preventDefault()
      event.stopPropagation()
    }

    header.addEventListener('touchstart', onTouchStart, { passive: true })
    header.addEventListener('touchmove', onTouchMove, { passive: false })
    header.addEventListener('touchend', onTouchEnd)
    header.addEventListener('touchcancel', onTouchCancel)
    header.addEventListener('pointerdown', onPointerDown)
    header.addEventListener('lostpointercapture', onLostCapture)
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    header.addEventListener('dragstart', onDragStart, true)

    return () => {
      cancelPendingFrame()
      header.removeEventListener('touchstart', onTouchStart)
      header.removeEventListener('touchmove', onTouchMove)
      header.removeEventListener('touchend', onTouchEnd)
      header.removeEventListener('touchcancel', onTouchCancel)
      header.removeEventListener('pointerdown', onPointerDown)
      header.removeEventListener('lostpointercapture', onLostCapture)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      header.removeEventListener('dragstart', onDragStart, true)
    }
  }, [])

  const syncTheme = useCallback((next: Theme) => {
    document.documentElement.dataset.theme = next
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BAR[next])
  }, [])

  useEffect(() => {
    syncTheme(initialTheme())
    document.documentElement.dataset.layout = initialLayout()
    const offTheme = subscribeTheme(syncTheme)
    const offLayout = subscribeLayout((mode) => {
      document.documentElement.dataset.layout = mode
    })
    const offLang = subscribeLang(setLanguage)
    return () => {
      offTheme()
      offLayout()
      offLang()
    }
  }, [syncTheme])

  // The drive focuses this frame and asks for the field. The focus moves only
  // while this document holds it: a sandboxed frame may not take the focus
  // from the drive, and the drive may have taken it back in the meantime.
  const focusWanted = useRef(false)
  useEffect(() => {
    const moveFocus = () => {
      if (!focusWanted.current || !document.hasFocus()) return
      focusWanted.current = false
      requestAnimationFrame(() => {
        if (viewing || !document.hasFocus()) return
        if (document.documentElement.dataset.layout === 'phone') {
          titleRef.current?.focus({ preventScroll: true })
          return
        }
        if (key) inputRef.current?.focus({ preventScroll: true })
        else keyInputRef.current?.focus({ preventScroll: true })
      })
    }
    const off = subscribeFocus(() => {
      focusWanted.current = true
      moveFocus()
    })
    window.addEventListener('focus', moveFocus)
    return () => {
      off()
      window.removeEventListener('focus', moveFocus)
    }
  }, [key, viewing])

  useEffect(() => {
    if (!key) return
    void getPrice().then(setPrice)
  }, [key])

  // Track whether the user is near the bottom so streaming answers never yank
  // the scroll position away while reading an earlier part of the thread.
  const handleChatScroll = useCallback(() => {
    const el = chatRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const atEnd = distance <= NEAR_BOTTOM_PX
    nearBottomRef.current = atEnd
    setShowLatest(!atEnd && el.scrollHeight > el.clientHeight + NEAR_BOTTOM_PX)
  }, [])

  const scrollToLatest = useCallback(() => {
    nearBottomRef.current = true
    setShowLatest(false)
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [])

  useEffect(() => {
    if (turns.length === 0) return
    if (nearBottomRef.current) {
      bottom.current?.scrollIntoView({ block: 'end' })
      setShowLatest(false)
    } else {
      const el = chatRef.current
      if (el && el.scrollHeight > el.clientHeight + NEAR_BOTTOM_PX) setShowLatest(true)
    }
  }, [turns])

  // Escape: close the source viewer or menu, else the panel (focus is in
  // this frame, so the drive page never sees the key)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (viewing) setViewing(null)
      else if (menu) {
        setMenu(false)
        menuBtnRef.current?.focus()
      } else closePanel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewing, menu])

  // the ⋯ menu closes on a click anywhere else: in this frame, or in the
  // drive page around it (which this frame only sees as losing focus)
  useEffect(() => {
    if (!menu) return
    focusMenuItem(menuRef.current, menu)
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest?.('.menu-wrap')) setMenu(false)
    }
    const onBlur = () => setMenu(false)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('blur', onBlur)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('blur', onBlur)
    }
  }, [menu])

  const announce = useCallback((text: string) => {
    setLiveNotice('')
    requestAnimationFrame(() => setLiveNotice(text))
  }, [])

  const update = useCallback(
    (i: number, patch: Partial<Turn>) =>
      setTurns((ts) => ts.map((t, j) => (j === i ? { ...t, ...patch } : t))),
    []
  )

  const onToggleSteps = useCallback(
    (index: number, open: boolean) => update(index, { stepsOpen: open }),
    [update]
  )

  const stopTurn = useCallback(() => abort.current?.abort(), [])

  const ask = useCallback(
    async (question: string) => {
      if (!key || busy || !question.trim()) return
      // Start loading the 2.09 MB knowledge bundle only once the user asks a question.
      void loadKnowledge().catch(() => undefined)
      const clean = question.trim()
      const history = turns.filter((t) => t.done && !t.error).map((t) => ({ question: t.question, answer: t.answer }))
      const i = turns.length
      const turnId = ++nextTurnId.current
      nearBottomRef.current = true
      setShowLatest(false)
      setTurns((ts) => [
        ...ts,
        { id: turnId, question: clean, answer: '', steps: [], thinking: true, done: false, stepsOpen: true },
      ])
      if (inputRef.current && document.documentElement.dataset.layout === 'phone') {
        focusAnswerRef.current = i
      }
      setBusy(true)
      notifyState('working')
      const ctrl = new AbortController()
      abort.current = ctrl
      let pendingAnswer: string | null = null
      let streamFrame = 0
      const flushStream = () => {
        if (streamFrame) {
          cancelAnimationFrame(streamFrame)
          streamFrame = 0
        }
        if (pendingAnswer !== null) {
          const text = pendingAnswer
          pendingAnswer = null
          update(i, { answer: text, thinking: false })
        }
      }
      try {
        const r = await runTurn(
          key,
          history,
          clean,
          {
            onStep: (steps) => {
              flushStream()
              update(i, { steps })
            },
            onText: (answer) => {
              pendingAnswer = answer
              if (!streamFrame) {
                streamFrame = requestAnimationFrame(() => {
                  streamFrame = 0
                  if (pendingAnswer !== null) {
                    const text = pendingAnswer
                    pendingAnswer = null
                    update(i, { answer: text, thinking: false })
                  }
                })
              }
            },
            onThinking: () => {
              flushStream()
              update(i, { thinking: true })
            },
          },
          ctrl.signal
        )
        flushStream()
        update(i, {
          answer: r.answer || translate('chat.noAnswer'),
          usage: r.usage,
          thinking: false,
          done: true,
          stepsOpen: false,
        })
        announce(translate('announce.answerReady'))
        notifyState('ready')
      } catch (e) {
        flushStream()
        const err = e as Error & { status?: number; code?: string }
        const stopped = err.name === 'AbortError'
        const emptyBalance = !stopped && isEmptyBalanceError(err)
        const msg = stopped ? translate('chat.stopped') : err.message
        update(i, { error: msg, emptyBalance, thinking: false, done: true, stepsOpen: false })
        announce(msg)
        notifyState('ready')
        if (err.status === 401 || err.status === 403) {
          // back to setup only if the key itself is refused (revoked or
          // mistyped), not for a refusal of this one request
          const refused = await checkKey(key).then(
            () => false,
            (c: Error & { status?: number }) => c.status === 401 || c.status === 403
          )
          if (refused) {
            keyExplicitlyCleared.current = true
            saveKey(null)
            setKey(null)
            setKeyError({ message: err.message })
          }
        }
      } finally {
        flushStream()
        setBusy(false)
        abort.current = null
        if (document.documentElement.dataset.layout !== 'phone' && document.hasFocus()) {
          inputRef.current?.focus({ preventScroll: true })
        }
      }
    },
    [key, busy, turns, announce, update]
  )

  const link = useCallback((href: string, children: ReactNode, k: number) => {
    const cite = parseCite(href)
    if (cite) {
      return (
        <button key={k} type="button" className="cite" onClick={() => setViewing(cite)} title={href}>
          <Icon name="file" />
          <span>{children}</span>
        </button>
      )
    }
    if (isAllowedExternalUrl(href)) {
      return (
        <a key={k} href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      )
    }
    return <span key={k}>{children}</span>
  }, [])

  const modelUpper = MODEL.toUpperCase()

  return (
    <div className="shell">
      <header className="top" ref={topRef}>
        <div className="as-head">
          <h2 className="title" ref={titleRef} tabIndex={-1}>
            {t('header.title')}
          </h2>
          <span className="badge" title={t('header.badgeTitle', { model: modelUpper })}>
            <Icon name="lock" />
            <span>{t('header.badge', { model: modelUpper })}</span>
          </span>
        </div>
        <span className="spacer" />
        {key && turns.length > 0 && (
          <button
            className="btn ghost small"
            type="button"
            onClick={() => {
              setTurns([])
              nearBottomRef.current = true
              setShowLatest(false)
              notifyState('idle')
            }}
            disabled={busy}
          >
            <Icon name="plus" />
            <span>{t('header.newChat')}</span>
          </button>
        )}
        {key && (
          <div className="menu-wrap">
            <button
              ref={menuBtnRef}
              className="icon-btn"
              type="button"
              onClick={() => setMenu((m) => (m ? false : 'first'))}
              onKeyDown={(e) => {
                const opener = menuOpener(e)
                if (!opener) return
                e.preventDefault()
                setMenu(opener)
              }}
              aria-label={t('header.menuAria')}
              aria-haspopup="menu"
              aria-expanded={menu !== false}
              aria-controls={menu ? 'assistant-menu' : undefined}
            >
              <MoreIcon />
            </button>
            {menu && (
              <div
                className="menu"
                role="menu"
                id="assistant-menu"
                ref={menuRef}
                onKeyDown={(e) => {
                  const outcome = menuKey(e, menuRef.current)
                  if (outcome === 'close' || outcome === 'leave') {
                    // Escape stays here, so it does not close the panel. Tab moves on from the button.
                    if (outcome === 'close') e.stopPropagation()
                    flushSync(() => setMenu(false))
                    menuBtnRef.current?.focus()
                  }
                }}
              >
                <a
                  href={DEPOSIT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  role="menuitem"
                  onClick={() => setMenu(false)}
                >
                  <Icon name="key" />
                  <span>{t('header.balanceUsage')}</span>
                  <Icon name="external" className="ico ext" />
                </a>
                <button
                  type="button"
                  role="menuitem"
                  className="danger"
                  onClick={() => {
                    keyExplicitlyCleared.current = true
                    saveKey(null)
                    setKey(null)
                    setMenu(false)
                    setKeyError(undefined)
                    announce(t('announce.keyRemoved'))
                  }}
                >
                  <Icon name="trash" />
                  <span>{t('header.removeKey')}</span>
                </button>
              </div>
            )}
          </div>
        )}
        {parentOrigin && (
          <button className="icon-btn tray-close" type="button" onClick={closePanel} aria-label={t('header.closeAria')}>
            <Icon name="close" />
          </button>
        )}
      </header>

      {!key ? (
        <KeySetup
          inputRef={keyInputRef}
          initialError={keyError}
          onSaved={(k) => {
            keyExplicitlyCleared.current = false
            saveKey(k)
            setKey(k)
            setKeyError(undefined)
            announce(t('announce.keySaved'))
          }}
        />
      ) : (
        <div className="as-chat">
          <main className="chat" ref={chatRef} onScroll={handleChatScroll} tabIndex={-1}>
            {turns.length === 0 && (
              <div className="empty">
                <div className="suggestions">
                  {SUGGESTION_KEYS.map((sKey) => {
                    const label = t(sKey)
                    return (
                      <button key={sKey} type="button" className="suggestion" onClick={() => void ask(label)}>
                        <Icon name="sparkles" />
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            {turns.map((turn, i) => (
              <TurnItem
                key={turn.id}
                turn={turn}
                index={i}
                price={price}
                link={link}
                onToggleSteps={onToggleSteps}
              />
            ))}
            <div ref={bottom} />
          </main>
          <Composer
            busy={busy}
            showLatest={showLatest}
            hasTurns={turns.length > 0}
            inputRef={inputRef}
            onAsk={ask}
            onStop={stopTurn}
            onScrollToLatest={scrollToLatest}
          />
          <p className="foot">{t('chat.footer')}</p>
        </div>
      )}
      {viewing && <SourceViewer cite={viewing} onClose={() => setViewing(null)} />}
      <p className="sr-only" aria-live="polite">
        {liveNotice}
      </p>
    </div>
  )
}
