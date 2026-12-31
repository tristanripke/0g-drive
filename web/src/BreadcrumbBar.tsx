// View toolbar: breadcrumb trail, place note, primary actions, optional type filter, and list/grid switch.
// A deep path folds so the bar keeps one row. Above 1100 px the whole path shows. A path of 4 or more
// levels shows `… / parent / current` up to 1100 px. A path of 3 or more levels shows `… / current`
// at 520 px and below. The … button opens a menu of the hidden folders.

import { Fragment, memo, useMemo, type ReactNode } from 'react'
import { useDropTargetActive, type InternalDragController } from './dragDrop'
import { useI18n } from './i18n'
import { Icon, MoreIcon } from './icons'
import { useMenuButton } from './useMenuButton'

export interface Crumb {
  label: string
  onClick?: () => void
  title?: string
  dropPath?: string
}

const CrumbDropButton = memo(function CrumbDropButton({
  crumb,
  dragDrop,
}: {
  crumb: Crumb
  dragDrop?: InternalDragController | null
}) {
  const dropKey = crumb.dropPath !== undefined ? `crumb:${crumb.dropPath}` : null
  const isDropTarget = useDropTargetActive(dragDrop, dropKey)
  const dropHandlers = useMemo(
    () =>
      dropKey !== null && crumb.dropPath !== undefined && dragDrop
        ? dragDrop.getDropHandlers(dropKey, crumb.dropPath)
        : undefined,
    [dropKey, crumb.dropPath, dragDrop]
  )
  return (
    <button
      type="button"
      className={`crumb${isDropTarget ? ' is-drop-target' : ''}`}
      data-drop-path={crumb.dropPath}
      onClick={crumb.onClick}
      title={crumb.title ?? crumb.label}
      {...dropHandlers}
    >
      <span className="crumb-text">{crumb.label}</span>
    </button>
  )
})

export const BreadcrumbBar = memo(function BreadcrumbBar({
  crumbs,
  place,
  placeId,
  placeClassName,
  actions,
  typeFilter,
  layout,
  onChooseLayout,
  dragDrop,
}: {
  crumbs: Crumb[]
  place?: ReactNode
  placeId?: string
  placeClassName?: string
  actions?: ReactNode
  typeFilter?: ReactNode
  layout?: 'list' | 'grid'
  onChooseLayout?: (l: 'list' | 'grid') => void
  dragDrop?: InternalDragController | null
}) {
  const { t } = useI18n()
  const menu = useMenuButton()
  const last = crumbs.length - 1
  const title = crumbs[last]?.label ?? t('common.myDrive')
  const folds = crumbs.length >= 3
  const deep = crumbs.length >= 4
  const sep = (
    <span className="crumb-sep" aria-hidden="true">
      /
    </span>
  )
  // the parent of the open folder hides only at 520 px and below, so its menu item shows only there
  const menuItem = (crumb: Crumb, near: boolean, key: string) => (
    <button
      key={key}
      type="button"
      role="menuitem"
      className={near ? 'crumb-near-item' : undefined}
      onClick={() => {
        menu.close()
        crumb.onClick?.()
      }}
    >
      <Icon name="folder" />
      <span>{crumb.label}</span>
    </button>
  )

  const renderCrumb = (crumb: Crumb, isLast: boolean) => {
    const label = <span className="crumb-text">{crumb.label}</span>
    if (isLast || !crumb.onClick) {
      return (
        <span
          className="crumb"
          aria-current={isLast ? 'page' : undefined}
          title={crumb.title ?? crumb.label}
          // the name of the place takes the focus when the user arrives at a new place
          tabIndex={isLast ? -1 : undefined}
          data-focus-place={isLast ? '' : undefined}
        >
          {label}
        </span>
      )
    }
    return <CrumbDropButton crumb={crumb} dragDrop={dragDrop} />
  }

  return (
    <section className={`action-bar${deep ? ' tree-deep-path' : ''}`}>
      <h1 className="sr-only">{title}</h1>
      <nav className="breadcrumb" aria-label={t('breadcrumb.label')}>
        {folds && (
          <span className="crumb-more">
            <button
              {...menu.triggerProps}
              type="button"
              className="crumb crumb-more-btn"
              aria-label={t('breadcrumb.showPath')}
              title={t('breadcrumb.showPath')}
            >
              <MoreIcon />
            </button>
            {sep}
          </span>
        )}
        {crumbs.map((crumb, index) => {
          const isLast = index === last
          const crumbKey = crumbs
            .slice(0, index + 1)
            .map((c) => c.label)
            .join('/')
          const fold = index < last - 1 ? 'crumb-far' : folds && index === last - 1 ? 'crumb-near' : ''
          return fold ? (
            <span key={crumbKey} className={fold}>
              {renderCrumb(crumb, isLast)}
              {!isLast && sep}
            </span>
          ) : (
            <Fragment key={crumbKey}>
              {renderCrumb(crumb, isLast)}
              {!isLast && sep}
            </Fragment>
          )
        })}
      </nav>
      {folds && menu.open && (
        <div {...menu.menuProps} role="menu" className="action-menu crumb-menu" aria-label={t('breadcrumb.showPath')}>
          {crumbs.slice(0, last - 1).map((crumb, index) =>
            menuItem(
              crumb,
              false,
              crumbs
                .slice(0, index + 1)
                .map((c) => c.label)
                .join('/')
            )
          )}
          {menuItem(crumbs[last - 1], true, 'near')}
        </div>
      )}
      {place && (
        <span className={`nav-place${placeClassName ? ` ${placeClassName}` : ''}`} id={placeId}>
          {place}
        </span>
      )}
      <div className="view-actions">
        {actions}
        {typeFilter}
        {layout && onChooseLayout && (
          <div className="layout-toggle" role="group" aria-label={t('breadcrumb.layout')}>
            <button
              type="button"
              className={layout === 'list' ? 'active' : ''}
              onClick={() => onChooseLayout('list')}
              title={t('breadcrumb.listView')}
              aria-label={t('breadcrumb.listView')}
              aria-pressed={layout === 'list'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <button
              type="button"
              className={layout === 'grid' ? 'active' : ''}
              onClick={() => onChooseLayout('grid')}
              title={t('breadcrumb.gridView')}
              aria-label={t('breadcrumb.gridView')}
              aria-pressed={layout === 'grid'}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
              </svg>
            </button>
          </div>
        )}
      </div>
    </section>
  )
})
