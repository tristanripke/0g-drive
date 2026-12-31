import { memo } from 'react'
import { fmtDay, fmtTime } from './format'
import { useI18n, type MessageParams, type PlainMessageKey } from './i18n'
import { Icon, IconBadge, type IconName } from './icons'

export type ActivityEntry = {
  id: number
  ts: number
  icon: IconName
  itemName?: string
  itemFolder?: string
  failed?: boolean
  detail?: string
  action?: 'add-funds'
} & (
  | { text: string; messageKey?: undefined; messageParams?: undefined }
  | { text?: undefined; messageKey: PlainMessageKey; messageParams?: MessageParams }
)

// the colour of an entry's badge says what kind of change it was
const KINDS: Partial<Record<IconName, 'added' | 'shared'>> = {
  check: 'added',
  restore: 'added',
  folder: 'added',
  folderPlus: 'added',
  share: 'shared',
}

const kindOf = (entry: ActivityEntry) => (entry.failed ? 'failed' : (KINDS[entry.icon] ?? 'changed'))

// the entries of one calendar day, newest first as they come
function byDay(entries: ActivityEntry[]): { key: string; ts: number; entries: ActivityEntry[] }[] {
  const days: { key: string; ts: number; entries: ActivityEntry[] }[] = []
  for (const entry of entries) {
    const key = new Date(entry.ts).toDateString()
    let last = days.at(-1)
    if (!last || last.key !== key) {
      last = { key, ts: entry.ts, entries: [] }
      days.push(last)
    }
    last.entries.push(entry)
  }
  return days
}

export const ActivityView = memo(function ActivityView({
  entries,
  failuresOnly,
  onOpenFolder,
  onAddFunds,
}: {
  entries: ActivityEntry[]
  failuresOnly: boolean
  onOpenFolder: (folder: string) => void
  onAddFunds: () => void
}) {
  const { t, renderWithSlots } = useI18n()
  const shown = failuresOnly ? entries.filter((e) => e.failed) : entries

  if (shown.length === 0) {
    return (
      <div className="empty-state">
        <Icon name="activity" className="empty-glyph" strokeWidth="1.5" />
        <p>{failuresOnly ? t('activity.emptyFailures') : t('activity.emptyAll')}</p>
      </div>
    )
  }

  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toDateString()
  const dayTitle = (day: { key: string; ts: number }) =>
    day.key === today ? t('activity.today') : day.key === yesterday ? t('activity.yesterday') : fmtDay(day.ts)

  return (
    <div className="activity-view">
      {byDay(shown).map((day, index) => (
        <section key={day.key} className="activity-day" aria-labelledby={`activity-day-${index}`}>
          <h2 className="activity-head" id={`activity-day-${index}`}>
            {dayTitle(day)}
          </h2>
          <ul className="activity-list">
            {day.entries.map((entry) => (
              <li key={entry.id} className={`activity-entry ${kindOf(entry)}`}>
                <IconBadge name={entry.icon} className="ficon activity-badge" />
                <div className="activity-text">
                  <p>
                    {entry.messageKey
                      ? renderWithSlots(
                          entry.messageKey,
                          {
                            item:
                              entry.itemName && entry.itemFolder !== undefined ? (
                                <button
                                  type="button"
                                  className="link activity-item"
                                  onClick={() => {
                                    if (entry.itemFolder !== undefined) onOpenFolder(entry.itemFolder)
                                  }}
                                >
                                  <strong>{entry.itemName}</strong>
                                </button>
                              ) : (
                                <strong>{entry.itemName ?? ''}</strong>
                              ),
                          },
                          entry.messageParams
                        )
                      : entry.text}
                  </p>
                  {(entry.detail || entry.action === 'add-funds') && (
                    <p className="activity-more">
                      {entry.action === 'add-funds'
                        ? renderWithSlots(
                            entry.detail ? 'activity.addFundsWithDetail' : 'activity.addFundsThenRetry',
                            {
                              action: (
                                <button type="button" className="link" onClick={onAddFunds}>
                                  {t('common.addFunds')}
                                </button>
                              ),
                            },
                            entry.detail ? { detail: entry.detail } : undefined
                          )
                        : entry.detail}
                    </p>
                  )}
                </div>
                <time dateTime={new Date(entry.ts).toISOString()}>{fmtTime(entry.ts)}</time>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
})
