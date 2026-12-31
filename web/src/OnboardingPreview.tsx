// Decorative, inert sample drive rendered behind the onboarding start cards.
// All sample labels come from the i18n catalog and all sizes/dates go through
// the locale formatters.

import { FileIcon } from './fileIcons'
import { useI18n, type PlainMessageKey } from './i18n'
import { FolderGlyph, Icon, KebabIcon } from './icons'

interface SampleFolder {
  nameKey: PlainMessageKey
  folders: number
  files: number
  hasSub: boolean
}

interface SampleFile {
  nameKey: PlainMessageKey
  mime: string
  thumb?: 'dusk' | 'walk'
  bytes: number
  uploadedAt: number
}

const SAMPLE_FOLDERS: readonly SampleFolder[] = [
  { nameKey: 'preview.sample.folderContracts', folders: 0, files: 2, hasSub: false },
  { nameKey: 'preview.sample.folderPhotos', folders: 1, files: 14, hasSub: true },
  { nameKey: 'preview.sample.folderTaxes', folders: 0, files: 6, hasSub: false },
]

const SAMPLE_FILES: readonly SampleFile[] = [
  {
    nameKey: 'preview.sample.fileReport',
    mime: 'application/pdf',
    bytes: Math.round(2.4 * 1024 * 1024),
    uploadedAt: new Date(2026, 11, 14, 9, 41).getTime(),
  },
  {
    nameKey: 'preview.sample.fileDusk',
    mime: 'image/jpeg',
    thumb: 'dusk',
    bytes: Math.round(3.1 * 1024 * 1024),
    uploadedAt: new Date(2026, 11, 14, 9, 40).getTime(),
  },
  {
    nameKey: 'preview.sample.fileLease',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    bytes: Math.round(184.0 * 1024),
    uploadedAt: new Date(2026, 11, 13, 16, 12).getTime(),
  },
  {
    nameKey: 'preview.sample.fileBudget',
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: Math.round(96.5 * 1024),
    uploadedAt: new Date(2026, 11, 13, 16, 11).getTime(),
  },
  {
    nameKey: 'preview.sample.fileOffsite',
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    bytes: Math.round(12.8 * 1024 * 1024),
    uploadedAt: new Date(2026, 11, 12, 11, 5).getTime(),
  },
  {
    nameKey: 'preview.sample.fileWalk',
    mime: 'image/jpeg',
    thumb: 'walk',
    bytes: Math.round(2.7 * 1024 * 1024),
    uploadedAt: new Date(2026, 11, 12, 10, 58).getTime(),
  },
  {
    nameKey: 'preview.sample.fileNotes',
    mime: 'text/markdown',
    bytes: Math.round(4.2 * 1024),
    uploadedAt: new Date(2026, 11, 11, 18, 20).getTime(),
  },
  {
    nameKey: 'preview.sample.fileBackup',
    mime: 'application/zip',
    bytes: Math.round(48.0 * 1024 * 1024),
    uploadedAt: new Date(2026, 11, 10, 8, 2).getTime(),
  },
]

function CheckGlyph() {
  return (
    <svg className="sample-drive-box" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="4.5" />
    </svg>
  )
}

