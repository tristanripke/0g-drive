import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { closeOnBackdrop } from './backdrop'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useNarrowViewport } from './useNarrowViewport'
import { useSheetDrag } from './useSheetDrag'

export interface DropdownOption {
  value: string
  label: string
}

const TYPEAHEAD_MS = 600

export function DropdownPicker({
  id,
  ariaLabel,
  ariaLabelledBy,
  sheetTitle,
  value,
  options,
  disabled = false,
  onChange,
  className = '',
  includeNativeSelect = false,
}: {
  id?: string
  ariaLabel?: string
  ariaLabelledBy?: string
  sheetTitle?: string
  value: string
  options: readonly DropdownOption[]
  disabled?: boolean
  onChange: (value: string) => void
  className?: string
  includeNativeSelect?: boolean
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const phoneSheet = useNarrowViewport()
  const fallbackId = useId()
  const triggerId = id ?? fallbackId
  const valueId = `${triggerId}-value`
  const menuId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const pendingFocusRef = useRef<number | null>(null)
  const typeBufRef = useRef('')
  const typeAtRef = useRef(0)

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  )
  const current = options[selectedIndex] ?? options[0]

  const closeAndRefocus = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }

  useModalLayer(sheetRef, {
    active: open && phoneSheet,
    initialFocus: () => {
      const idx = pendingFocusRef.current ?? selectedIndex
      pendingFocusRef.current = null
      return optionRefs.current[idx] ?? null
    },
  })
  useSheetDrag(sheetRef, {
    active: open && phoneSheet,
    onClose: closeAndRefocus,
  })

  useEffect(() => {
    typeBufRef.current = ''
    typeAtRef.current = 0
    if (!open) {
      pendingFocusRef.current = null
      return
    }
    if (phoneSheet) return
    const idx = pendingFocusRef.current ?? selectedIndex
    pendingFocusRef.current = null
    optionRefs.current[idx]?.focus()
  }, [open, selectedIndex, phoneSheet])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (wrapRef.current?.contains(target) || sheetRef.current?.contains(target)) return
      // The sheet backdrop closes on its own click, so the tap never reaches the page below.
      if (target instanceof Element && target.closest('.sheet-backdrop')) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const matchTypeahead = (ch: string, fromIndex: number): number => {
    const now = Date.now()
    const key = ch.toLowerCase()
    const expired = now - typeAtRef.current > TYPEAHEAD_MS
    const nextBuf = expired ? key : typeBufRef.current + key
    typeAtRef.current = now

    const search = (needle: string, start: number): number => {
      for (let offset = 0; offset < options.length; offset++) {
        const idx = (start + offset) % options.length
        if (options[idx].label.toLowerCase().startsWith(needle)) return idx
      }
      return -1
    }

    if (!expired && nextBuf.length > 1 && nextBuf.split('').every((c) => c === key)) {
      typeBufRef.current = key
      const cycled = search(key, (fromIndex + 1) % options.length)
      if (cycled >= 0) return cycled
    }

    typeBufRef.current = nextBuf
    const direct = search(nextBuf, 0)
    if (direct >= 0) return direct

    if (nextBuf.length > 1) {
      typeBufRef.current = key
      return search(key, (fromIndex + 1) % options.length)
    }
    return -1
  }

  const choose = (nextValue: string) => {
    setOpen(false)
    onChange(nextValue)
    triggerRef.current?.focus()
  }

  const resolvedTitle =
    sheetTitle ??
    ariaLabel ??
    (ariaLabelledBy && typeof document !== 'undefined' ? document.getElementById(ariaLabelledBy)?.textContent?.trim() : undefined) ??
    ''

  const renderOptions = () =>
    options.map((opt, idx) => {
      const selected = opt.value === value
      return (
        <button
          key={opt.value}
          ref={(el) => {
            optionRefs.current[idx] = el
          }}
          type="button"
          role="option"
          aria-selected={selected}
          onClick={() => choose(opt.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              optionRefs.current[Math.min(idx + 1, options.length - 1)]?.focus()
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              optionRefs.current[Math.max(idx - 1, 0)]?.focus()
            } else if (e.key === 'Home') {
              e.preventDefault()
              optionRefs.current[0]?.focus()
            } else if (e.key === 'End') {
              e.preventDefault()
              optionRefs.current[options.length - 1]?.focus()
            } else if (e.key === 'Tab' && !phoneSheet) {
              setOpen(false)
            } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
              if (e.key === ' ') {
                e.preventDefault()
                choose(opt.value)
                return
              }
              const hit = matchTypeahead(e.key, idx)
              if (hit >= 0) {
                e.preventDefault()
                optionRefs.current[hit]?.focus()
              }
            }
          }}
        >
          <Icon name="check" className="ico ui-select-check" />
          <span className="ui-select-option-label">{opt.label}</span>
        </button>
      )
    })

  const portalHost =
    typeof document !== 'undefined' ? (document.querySelector('.app') ?? document.body) : null

  return (
    <div ref={wrapRef} className={`ui-select${className ? ` ${className}` : ''}`}>
      {includeNativeSelect && (
        <select
          tabIndex={-1}
          aria-hidden="true"
          className="ui-select-native"
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      )}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        className="ui-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy ? `${ariaLabelledBy} ${valueId}` : ariaLabel ? `${triggerId} ${valueId}` : undefined}
        onClick={() => {
          pendingFocusRef.current = selectedIndex
          setOpen((v) => !v)
        }}
        onKeyDown={(e) => {
          if (disabled) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            pendingFocusRef.current = e.key === 'ArrowDown' ? selectedIndex : options.length - 1
            setOpen(true)
          } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const hit = matchTypeahead(e.key, selectedIndex)
            if (hit >= 0) {
              e.preventDefault()
              if (options[hit].value !== value) onChange(options[hit].value)
            }
          }
        }}
      >
        <span className="ui-select-label" id={valueId}>
          {current?.label ?? ''}
        </span>
        <Icon name="chevron" className="ico ui-select-chevron" />
      </button>
      {open && !phoneSheet && (
        <div
          id={menuId}
          className="action-menu ui-select-menu"
          role="listbox"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
        >
          {renderOptions()}
        </div>
      )}
      {open &&
        phoneSheet &&
        portalHost &&
        createPortal(
          <div className="sheet-backdrop" {...closeOnBackdrop(closeAndRefocus)}>
            <div
              ref={sheetRef}
              className="ui-select-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={resolvedTitle || ariaLabel}
              aria-labelledby={!resolvedTitle ? ariaLabelledBy : undefined}
            >
              <div className="sheet-grab" aria-hidden="true" />
              <div className="sheet-head">
                <span className="sheet-title">{resolvedTitle}</span>
                <button
                  type="button"
                  className="btn small ghost icon-only tray-close"
                  data-action="close-select"
                  aria-label={
                    resolvedTitle || ariaLabel
                      ? t('common.closeNamed', { name: resolvedTitle || ariaLabel || '' })
                      : t('common.close')
                  }
                  title={
                    resolvedTitle || ariaLabel
                      ? t('common.closeNamed', { name: resolvedTitle || ariaLabel || '' })
                      : t('common.close')
                  }
                  onClick={closeAndRefocus}
                >
                  <Icon name="close" />
                </button>
              </div>
              <div
                id={menuId}
                className="sheet-list"
                role="listbox"
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
              >
                {renderOptions()}
              </div>
            </div>
          </div>,
          portalHost
        )}
    </div>
  )
}
