import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { MAX_FILE_NAME, fileNameProblem, folderNameProblem, type AccountCard, type DriveState, type FileMeta, type Standing } from '@0gdrive/core'
import { AccountFunds } from './AccountFunds'
import { closeOnBackdrop } from './backdrop'
import { baseName, parentOf, subFolders, treeOrder } from './format'
import { useI18n } from './i18n'
import { FolderGlyph, Icon } from './icons'
import { useModalLayer } from './useModalLayer'
import { useSheetDrag } from './useSheetDrag'
import type { StorageSignIn } from './v2drive'

function localizeNameProblem(
  raw: string | null,
  t: ReturnType<typeof useI18n>['t'],
  formatNumber: ReturnType<typeof useI18n>['formatNumber']
): string | null {
  if (!raw) return null
  if (raw === 'The name can’t be empty.') return t('modals.name.empty')
  if (raw === 'The name can’t contain “/”.') return t('modals.name.slash')
  if (raw === 'That name is reserved.') return t('modals.name.reserved')
  if (raw === `The name can be at most ${MAX_FILE_NAME} characters.`) {
    return t('modals.name.tooLong', { max: formatNumber(MAX_FILE_NAME) })
  }
  return raw
}

/** Validate a folder name and check for a case-insensitive clash among siblings. */
function folderNameError(
  name: string,
  siblings: string[],
  t: ReturnType<typeof useI18n>['t'],
  formatNumber: ReturnType<typeof useI18n>['formatNumber'],
  where?: string
): string | null {
  const basic = localizeNameProblem(folderNameProblem(name), t, formatNumber)
  if (basic) return basic
  const clash = siblings.find((n) => n.toLowerCase() === name.toLowerCase())
  if (!clash) return null
  if (where === undefined) return t('modals.rename.folderExists', { name: clash })
  return where === ''
    ? t('modals.move.folderExistsInMyDrive', { name: clash })
    : t('modals.move.folderExistsIn', { name: clash, where })
}

