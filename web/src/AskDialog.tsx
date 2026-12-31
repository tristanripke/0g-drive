import { useRef, useState, useSyncExternalStore } from 'react'
import { closeOnBackdrop } from './backdrop'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'

/**
 * Promise-based confirmation and text-prompt dialog (replaces window.confirm/prompt).
 */
interface Question {
  id: number
  title: string
  message?: string
  /** the action button's label, e.g. "Delete forever" */
  action: string
  /** red action button, for what can't be undone */
  danger?: boolean
  cancel?: string
  /** a text field: the answer is its trimmed value */
  input?: {
    label: string
    value?: string
    placeholder?: string
    inputMode?: 'decimal' | 'text'
    /** a problem with the typed value, shown under the field, or null when it's fine */
    check?: (value: string) => string | null
  }
  resolve: (answer: string | null) => void
}

let current: Question | null = null
const listeners = new Set<() => void>()
const emit = () => {
  listeners.forEach((l) => {
    l()
  })
}

let asked = 0
function ask(q: Omit<Question, 'resolve' | 'id'>): Promise<string | null> {
  current?.resolve(null)
  return new Promise((resolve) => {
    const mine: Question = {
      ...q,
      id: ++asked,
      resolve: (answer) => {
        if (current !== mine) return
        current = null
        emit()
        resolve(answer)
      },
    }
    current = mine
    emit()
  })
}

/** true when the user picks the action, false on Cancel, Escape or a backdrop click */
export async function askConfirm(q: Omit<Question, 'resolve' | 'id' | 'input'>): Promise<boolean> {
  return (await ask(q)) !== null
}

/** the typed text (trimmed, passing `check`), or null when cancelled */
export function askText(q: Omit<Question, 'resolve' | 'id'> & { input: NonNullable<Question['input']> }): Promise<string | null> {
  return ask(q)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const snapshot = () => current

export function AskDialog() {
  const q = useSyncExternalStore(subscribe, snapshot)
  // a fresh box per question: its field starts on the question's value
  return q ? <AskBox key={q.id} q={q} /> : null
}

function AskBox({ q }: { q: Question }) {
  const { t } = useI18n()
  const [value, setValue] = useState(q.input?.value ?? '')
  const [touched, setTouched] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const actionRef = useRef<HTMLButtonElement>(null)

  // a prompt starts on its field; a confirm on its action, or
  // on Cancel when the action can't be undone, so Enter there cancels
  useModalLayer(formRef, {
    active: true,
    initialFocus: () => (q.input ? inputRef.current : q.danger ? cancelRef.current : actionRef.current),
  })

  const answer = value.trim()
  const problem = q.input ? (answer === '' ? t('common.required') : q.input.check?.(answer) ?? null) : null
  const visibleError = problem && (touched || answer !== '') ? problem : null
  const errorId = `ask-error-${q.id}`
  const cancel = () => q.resolve(null)
  useSheetDrag(formRef, { onClose: cancel })
  const body = (
    <>
      <div className="sheet-grab" aria-hidden="true" />
      <h2>{q.title}</h2>
      {q.message && <p className="ask-message">{q.message}</p>}
      {q.input && (
        <div className="form-field">
          <label className="form-field-label" htmlFor={`ask-input-${q.id}`}>
            {q.input.label}
          </label>
          <input
            ref={inputRef}
            id={`ask-input-${q.id}`}
            className="key-input wide item-text"
            value={value}
            placeholder={q.input.placeholder}
            inputMode={q.input.inputMode}
            aria-invalid={visibleError ? 'true' : undefined}
            aria-describedby={visibleError ? errorId : undefined}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.target.select()}
            spellCheck={false}
            autoComplete="off"
          />
          <div className="inline-error">
            {visibleError && (
              <p className="error-text" id={errorId} role="alert">
                <Icon name="alert" />
                {visibleError}
              </p>
            )}
          </div>
        </div>
      )}
      <div className="modal-actions">
        <button className="btn" type="button" ref={cancelRef} onClick={cancel}>
          {q.cancel ?? t('common.cancel')}
        </button>
        <button
          className={`btn ${q.danger ? 'danger-solid' : 'primary'}`}
          type="submit"
          ref={actionRef}
          disabled={Boolean(q.input && problem !== null)}
        >
          {q.action}
        </button>
      </div>
    </>
  )
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!q.input) return q.resolve('')
    setTouched(true)
    if (!problem) q.resolve(answer)
  }
  return (
    <div className="modal-backdrop" {...closeOnBackdrop(cancel)}>
      {q.input ? (
        <form
          ref={formRef}
          className="modal ask-modal"
          role="dialog"
          aria-modal="true"
          aria-label={q.title}
          tabIndex={-1}
          onKeyDown={(e) => e.key === 'Escape' && cancel()}
          onSubmit={onSubmit}
        >
          {body}
        </form>
      ) : (
        <form
          ref={formRef}
          className="modal ask-modal"
          role="alertdialog"
          aria-modal="true"
          aria-label={q.title}
          tabIndex={-1}
          onKeyDown={(e) => e.key === 'Escape' && cancel()}
          onSubmit={onSubmit}
        >
          {body}
        </form>
      )}
    </div>
  )
}
