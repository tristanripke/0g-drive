import { useRef } from 'react'
import { useI18n } from './i18n'
import { Icon, KebabIcon, type IconName } from './icons'
import { useMenuButton } from './useMenuButton'
import { useModalLayer } from './useModalLayer'
import { useNarrowViewport } from './useNarrowViewport'
import { useSheetDrag } from './useSheetDrag'

export interface CommandItem {
  id: string
  label: string
  icon: IconName
  danger?: boolean
  disabled?: boolean
  /** false keeps the command inside the overflow menu only (not inline on hover) */
  inline?: boolean
  /** true hides the inline quick action below 820 px (kept in the overflow menu) */
  wide?: boolean
  title?: string
  // the name the assistant points at (data-guide)
  guide?: string
  run: () => void
}

export function ActionMenuButton({
  itemName,
  commands,
  getCommands,
  open,
  onToggle,
  onClose,
}: {
  itemName: string
  commands?: CommandItem[]
  getCommands?: () => CommandItem[]
  open: boolean
  onToggle: () => void
  onClose: () => void
}) {
  const { t } = useI18n()
  const narrow = useNarrowViewport()
  const scrimRef = useRef<HTMLButtonElement>(null)
  const menu = useMenuButton({ open, onOpenChange: (next) => (next ? onToggle() : onClose()) })

  useModalLayer(menu.menuProps.ref, {
    active: open && narrow,
    restoreFocus: () => false,
  })
  useSheetDrag(menu.menuProps.ref, {
    scrimRef,
    active: open && narrow,
    onClose: () => menu.close(),
  })

  const resolved = open ? (commands ?? getCommands?.() ?? []) : []
  const safe = resolved.filter((c) => !c.danger)
  const danger = resolved.filter((c) => c.danger)
  const item = (cmd: CommandItem) => (
    <button
      key={cmd.id}
      type="button"
      role="menuitem"
      className={cmd.danger ? 'danger' : undefined}
      disabled={cmd.disabled}
      title={cmd.title}
      onClick={(e) => {
        e.stopPropagation()
        menu.close()
        cmd.run()
      }}
    >
      <Icon name={cmd.icon} />
      {cmd.label}
    </button>
  )

  return (
    <span className="menu-anchor">
      <button
        {...menu.triggerProps}
        className="more-btn"
        type="button"
        aria-label={t('files.moreActionsFor', { name: itemName })}
        onClick={(e) => {
          // the row or the tile under the button must not open a preview
          e.stopPropagation()
          menu.triggerProps.onClick()
        }}
      >
        <KebabIcon />
      </button>
      {open && (
        <>
          <button
            ref={scrimRef}
            type="button"
            className="action-menu-backdrop"
            tabIndex={-1}
            aria-label={t('files.closeMenu')}
            onClick={(e) => {
              e.stopPropagation()
              menu.close()
            }}
          />
          <div {...menu.menuProps} role="menu" className="action-menu" aria-label={t('files.actionsFor', { name: itemName })}>
            <div className="sheet-grab" aria-hidden="true" />
            <p className="action-menu-title" aria-hidden="true" title={itemName}>
              {itemName}
            </p>
            {safe.map(item)}
            {safe.length > 0 && danger.length > 0 && <hr />}
            {danger.map(item)}
          </div>
        </>
      )}
    </span>
  )
}

export function RowCommands({
  itemName,
  commands,
  menuId,
  openMenuId,
  setOpenMenuId,
}: {
  itemName: string
  commands: CommandItem[]
  menuId: string
  openMenuId: string | null
  setOpenMenuId: (id: string | null) => void
}) {
  const { t } = useI18n()
  const isOpen = openMenuId === menuId
  const inlineCommands = commands.filter((cmd) => cmd.inline !== false)

  return (
    <div className="row-act-bar">
      <div className="row-act-icons" role="group" aria-label={t('files.actionsFor', { name: itemName })}>
        {inlineCommands.map((cmd) => (
          <button
            key={cmd.id}
            type="button"
            className={`more-btn tooltip-trigger${cmd.danger ? ' danger' : ''}${cmd.wide ? ' wide-only' : ''}`}
            aria-label={cmd.label}
            data-tip={cmd.label}
            data-guide={cmd.guide}
            title={cmd.title}
            disabled={cmd.disabled}
            onClick={(e) => {
              e.stopPropagation()
              cmd.run()
            }}
          >
            <Icon name={cmd.icon} />
          </button>
        ))}
      </div>
      <span className="row-more-btn">
        <ActionMenuButton
          itemName={itemName}
          commands={commands}
          open={isOpen}
          onToggle={() => setOpenMenuId(isOpen ? null : menuId)}
          onClose={() => setOpenMenuId(null)}
        />
      </span>
    </div>
  )
}