export function NewFolderModal({
  name,
  setName,
  error,
  existing,
  busy,
  restoreFocus,
  onSubmit,
  onClose,
}: {
  name: string
  setName: (v: string) => void
  error: string | null
  existing: string[]
  busy: boolean
  restoreFocus?: () => boolean
  onSubmit: () => void
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  useModalLayer(formRef, { active: true, restoreFocus })
  useSheetDrag(formRef, { active: !busy, onClose })
  const trimmed = name.trim()
  const problem = trimmed === '' ? null : folderNameError(trimmed, existing, t, formatNumber)
  const visibleError = problem ?? error

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => !busy && onClose())}>
      <form
        ref={formRef}
        className="modal new-folder-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-folder-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && trimmed !== '' && !problem) onSubmit()
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2 id="new-folder-title">{t('files.newFolder')}</h2>
        <label className="sr-only" htmlFor="new-folder-name">
          {t('modals.move.folderPlaceholder')}
        </label>
        <input
          id="new-folder-name"
          className="key-input wide item-text"
          placeholder={t('modals.move.folderPlaceholder')}
          value={name}
          maxLength={300}
          aria-invalid={visibleError ? 'true' : undefined}
          aria-describedby={visibleError ? 'new-folder-error' : undefined}
          onChange={(e) => setName(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <div className="inline-error">
          {visibleError && (
            <p className="error-text" id="new-folder-error" role="alert">
              <Icon name="alert" />
              {visibleError}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" disabled={busy || trimmed === '' || !!problem}>
            {t('common.create')}
          </button>
        </div>
      </form>
    </div>
  )
}

export type RenameTarget = { kind: 'file'; meta: FileMeta; folder: string } | { kind: 'folder'; path: string }
export type MoveTarget =
  | { kind: 'folder'; path: string }
  | { kind: 'files'; items: Array<{ id: string; folder: string }>; label: string }
export type DupChoice = { kind: 'replace' | 'keep'; names: string[] } | { kind: 'skip' | 'cancel' }
export interface DupItem {
  name: string
  suggestion: string
  replaceable: boolean
}

export function RenameModal({
  target,
  renameTo,
  setRenameTo,
  renameError,
  drive,
  busy,
  onSubmit,
  onClose,
}: {
  target: RenameTarget
  renameTo: string
  setRenameTo: (v: string) => void
  renameError: string | null
  drive: DriveState | null
  busy: boolean
  onSubmit: () => void
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  useModalLayer(formRef, { active: true })
  useSheetDrag(formRef, { active: !busy, onClose })
  const isFile = target.kind === 'file'
  const oldName = isFile ? target.meta.name : baseName(target.path)
  const name = renameTo.trim()
  const ext = (n: string) => (/\.([^./]+)$/.exec(n)?.[1] ?? '').toLowerCase()
  const same = (n: string) => n.toLowerCase() === name.toLowerCase()

  let problem: string | null
  if (isFile) {
    const folderFiles = drive?.folders.get(target.folder)?.files ?? []
    const clash = !same(oldName) && folderFiles.some((f) => f.id !== target.meta.id && same(f.name))
    problem =
      localizeNameProblem(fileNameProblem(name), t, formatNumber) ??
      (clash ? t('modals.rename.fileExists', { name }) : null)
  } else {
    const parent = parentOf(target.path)
    const siblings = drive && !same(oldName) ? subFolders(drive, parent).map(baseName) : []
    problem = folderNameError(name, siblings, t, formatNumber)
  }

  const extChanged = isFile && !problem && ext(name) !== ext(oldName)
  const visibleError = (problem && name !== oldName ? problem : null) ?? renameError

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => !busy && onClose())}>
      <form
        ref={formRef}
        className="modal rename-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rename-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && !busy && onClose()}
        onSubmit={(e) => {
          e.preventDefault()
          if (!problem) onSubmit()
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2 id="rename-title">{isFile ? t('modals.rename.fileTitle') : t('modals.rename.folderTitle')}</h2>
        <label className="sr-only" htmlFor="rename-name">
          {t('modals.rename.newName')}
        </label>
        <input
          id="rename-name"
          className="key-input wide item-text"
          value={renameTo}
          maxLength={300}
          aria-invalid={visibleError ? 'true' : undefined}
          aria-describedby={visibleError ? 'rename-error' : undefined}
          onChange={(e) => setRenameTo(e.target.value)}
          onFocus={(e) => {
            const dot = isFile ? oldName.lastIndexOf('.') : -1
            e.target.setSelectionRange(0, dot > 0 ? dot : oldName.length)
          }}
          spellCheck={false}
          autoComplete="off"
        />
        <div className="inline-error">
          {visibleError && (
            <p className="error-text" id="rename-error" role="alert">
              <Icon name="alert" />
              {visibleError}
            </p>
          )}
        </div>
        {extChanged && (
          <p className="muted">
            {ext(name)
              ? t('modals.rename.extChanged', { from: ext(oldName) || t('modals.rename.extNone'), to: ext(name) })
              : t('modals.rename.extRemoved')}
          </p>
        )}
        {isFile && <p className="muted small-print">{t('modals.rename.shareNote')}</p>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" disabled={busy || !!problem || name === oldName}>
            {busy ? t('modals.rename.renaming') : t('common.rename')}
          </button>
        </div>
      </form>
    </div>
  )
}

export function MoveModal({
  target,
  drive,
  moveDest,
  setMoveDest,
  movePending,
  setMovePending,
  moveNewName,
  setMoveNewName,
  moveError,
  onClearError,
  busy,
  onSubmit,
  onClose,
}: {
  target: MoveTarget
  drive: DriveState
  moveDest: string | null
  setMoveDest: (p: string | null) => void
  movePending: string[]
  setMovePending: React.Dispatch<React.SetStateAction<string[]>>
  moveNewName: string | null
  setMoveNewName: (v: string | null) => void
  moveError: string | null
  onClearError?: () => void
  busy: boolean
  onSubmit: () => void
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const moveNewBtnRef = useRef<HTMLButtonElement>(null)
  const moveNewInputRef = useRef<HTMLInputElement>(null)
  const typeBufRef = useRef('')
  const typeAtRef = useRef(0)
  useModalLayer(formRef, {
    active: true,
    initialFocus: () => listRef.current?.querySelector<HTMLElement>('.move-opt[tabindex="0"]') ?? null,
  })
  const showMoveNewInput = moveNewName !== null
  useEffect(() => {
    if (showMoveNewInput) moveNewInputRef.current?.focus()
  }, [showMoveNewInput])
  const close = () => !busy && onClose()
  useSheetDrag(formRef, { active: !busy, onClose: close })
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
  const all = [...drive.paths, ...movePending]
  const children = (p: string) => all.filter((x) => parentOf(x) === p).map(baseName)
  const sourceFolders =
    target.kind === 'files' ? [...new Set(target.items.map((item) => item.folder))] : []
  const here =
    target.kind === 'folder'
      ? parentOf(target.path)
      : sourceFolders.length === 1
        ? sourceFolders[0]
        : null
  const blocked = (p: string) =>
    target.kind === 'folder' && (p === target.path || p.startsWith(`${target.path}/`))
  const movingItems =
    target.kind === 'files'
      ? target.items
          .map((item) => {
            const meta = drive.folders.get(item.folder)?.files.find((f) => f.id === item.id)
            return meta ? { meta, folder: item.folder } : null
          })
          .filter((x): x is { meta: FileMeta; folder: string } => x !== null)
      : []

  let problem: string | null = null
  if (moveDest !== null) {
    const where = moveDest === '' ? '' : baseName(moveDest)
    if (target.kind === 'folder') {
      const clash = children(moveDest).find((n) => same(n, baseName(target.path)))
      if (clash) {
        problem =
          where === ''
            ? t('modals.move.folderExistsInMyDrive', { name: clash })
            : t('modals.move.folderExistsIn', { name: clash, where })
      }
    } else {
      const taken = new Set((drive.folders.get(moveDest)?.files ?? []).map((f) => f.name.toLowerCase()))
      const clash = movingItems
        .filter((item) => item.folder !== moveDest)
        .find((item) => {
          const key = item.meta.name.toLowerCase()
          if (taken.has(key)) return true
          taken.add(key)
          return false
        })
      if (clash) {
        problem =
          where === ''
            ? t('modals.move.fileExistsInMyDrive', { name: clash.meta.name })
            : t('modals.move.fileExistsIn', { name: clash.meta.name, where })
      }
    }
  }

  const newName = moveNewName?.trim() ?? ''
  const parentForNew = moveDest ?? here ?? ''
  const parentLabel = parentForNew === '' ? t('common.myDrive') : baseName(parentForNew)
  const newFolderLabel =
    parentForNew === '' ? t('modals.move.newFolderInMyDrive') : t('modals.move.newFolderIn', { name: parentLabel })
  const newProblem =
    moveNewName === null || newName === ''
      ? null
      : folderNameError(newName, children(parentForNew), t, formatNumber, parentForNew === '' ? '' : parentLabel)

  const selectDest = (p: string) => {
    setMoveDest(p)
    onClearError?.()
  }

  const cancelNew = () => {
    flushSync(() => setMoveNewName(null))
    moveNewBtnRef.current?.focus()
  }

  const addNew = () => {
    if (busy || newName === '' || newProblem) return
    const p = parentForNew === '' ? newName : `${parentForNew}/${newName}`
    setMovePending((prev) => [...prev, p])
    setMoveDest(p)
    onClearError?.()
    setMoveNewName(null)
    requestAnimationFrame(() => {
      const selected = listRef.current?.querySelector<HTMLElement>('.move-opt.selected')
      selected?.scrollIntoView({ block: 'nearest' })
      selected?.focus()
    })
  }

  const onListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const list = listRef.current
    if (!list) return
    const items = Array.from(
      list.querySelectorAll<HTMLButtonElement>('.move-opt:not([aria-disabled="true"]):not(:disabled)')
    )
    if (items.length === 0) return
    const idx = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      let next = idx
      if (e.key === 'ArrowDown') next = idx < 0 ? 0 : Math.min(items.length - 1, idx + 1)
      else if (e.key === 'ArrowUp') next = idx < 0 ? items.length - 1 : Math.max(0, idx - 1)
      else if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = items.length - 1
      e.preventDefault()
      const targetBtn = items[next]
      if (!targetBtn) return
      const nextPath = targetBtn.dataset.movePath
      if (nextPath !== undefined) selectDest(nextPath)
      targetBtn.focus()
      targetBtn.scrollIntoView({ block: 'nearest' })
      return
    }
    if (
      (e.target as HTMLElement)?.matches?.('.move-opt') &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      const key = e.key.toLocaleLowerCase()
      const now = Date.now()
      if (now - typeAtRef.current > 600) typeBufRef.current = ''
      if (key === ' ' && !typeBufRef.current) return
      typeAtRef.current = now
      typeBufRef.current += key
      const textOf = (el: HTMLButtonElement) =>
        (el.querySelector('.move-name')?.textContent ?? el.textContent ?? '').trim().toLocaleLowerCase()
      const start = idx + (typeBufRef.current.length === 1 ? 1 : 0)
      const ordered = [...items.slice(start), ...items.slice(0, start)]
      let hit = ordered.find((el) => textOf(el).startsWith(typeBufRef.current))
      if (!hit && typeBufRef.current.length > 1 && key !== ' ') {
        typeBufRef.current = key
        const singleStart = idx + 1
        hit = [...items.slice(singleStart), ...items.slice(0, singleStart)].find((el) => textOf(el).startsWith(key))
      }
      e.preventDefault()
      if (hit) {
        const nextPath = hit.dataset.movePath
        if (nextPath !== undefined) selectDest(nextPath)
        hit.focus()
        hit.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  const options = ['', ...treeOrder(all)]
  const isOptionDisabled = (p: string) => (here !== null && p === here) || blocked(p)
  const firstEnabledOption = options.find((p) => !isOptionDisabled(p)) ?? null
  const rovingOption = moveDest !== null && !isOptionDisabled(moveDest) ? moveDest : firstEnabledOption
  const titleName = target.kind === 'folder' ? baseName(target.path) : target.label
  const moveListError = problem ?? moveError
  const inlineError = newProblem ?? problem ?? moveError

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(close)}>
      <form
        ref={formRef}
        className="modal move-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('modals.move.aria', { name: titleName })}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          e.preventDefault()
          e.stopPropagation()
          if (moveNewName !== null) cancelNew()
          else close()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (moveDest !== null && !problem) onSubmit()
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2>{t('modals.move.title', { name: titleName })}</h2>
        <div
          ref={listRef}
          className="move-list"
          role="listbox"
          aria-label={t('modals.move.destLabel')}
          onKeyDown={onListKeyDown}
        >
          {options.map((p) => {
            const isHere = here !== null && p === here
            const isPending = movePending.includes(p)
            const disabled = isOptionDisabled(p)
            const depth = p === '' ? 0 : p.split('/').length
            const optionName = p === '' ? t('common.myDrive') : baseName(p)
            const parentName = depth > 0 ? (parentOf(p) === '' ? t('common.myDrive') : baseName(parentOf(p))) : null
            const optionAriaLabel = parentName
              ? isHere
                ? t('modals.move.optionInParentCurrent', { name: optionName, parent: parentName })
                : isPending
                  ? t('modals.move.optionInParentNew', { name: optionName, parent: parentName })
                  : t('modals.move.optionInParent', { name: optionName, parent: parentName })
              : isHere
                ? t('modals.move.optionCurrent', { name: optionName })
                : optionName
            return (
              <button
                key={p || '(root)'}
                type="button"
                role="option"
                data-move-path={p}
                tabIndex={rovingOption === p ? 0 : -1}
                aria-selected={moveDest === p}
                aria-disabled={disabled ? 'true' : undefined}
                className={`move-opt${moveDest === p ? ' selected' : ''}`}
                style={{ '--depth': depth } as CSSProperties}
                disabled={busy}
                onClick={() => !disabled && selectDest(p)}
              >
                <FolderGlyph />
                <span className="sr-only">{optionAriaLabel}</span>
                <span className="move-name" aria-hidden="true">
                  {optionName}
                </span>
                {isHere && (
                  <span className="move-note" aria-hidden="true">
                    {t('modals.move.currentFolder')}
                  </span>
                )}
                {isPending && (
                  <span className="move-note" aria-hidden="true">
                    {t('modals.move.newBadge')}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        {moveNewName === null ? (
          <>
            <button
              ref={moveNewBtnRef}
              type="button"
              className="btn small move-new"
              disabled={busy}
              onClick={() => setMoveNewName('')}
            >
              <Icon name="folderPlus" />
              <span>{newFolderLabel}</span>
            </button>
            <div className="inline-error">
              {moveListError && (
                <p className="error-text" id="move-error" role="alert">
                  <Icon name="alert" />
                  {moveListError}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="form-field move-new-field">
            <label className="form-field-label" htmlFor="move-new-name">
              {newFolderLabel}
            </label>
            <div className="move-new-row">
              <input
                ref={moveNewInputRef}
                id="move-new-name"
                className="key-input item-text"
                placeholder={t('modals.move.folderPlaceholder')}
                value={moveNewName}
                maxLength={300}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={inlineError ? 'true' : undefined}
                aria-describedby={inlineError ? 'move-new-error' : undefined}
                onChange={(e) => setMoveNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return
                    addNew()
                  }
                }}
              />
              <button type="button" className="btn" disabled={busy || newName === '' || !!newProblem} onClick={addNew}>
                {t('common.add')}
              </button>
              <button
                type="button"
                className="btn ghost icon-only"
                aria-label={t('modals.move.cancelNewFolder')}
                title={t('modals.move.cancelNewFolder')}
                onClick={cancelNew}
              >
                <Icon name="close" />
              </button>
            </div>
            <div className="inline-error">
              {inlineError && (
                <p className="error-text" id="move-new-error" role="alert">
                  <Icon name="alert" />
                  {inlineError}
                </p>
              )}
            </div>
          </div>
        )}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" disabled={busy || moveDest === null || !!problem}>
            {busy ? t('modals.move.moving') : t('modals.move.moveHere')}
          </button>
        </div>
      </form>
    </div>
  )
}

export function DuplicateNamesModal({
  items,
  taken,
  dupNames,
  setDupNames,
  resolve,
}: {
  items: DupItem[]
  taken: Set<string>
  dupNames: string[]
  setDupNames: React.Dispatch<React.SetStateAction<string[]>>
  resolve: (c: DupChoice) => void
}) {
  const { t, tp, formatNumber } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  useModalLayer(formRef, { active: true })
  useSheetDrag(formRef, { onClose: () => resolve({ kind: 'cancel' }) })
  const anyReplaceable = items.some((it) => it.replaceable)
  const replaceableCount = items.filter((it) => it.replaceable).length
  const problems = dupNames.map((raw, j) => {
    const name = raw.trim()
    const k = name.toLowerCase()
    return (
      localizeNameProblem(fileNameProblem(name), t, formatNumber) ??
      (taken.has(k) ? t('modals.dup.existsInFolder', { name }) : null) ??
      (dupNames.some((o, x) => x !== j && o.trim().toLowerCase() === k)
        ? t('modals.dup.uniqueName')
        : null)
    )
  })
  const keepOk = problems.every((p) => p === null)
  const replaceOk = problems.every((p, j) => p === null || items[j].replaceable)
  const names = () => dupNames.map((n) => n.trim())

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => resolve({ kind: 'cancel' }))}>
      <form
        ref={formRef}
        className="modal dup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="taken-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && resolve({ kind: 'cancel' })}
        onSubmit={(e) => {
          e.preventDefault()
          if (keepOk) resolve({ kind: 'keep', names: names() })
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2 id="taken-title">
          {items.length === 1
            ? t('modals.dup.singleTitle', { name: items[0].name })
            : tp('modals.dup.multiTitle', items.length)}
        </h2>
        {items.length === 1 ? (
          <div className="form-field">
            <label className="form-field-label" htmlFor="taken-name-0">
              {t('modals.rename.newName')}
            </label>
            <input
              id="taken-name-0"
              className="key-input item-text"
              value={dupNames[0] ?? ''}
              maxLength={300}
              onChange={(e) => setDupNames((ns) => ns.map((n, x) => (x === 0 ? e.target.value : n)))}
              onFocus={(e) => {
                const dot = e.target.value.lastIndexOf('.')
                e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length)
              }}
              spellCheck={false}
              autoComplete="off"
            />
            {problems[0] && (
              <p className="error-text" role="alert">
                <Icon name="alert" />
                {problems[0]}
              </p>
            )}
          </div>
        ) : (
          <ul className="dup-list">
            {items.map((it, j) => (
              <li key={`${it.name}:${it.suggestion}`}>
                <label className="form-field-label" htmlFor={`taken-name-${j}`}>
                  {it.replaceable ? it.name : t('modals.dup.inUpload', { name: it.name })}
                </label>
                <input
                  id={`taken-name-${j}`}
                  className="key-input wide item-text"
                  aria-label={t('modals.dup.newNameFor', { name: it.name })}
                  value={dupNames[j] ?? ''}
                  maxLength={300}
                  onChange={(e) => setDupNames((ns) => ns.map((n, x) => (x === j ? e.target.value : n)))}
                  onFocus={(e) => {
                    const dot = e.target.value.lastIndexOf('.')
                    e.target.setSelectionRange(0, dot > 0 ? dot : e.target.value.length)
                  }}
                  spellCheck={false}
                  autoComplete="off"
                />
                {problems[j] && (
                  <p className="error-text" role="alert">
                    <Icon name="alert" />
                    {problems[j]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {anyReplaceable && (
          <p className="muted small-print">{tp('modals.dup.replaceNote', replaceableCount)}</p>
        )}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={() => resolve({ kind: 'cancel' })}>
            {t('common.cancel')}
          </button>
          <button className="btn" type="button" onClick={() => resolve({ kind: 'skip' })}>
            {t('modals.dup.skip')}
          </button>
          {anyReplaceable && (
            <button
              className="btn"
              type="button"
              disabled={!replaceOk}
              onClick={() => resolve({ kind: 'replace', names: names() })}
            >
              {t('modals.dup.replace')}
            </button>
          )}
          <button className="btn primary" type="submit" disabled={!keepOk}>
            {t('modals.dup.keepBoth')}
          </button>
        </div>
      </form>
    </div>
  )
}

export function PasswordModal({
  hasPassword,
  card,
  minPassword,
  pw1,
  setPw1,
  pw2,
  setPw2,
  pwError,
  busy,
  onSubmit,
  onClose,
}: {
  hasPassword: boolean | null
  card: AccountCard | null
  minPassword: number
  pw1: string
  setPw1: (v: string) => void
  pw2: string
  setPw2: (v: string) => void
  pwError: string | null
  busy: string | null
  onSubmit: () => void
  onClose: () => void
}) {
  const { t, formatNumber } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)
  useModalLayer(formRef, { active: true })
  useSheetDrag(formRef, { active: busy === null, onClose })
  const minText = formatNumber(minPassword)
  return (
    <div className="modal-backdrop" {...closeOnBackdrop(() => busy === null && onClose())}>
      <form
        ref={formRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pw-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && busy === null && onClose()}
        onSubmit={(e) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2 id="pw-title">{hasPassword ? t('modals.password.changeTitle') : t('modals.password.setTitle')}</h2>
        <p className="muted">
          {t(
            hasPassword
              ? card && !card.wrappedUnderSignature
                ? 'modals.password.descChangeNoSig'
                : 'modals.password.descChange'
              : card && !card.wrappedUnderSignature
                ? 'modals.password.descSetNoSig'
                : 'modals.password.descSet'
          )}
        </p>
        <div className="form-field">
          <label className="form-field-label" htmlFor="pw-new">
            {t('modals.password.newLabel', { min: minText })}
          </label>
          <input
            id="pw-new"
            className="key-input wide item-text"
            type="password"
            value={pw1}
            aria-invalid={pwError ? 'true' : undefined}
            aria-describedby={pwError ? 'pw-error' : undefined}
            onChange={(e) => setPw1(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div className="form-field">
          <label className="form-field-label" htmlFor="pw-again">
            {t('modals.password.confirmLabel')}
          </label>
          <input
            id="pw-again"
            className="key-input wide item-text"
            type="password"
            value={pw2}
            aria-invalid={pwError ? 'true' : undefined}
            aria-describedby={pwError ? 'pw-error' : undefined}
            onChange={(e) => setPw2(e.target.value)}
            autoComplete="new-password"
          />
        </div>
        <div className="inline-error">
          {pwError && (
            <p className="error-text" id="pw-error" role="alert">
              <Icon name="alert" />
              {pwError}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy !== null}>
            {t('common.cancel')}
          </button>
          <button className="btn primary" type="submit" disabled={busy !== null || !pw1 || !pw2}>
            {busy ?? (hasPassword ? t('modals.password.changeAction') : t('modals.password.setAction'))}
          </button>
        </div>
      </form>
    </div>
  )
}

export function AddFundsModal({
  standing,
  storageSignIn,
  onSignedIn,
  onPaid,
  onCopyAccountId,
  onClose,
  log,
}: {
  standing: Standing
  storageSignIn: StorageSignIn | null
  onSignedIn: (s: StorageSignIn | null) => void
  onPaid: () => void
  onCopyAccountId?: (id: string) => void
  onClose: () => void
  log: (msg: string) => void
}) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const [inCodeStep, setInCodeStep] = useState(false)
  useModalLayer(dialogRef, { active: true })
  useSheetDrag(dialogRef, { onClose })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal-backdrop" {...closeOnBackdrop(onClose)}>
      <div
        ref={dialogRef}
        className="modal funds-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('common.addFunds')}
        tabIndex={-1}
      >
        <div className="sheet-grab" aria-hidden="true" />
        <h2>{t('common.addFunds')}</h2>
        <AccountFunds
          accountId={standing.accountId}
          funded={standing.verdict === 'serve'}
          signIn={storageSignIn}
          onSignedIn={onSignedIn}
          onPaid={onPaid}
          onCopyAccountId={onCopyAccountId}
          onCodeStepChange={setInCodeStep}
          log={log}
          showAccountId
        />
        {!inCodeStep && (
          <div className="modal-actions">
            <button className="btn tray-close" type="button" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