export function OnboardingPreview() {
  const { t, tp, formatBytes, formatDate, formatDateTime, formatNumber } = useI18n()

  const folderSummary = (folders: number, files: number) =>
    folders > 0
      ? t('format.folderSummaryTwo', {
          folders: tp('common.folderCount', folders),
          files: tp('common.fileCount', files),
        })
      : tp('common.fileCount', files)

  const setInert = (el: HTMLDivElement | null) => {
    if (!el) return
    el.inert = true
    el.setAttribute('inert', '')
  }

  return (
    <div className="sample-drive" aria-hidden="true" ref={setInert}>
      <div className="sample-drive-col">
        <div className="sample-drive-head-gap" />
        <div className="sample-drive-stage">
          <div className="sample-drive-body">
            <div className="sample-drive-side">
              <div className="sample-drive-nav sample-drive-nav-on">
                <FolderGlyph />
                <span>{t('common.myDrive')}</span>
              </div>
              <div className="sample-drive-tree">
                {SAMPLE_FOLDERS.map((folder) => {
                  const name = t(folder.nameKey)
                  return (
                    <div key={folder.nameKey} className="sample-drive-tree-row">
                      <span className="sample-drive-caret">{folder.hasSub ? <Icon name="chevron" /> : null}</span>
                      <FolderGlyph />
                      <span>{name}</span>
                    </div>
                  )
                })}
              </div>
              <div className="sample-drive-nav">
                <Icon name="tag" className="tree-folder-ico" />
                <span>{t('nav.tags')}</span>
              </div>
              <div className="sample-drive-nav">
                <Icon name="trash" className="tree-folder-ico" />
                <span>{t('nav.trash')}</span>
                <span className="sample-drive-count">{formatNumber(3)}</span>
              </div>
              <div className="sample-drive-nav">
                <Icon name="activity" className="tree-folder-ico" />
                <span>{t('nav.activity')}</span>
              </div>
              <div className="sample-drive-nav-end">
                <div className="sample-drive-nav">
                  <Icon name="gear" className="tree-folder-ico" />
                  <span>{t('nav.settings')}</span>
                </div>
              </div>
            </div>

            <div className="sample-drive-files">
              <div className="sample-drive-bar">
                <span className="sample-drive-crumb">{t('common.myDrive')}</span>
                <div className="sample-drive-actions">
                  <div className="sample-drive-desk-btns">
                    <span className="sample-drive-btn sample-drive-btn-primary">
                      <Icon name="upload" />
                      <span>{t('files.upload')}</span>
                    </span>
                    <span className="sample-drive-btn">
                      <Icon name="folderPlus" />
                      <span>{t('files.newFolder')}</span>
                    </span>
                  </div>
                  <div className="sample-drive-views">
                    <span className="sample-drive-view on">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 6h16M4 12h16M4 18h16" />
                      </svg>
                    </span>
                    <span className="sample-drive-view">
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
                      </svg>
                    </span>
                  </div>
                </div>
              </div>

              <div className="sample-drive-sec">{t('files.folders')}</div>
              <div className="sample-drive-rows">
                {SAMPLE_FOLDERS.map((folder) => {
                  const name = t(folder.nameKey)
                  const summary = folderSummary(folder.folders, folder.files)
                  return (
                    <div key={folder.nameKey} className="sample-drive-row sample-drive-row-folder">
                      <span className="sample-drive-check-slot" />
                      <span className="sample-drive-mark">
                        <FolderGlyph />
                      </span>
                      <span className="sample-drive-name">
                        <span className="sample-drive-title">{name}</span>
                        <span className="sample-drive-meta">{summary}</span>
                      </span>
                      <span className="sample-drive-size" />
                      <span className="sample-drive-date" />
                      <span className="sample-drive-acts">
                        <span className="sample-drive-act">
                          <Icon name="move" />
                        </span>
                        <span className="sample-drive-act">
                          <Icon name="rename" />
                        </span>
                      </span>
                      <span className="sample-drive-more">
                        <KebabIcon />
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="sample-drive-rows sample-drive-file-rows">
                <div className="sample-drive-row sample-drive-row-head">
                  <CheckGlyph />
                  <span />
                  <span>{t('files.col.name')}</span>
                  <span>{t('files.col.size')}</span>
                  <span className="sample-drive-sorted">
                    {t('files.col.uploaded')}
                    <Icon name="sortDown" className="ico sample-drive-sort-ico" />
                  </span>
                  <span />
                </div>
                {SAMPLE_FILES.map((file) => {
                  const name = t(file.nameKey)
                  const sizeText = formatBytes(file.bytes)
                  const dayText = formatDate(file.uploadedAt)
                  const dateTimeText = formatDateTime(file.uploadedAt)
                  return (
                    <div key={file.nameKey} className="sample-drive-row">
                      <CheckGlyph />
                      <span className="sample-drive-mark">
                        {file.thumb ? (
                          <span className={`sample-drive-thumb sample-drive-thumb-${file.thumb}`} />
                        ) : (
                          <FileIcon meta={{ name, mime: file.mime }} />
                        )}
                      </span>
                      <span className="sample-drive-name">
                        <span className="sample-drive-title">{name}</span>
                        <span className="sample-drive-sub">
                          {t('files.metaSizeDate', { size: sizeText, date: dayText })}
                        </span>
                      </span>
                      <span className="sample-drive-size">{sizeText}</span>
                      <span className="sample-drive-date">{dateTimeText}</span>
                      <span className="sample-drive-acts">
                        <span className="sample-drive-act">
                          <Icon name="download" />
                        </span>
                        <span className="sample-drive-act">
                          <Icon name="share" />
                        </span>
                        <span className="sample-drive-act">
                          <Icon name="move" />
                        </span>
                        <span className="sample-drive-act">
                          <Icon name="rename" />
                        </span>
                      </span>
                      <span className="sample-drive-more">
                        <KebabIcon />
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="sample-drive-fab">
            <span className="sample-drive-btn sample-drive-fab-folder">
              <Icon name="folderPlus" />
            </span>
            <span className="sample-drive-btn sample-drive-btn-primary sample-drive-fab-upload">
              <Icon name="upload" />
              <span>{t('files.upload')}</span>
            </span>
          </div>
        </div>
        <div className="sample-drive-veil" aria-hidden="true" />
      </div>
    </div>
  )
}
