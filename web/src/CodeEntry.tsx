import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type MouseEvent,
} from 'react'

export const CODE_LENGTH = 6

const SLOTS = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'] as const

export interface CodeCellState {
  digit: string
  selected: boolean
  active: 'before' | 'after' | null
}

const digitsOf = (text: string): string => text.replace(/\D/g, '')

/** Extract a 6-digit verification code (with optional space or hyphen grouping) or raw digits. */
export function codeOf(text: string): string {
  const grouped = text.match(/(?<!\d)\d{3}[\s-]?\d{3}(?!\d)/)?.[0]
  return digitsOf(grouped ?? text).slice(0, CODE_LENGTH)
}

/** Derive visual cell state (digit, selection highlight, active caret edge) from input selection. */
export function codeCellStates(value: string, start: number, end: number): CodeCellState[] {
  const clampedStart = Math.max(0, Math.min(start, value.length))
  const clampedEnd = Math.max(clampedStart, Math.min(end, value.length))
  return SLOTS.map((_, index) => ({
    digit: value[index] ?? '',
    selected: index >= clampedStart && index < clampedEnd,
    active:
      clampedStart === clampedEnd && index === Math.min(clampedStart, CODE_LENGTH - 1)
        ? clampedStart === CODE_LENGTH
          ? 'after'
          : 'before'
        : null,
  }))
}

export function CodeEntry({
  id,
  value,
  onChange,
  ariaLabel,
  invalid = false,
  describedBy,
  compact = false,
  readOnly = false,
  disabled = false,
  autoFocus = false,
}: {
  id: string
  value: string
  onChange: (next: string) => void
  ariaLabel?: string
  invalid?: boolean
  describedBy?: string
  compact?: boolean
  readOnly?: boolean
  disabled?: boolean
  autoFocus?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const cellsRef = useRef<HTMLSpanElement>(null)
  const pendingSelRef = useRef<[number, number] | null>(null)
  const [selection, setSelection] = useState<[number, number]>([value.length, value.length])

  const syncSelection = useCallback(() => {
    const input = inputRef.current
    if (!input) return
    const s = input.selectionStart ?? input.value.length
    const e = input.selectionEnd ?? s
    setSelection((prev) => (prev[0] === s && prev[1] === e ? prev : [s, e]))
  }, [])

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus({ preventScroll: true })
  }, [autoFocus])

  useEffect(() => {
    const onSelectionChange = () => {
      if (document.activeElement === inputRef.current) syncSelection()
    }
    document.addEventListener('selectionchange', onSelectionChange)
    return () => document.removeEventListener('selectionchange', onSelectionChange)
  }, [syncSelection])

  useLayoutEffect(() => {
    const input = inputRef.current
    const pending = pendingSelRef.current
    if (!input) return
    if (pending) {
      pendingSelRef.current = null
      if (document.activeElement === input) {
        input.setSelectionRange(pending[0], pending[1])
      }
      setSelection(pending)
      return
    }
    if (document.activeElement === input) {
      syncSelection()
    } else {
      setSelection([value.length, value.length])
    }
  }, [value, syncSelection])

  const applyEdit = useCallback(
    (nextValue: string, caretStart: number, caretEnd = caretStart) => {
      const clamped = nextValue.slice(0, CODE_LENGTH)
      const s = Math.max(0, Math.min(caretStart, clamped.length))
      const e = Math.max(s, Math.min(caretEnd, clamped.length))
      pendingSelRef.current = [s, e]
      setSelection([s, e])
      onChange(clamped)
    },
    [onChange]
  )

  const latestRef = useRef({ value, readOnly, disabled, applyEdit })
  latestRef.current = { value, readOnly, disabled, applyEdit }

  // Native beforeinput listener: React 18 synthetic onBeforeInput falls back to keypress
  // in Firefox where nativeEvent.data is undefined.
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    const onBeforeInput = (event: InputEvent) => {
      const { value: currentValue, readOnly: isReadOnly, disabled: isDisabled, applyEdit: edit } = latestRef.current
      if (isReadOnly || isDisabled) return
      const data = event.data
      if (!data) return
      const clean = digitsOf(data)
      if (!clean) {
        event.preventDefault()
        return
      }
      const start = input.selectionStart ?? currentValue.length
      const end = input.selectionEnd ?? start
      if (clean.length === 1 && currentValue.length >= CODE_LENGTH && start === end && start < CODE_LENGTH) {
        event.preventDefault()
        const next = currentValue.slice(0, start) + clean + currentValue.slice(start + 1)
        edit(next, start + 1)
      }
    }
    input.addEventListener('beforeinput', onBeforeInput)
    return () => input.removeEventListener('beforeinput', onBeforeInput)
  }, [])

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault()
    if (readOnly || disabled) return
    const digits = codeOf(event.clipboardData.getData('text'))
    if (!digits) return
    const input = inputRef.current
    const start = input?.selectionStart ?? value.length
    const end = input?.selectionEnd ?? start
    if (digits.length === CODE_LENGTH) {
      applyEdit(digits, CODE_LENGTH)
      return
    }
    const next = (value.slice(0, start) + digits + value.slice(end)).slice(0, CODE_LENGTH)
    const caret = Math.min(start + digits.length, CODE_LENGTH)
    applyEdit(next, caret)
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (readOnly || disabled) return
    const raw = event.target.value
    const clean = codeOf(raw)
    const rawCaret = event.target.selectionStart ?? raw.length
    const nextCaret =
      clean === raw ? rawCaret : Math.min(digitsOf(raw.slice(0, rawCaret)).length, clean.length)
    applyEdit(clean, nextCaret)
  }

  const handleClick = (event: MouseEvent<HTMLInputElement>) => {
    const input = inputRef.current
    const cellsEl = cellsRef.current
    if (!input || !cellsEl) return
    if (event.detail > 1 || input.selectionStart !== input.selectionEnd) {
      syncSelection()
      return
    }
    const children = Array.from(cellsEl.children)
    const index = children.findIndex((cell) => event.clientX <= cell.getBoundingClientRect().right)
    const start = index < 0 ? value.length : Math.min(index, value.length)
    const end = Math.min(start + 1, value.length)
    input.setSelectionRange(start, end)
    setSelection([start, end])
  }

  const cells = codeCellStates(value, selection[0], selection[1])

  return (
    <div className={compact ? 'code-entry compact' : 'code-entry'} dir="ltr">
      <input
        ref={inputRef}
        id={id}
        className="code-input"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        spellCheck={false}
        value={value}
        readOnly={readOnly}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={describedBy}
        onPaste={handlePaste}
        onChange={handleChange}
        onSelect={syncSelection}
        onKeyUp={syncSelection}
        onFocus={syncSelection}
        onClick={handleClick}
      />
      <span ref={cellsRef} className="code-cells" aria-hidden="true">
        {cells.map((cell, index) => (
          <span
            key={SLOTS[index]}
            className="code-cell"
            data-active={cell.active ?? undefined}
            data-selected={cell.selected ? '' : undefined}
          >
            {cell.digit}
          </span>
        ))}
      </span>
    </div>
  )
}
