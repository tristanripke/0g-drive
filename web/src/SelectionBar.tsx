import { memo, useEffect, useRef } from 'react'
import { useI18n } from './i18n'
import { Icon, type IconName } from './icons'

export const SelectionBar = memo(function SelectionBar({
  count,
  trash,
  readOnly,
  busy,
  tagOpen = false,
  onMove,
  onTag,
  onTrash,
  onRestore,
  onDeleteForever,
  onClear,
}: {
  count: number
  trash: boolean
  readOnly: boolean
  busy: boolean
  tagOpen?: boolean
  onMove: () => void
  onTag: () => void
  onTrash: () => void
  onRestore: () => void
  onDeleteForever: () => void
  onClear: () => void
}) {
  const { t, tp } = useI18n()
  const barRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (count === 0) return
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.key.toLowerCase() !== 's') return
      e.preventDefault()
      const first = barRef.current?.querySelector<HTMLButtonElement>('button')
      first?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [count])

  if (count === 0) return null

  // while the drive is busy an action is off but keeps the focus (aria-disabled): a disabled
  // button would drop the focus to the page
  const action = (
    name: string,
    icon: IconName,
    run: () => void,
    extra: { className?: string; haspopup?: boolean; expanded?: boolean } = {}
  ) => (
    <button
      className={`btn small tooltip-trigger${extra.className ? ` ${extra.className}` : ''}`}
      type="button"
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) run()
      }}
      aria-label={name}
      data-tip={name}
      aria-haspopup={extra.haspopup ? 'dialog' : undefined}
      aria-expanded={extra.haspopup ? extra.expanded : undefined}
    >
      <Icon name={icon} />
      <span className="label">{name}</span>
    </button>
  )

  return (
    <section
      className="selection-bar"
      ref={barRef}
      aria-label={t('files.selectionRegion')}
    >
      <span className="sel-count" aria-live="polite">
        {tp('files.selectedCount', count)}
      </span>
      {trash ? (
        <>
          {action(t('common.restore'), 'restore', onRestore)}
          {action(t('common.deleteForever'), 'deleteForever', onDeleteForever, { className: 'danger keep-label' })}
        </>
      ) : (
        <>
          {!readOnly && (
            <>
              {action(t('common.moveTo'), 'move', onMove)}
              {action(t('common.addTag'), 'tag', onTag, { haspopup: true, expanded: tagOpen })}
            </>
          )}
          {action(t('common.moveToTrash'), 'trash', onTrash, { className: 'danger' })}
        </>
      )}
      <button
        className="btn small ghost icon-only"
        type="button"
        onClick={onClear}
        aria-label={t('files.clearSelection')}
        title={t('files.clearSelection')}
      >
        <Icon name="close" />
      </button>
    </section>
  )
})
