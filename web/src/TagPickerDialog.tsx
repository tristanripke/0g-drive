import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { bytesToHex } from '@0gdrive/core'
import { TOPICS, type Grouping } from './ai/categories'
import { closeOnBackdrop } from './backdrop'
import { categoryLabel, useI18n } from './i18n'
import { Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'

export interface TagBatchChanges {
  created: { id: string; name: string }[]
  add: { id: string; name: string }[]
  remove: { id: string; name: string }[]
}

type TagState = 'none' | 'some' | 'all'

interface TagOption {
  kind: 'own' | 'topic'
  id: string
  name: string
  rawName: string
}

type PickerOption = TagOption | { kind: 'create'; name: string }

const PHONE_MEDIA = '(max-width: 760px)'

function TagStateBox({ state }: { state: TagState }) {
  return (
    <svg className="tag-box" data-state={state} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      {state === 'none' ? (
        <rect x="1" y="1" width="16" height="16" rx="4.5" stroke="currentColor" strokeWidth="1.5" />
      ) : (
        <>
          <rect x="0.75" y="0.75" width="16.5" height="16.5" rx="4.75" fill="currentColor" />
          {state === 'all' ? (
            <path
              d="M5 9.25L7.75 12L13.25 6.25"
              stroke="var(--on-accent)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : (
            <path d="M5 9H13" stroke="var(--on-accent)" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </>
      )}
    </svg>
  )
}

function buildOptions(
  ownOpts: TagOption[],
  topicOpts: TagOption[],
  rawQuery: string
): {
  trimmed: string
  low: string
  filteredOwn: TagOption[]
  filteredTopics: TagOption[]
  opts: PickerOption[]
} {
  const trimmed = rawQuery.trim()
  const low = trimmed.toLowerCase()
  const matches = (o: TagOption) =>
    !low || o.name.toLowerCase().includes(low) || o.rawName.toLowerCase().includes(low)
  const filteredOwn = ownOpts.filter(matches)
  const filteredTopics = topicOpts.filter(matches)
  const exact =
    Boolean(low) &&
    [...ownOpts, ...topicOpts].some((o) => o.name.toLowerCase() === low || o.rawName.toLowerCase() === low)
  const opts: PickerOption[] = [...filteredOwn, ...filteredTopics]
  if (low && !exact) opts.push({ kind: 'create', name: trimmed })
  return { trimmed, low, filteredOwn, filteredTopics, opts }
}

export function CategorizeDialog({
  fileIds,
  own,
  grouping,
  onApply,
  onClose,
}: {
  fileIds: string[]
  own: { id: string; name: string }[]
  grouping: Grouping | null
  onApply: (changes: TagBatchChanges) => void
  onClose: () => void
}) {
  const { lang, t, tp, formatNumber } = useI18n()
  const titleId = useId()
  const listId = useId()
  const ownGroupId = useId()
  const topicGroupId = useId()

  const dialogRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const [query, setQuery] = useState('')
  const [created, setCreated] = useState<{ id: string; name: string }[]>([])
  const [staged, setStaged] = useState<Map<string, TagState>>(() => new Map())
  const [active, setActive] = useState(-1)
  const [announcement, setAnnouncement] = useState('')

  const ownOpts = useMemo<TagOption[]>(
    () => [...own, ...created].map((c) => ({ kind: 'own', id: c.id, name: c.name, rawName: c.name })),
    [own, created]
  )
  const topicOpts = useMemo<TagOption[]>(
    () =>
      TOPICS.map((c) => ({
        kind: 'topic',
        id: c.id,
        name: lang ? categoryLabel(c.id, c.name) : c.name,
        rawName: c.name,
      })),
    [lang]
  )

  const origMap = useMemo(() => {
    const map = new Map<string, { state: TagState; n: number; total: number }>()
    const total = fileIds.length
    const fileSets = fileIds.map((fid) => new Set(grouping?.of.get(fid) ?? []))
    for (const item of [...own, ...TOPICS]) {
      const n = fileSets.filter((set) => set.has(item.id)).length
      const state: TagState = n === 0 ? 'none' : n === total ? 'all' : 'some'
      map.set(item.id, { state, n, total })
    }
    return map
  }, [fileIds, grouping, own])

  const origOf = (id: string) => origMap.get(id) ?? { state: 'none' as TagState, n: 0, total: fileIds.length }
  const stateOf = (id: string): TagState => staged.get(id) ?? origOf(id).state

  const model = useMemo(() => buildOptions(ownOpts, topicOpts, query), [ownOpts, topicOpts, query])
  const { filteredOwn, filteredTopics, opts } = model

  const activeOptId = active >= 0 && active < opts.length ? `${listId}-opt-${active}` : undefined

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useModalLayer(dialogRef, {
    active: true,
    initialFocus: () => (window.matchMedia(PHONE_MEDIA).matches ? titleRef.current : inputRef.current),
  })
  useSheetDrag(dialogRef, { onClose })

  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      closeRef.current()
    }
    window.addEventListener('keydown', onWindowKey)
    return () => window.removeEventListener('keydown', onWindowKey)
  }, [])

  useEffect(() => {
    if (!activeOptId) return
    document.getElementById(activeOptId)?.scrollIntoView({ block: 'nearest' })
  }, [activeOptId])

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue)
    const nextModel = buildOptions(ownOpts, topicOpts, nextValue)
    if (!nextModel.low) {
      setActive(-1)
      setAnnouncement('')
      return
    }
    const exactIdx = nextModel.opts.findIndex(
      (o) =>
        o.kind !== 'create' &&
        (o.name.toLowerCase() === nextModel.low || o.rawName.toLowerCase() === nextModel.low)
    )
    setActive(Math.max(exactIdx, 0))
    const matchCount = nextModel.opts.filter((o) => o.kind !== 'create').length
    setAnnouncement(matchCount === 0 ? t('tags.matchesNone') : tp('tags.matches', matchCount))
  }

  const toggleTag = (id: string) => {
    if (created.some((c) => c.id === id)) {
      const nextCreated = created.filter((c) => c.id !== id)
      setCreated(nextCreated)
      setStaged((prev) => {
        const next = new Map(prev)
        next.delete(id)
        return next
      })
      setActive((prev) => Math.min(prev, Math.max(-1, opts.length - 2)))
      return
    }
    const orig = origOf(id).state
    const cur = stateOf(id)
    const nextState: TagState = cur === 'all' ? 'none' : cur === 'none' && orig === 'some' ? 'some' : 'all'
    setStaged((prev) => {
      const next = new Map(prev)
      if (nextState === orig) next.delete(id)
      else next.set(id, nextState)
      return next
    })
  }

  const createInline = () => {
    const name = query.trim()
    const low = name.toLowerCase()
    if (!low) return
    if ([...ownOpts, ...topicOpts].some((o) => o.name.toLowerCase() === low || o.rawName.toLowerCase() === low)) {
      return
    }
    const id = `own:${bytesToHex(crypto.getRandomValues(new Uint8Array(8)))}`
    const nextCreated = [...created, { id, name }]
    setCreated(nextCreated)
    setStaged((prev) => {
      const next = new Map(prev)
      next.set(id, 'all')
      return next
    })
    setQuery('')
    setAnnouncement('')
    setActive(own.length + nextCreated.length - 1)
  }

  const activateOption = (index: number) => {
    const opt = opts[index]
    if (!opt) return
    setActive(index)
    if (opt.kind === 'create') createInline()
    else toggleTag(opt.id)
  }

  const handleApply = () => {
    if (staged.size === 0) return
    const createdToSave = created.filter((c) => staged.get(c.id) === 'all')
    const createdIds = new Set(createdToSave.map((c) => c.id))
    const labelById = new Map([...ownOpts, ...topicOpts].map((o) => [o.id, o.name]))
    const add: { id: string; name: string }[] = []
    const remove: { id: string; name: string }[] = []
    for (const [id, target] of staged) {
      if (createdIds.has(id)) continue
      const name = labelById.get(id) ?? id
      if (target === 'all') add.push({ id, name })
      else if (target === 'none') remove.push({ id, name })
    }
    if (createdToSave.length + add.length + remove.length === 0) return
    onApply({ created: createdToSave, add, remove })
  }

  const handleDialogKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    }
  }

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      if (opts.length === 0) return
      if (e.key === 'Home') {
        setActive(0)
        return
      }
      if (e.key === 'End') {
        setActive(opts.length - 1)
        return
      }
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((prev) => (prev < 0 ? (step > 0 ? 0 : opts.length - 1) : (prev + step + opts.length) % opts.length))
      return
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (active >= 0 && active < opts.length) activateOption(active)
      else if (query.trim()) createInline()
    }
  }

  const renderTagRow = (opt: TagOption, index: number) => {
    const state = stateOf(opt.id)
    const orig = origOf(opt.id)
    const isActive = index === active
    return (
      <div
        key={opt.id}
        id={`${listId}-opt-${index}`}
        className={`tag-opt${isActive ? ' active' : ''}`}
        role="option"
        tabIndex={-1}
        aria-selected={state === 'all'}
        aria-checked={state === 'all' ? 'true' : state === 'some' ? 'mixed' : 'false'}
        data-state={state === 'some' ? 'mixed' : undefined}
        aria-description={state === 'some' ? t('tags.partiallyApplied') : undefined}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => activateOption(index)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            activateOption(index)
          }
        }}
      >
        <TagStateBox state={state} />
        {opt.kind === 'own' && <Icon name="tag" />}
        <span className="tag-opt-name" title={opt.name}>{opt.name}</span>
        {state === 'some' && (
          <span className="tag-opt-meta">
            {tp('tags.onSome', orig.n, { total: formatNumber(orig.total) })}
          </span>
        )}
      </div>
    )
  }

  const createOption = opts[opts.length - 1]
  const hasCreateRow = createOption?.kind === 'create'
  const ownStart = 0
  const topicStart = filteredOwn.length
  const createIndex = opts.length - 1

  return (
    <div className="modal-backdrop tag-picker-backdrop" {...closeOnBackdrop(onClose)}>
      <div
        ref={dialogRef}
        className="modal categorize-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2 ref={titleRef} id={titleId} tabIndex={-1}>
          {tp('tags.dialogTitle', fileIds.length)}
        </h2>
        <label className="tag-fieldbox">
          <Icon name="search" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeOptId}
            aria-autocomplete="list"
            aria-label={t('tags.findAria')}
            placeholder={t('tags.findPlaceholder')}
            maxLength={40}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onKeyDown={handleInputKeyDown}
          />
        </label>
        <div
          id={listId}
          className="tag-list"
          role="listbox"
          tabIndex={-1}
          aria-multiselectable="true"
          aria-labelledby={titleId}
        >
          {filteredOwn.length > 0 && (
            <div role="group" aria-labelledby={ownGroupId}>
              <div id={ownGroupId} className="tag-list-head" role="presentation">
                {t('tags.kind.own')}
              </div>
              {filteredOwn.map((opt, idx) => renderTagRow(opt, ownStart + idx))}
            </div>
          )}
          {filteredTopics.length > 0 && (
            <div role="group" aria-labelledby={topicGroupId}>
              <div id={topicGroupId} className="tag-list-head" role="presentation">
                {t('tags.kind.topic')}
              </div>
              {filteredTopics.map((opt, idx) => renderTagRow(opt, topicStart + idx))}
            </div>
          )}
          {hasCreateRow && (
            <div
              id={`${listId}-opt-${createIndex}`}
              className={`tag-opt tag-opt-create${createIndex === active ? ' active' : ''}`}
              role="option"
              tabIndex={-1}
              aria-selected={false}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => activateOption(createIndex)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  activateOption(createIndex)
                }
              }}
            >
              <Icon name="plus" />
              <span className="tag-opt-name">{t('tags.createRow', { name: createOption.name })}</span>
            </div>
          )}
          {opts.length === 0 && <p className="tag-list-empty">{t('tags.matchesNone')}</p>}
        </div>
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="button" disabled={staged.size === 0} onClick={handleApply}>
            {t('common.apply')}
          </button>
        </div>
      </div>
    </div>
  )
}
