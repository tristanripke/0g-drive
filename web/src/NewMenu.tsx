// Sidebar New button (desktop and tablet): a menu with New folder and Upload files.
// Phones keep the floating New folder and Upload buttons instead.

import { useId } from 'react'
import { useI18n } from './i18n'
import { Icon } from './icons'
import { useMenuButton } from './useMenuButton'

export interface NewMenuProps {
  onNewFolder: () => void
  onUploadFiles: () => void
  newFolderDisabled: boolean
  /** uploads are paused: Upload files shows as off and is described by the reason. The arrow keys skip it, and a click shows the notice */
  uploadOff: { reason: string; onPress: () => void } | null
}

export function NewMenu({ onNewFolder, onUploadFiles, newFolderDisabled, uploadOff }: NewMenuProps) {
  const { t } = useI18n()
  const reasonId = useId()
  const menu = useMenuButton()

  return (
    <div className="nav-new">
      <div className="new-menu-wrap">
        <button {...menu.triggerProps} className="new-btn" type="button" data-guide="new">
          <Icon name="plus" />
          <span>{t('nav.new')}</span>
        </button>
        {menu.open && (
          <div {...menu.menuProps} role="menu" className="action-menu new-menu" aria-label={t('nav.new')}>
            <button
              type="button"
              role="menuitem"
              aria-disabled={newFolderDisabled ? 'true' : undefined}
              onClick={() => {
                if (newFolderDisabled) return
                menu.close()
                onNewFolder()
              }}
            >
              <Icon name="folderPlus" />
              {t('files.newFolder')}
            </button>
            <button
              type="button"
              role="menuitem"
              aria-disabled={uploadOff ? 'true' : undefined}
              aria-describedby={uploadOff ? reasonId : undefined}
              onClick={() => {
                if (uploadOff) {
                  uploadOff.onPress()
                  return
                }
                menu.close()
                onUploadFiles()
              }}
            >
              <Icon name="upload" />
              {t('nav.uploadFiles')}
            </button>
          </div>
        )}
        {uploadOff && (
          <span id={reasonId} hidden>
            {uploadOff.reason}
          </span>
        )}
      </div>
      <div className="nav-rule" aria-hidden="true" />
    </div>
  )
}
