import { useI18n } from './i18n'
import { Icon } from './icons'

export function DropOverlay({
  active,
  canDrop,
  targetLabel,
  blockedText,
}: {
  active: boolean
  canDrop: boolean
  targetLabel: string
  blockedText?: string
}) {
  const { t } = useI18n()
  if (!active) return null
  return (
    <div className={`drop-overlay${canDrop ? '' : ' off'}`}>
      <div className="empty-state" role="status">
        <Icon name={canDrop ? 'upload' : 'blocked'} className="empty-glyph" strokeWidth="1.5" />
        <p>{canDrop ? t('files.dropToUpload', { target: targetLabel }) : (blockedText ?? t('files.dropOpenDrive'))}</p>
      </div>
    </div>
  )
}
