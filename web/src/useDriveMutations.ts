import { useCallback, useState } from 'react'
import {
  buildShareLink,
  bytesToHex,
  decryptDownloaded,
  emptyCategories,
  hexToBytes,
  TRASH_PATH,
  unwrapFileKey,
  type DriveCategories,
  type DriveState,
  type DriveStore,
  type DownloadOpts,
  type FileMeta,
} from '@0gdrive/core'
import { addOwn, pin, removeOwn, renameOwn, TOPICS, type Category } from './ai/categories'
import { entryForRename } from './ai/client'
import { askConfirm, askText } from './AskDialog'
import {
  showDeleted,
  showFolderCreated,
  showFolderMoved,
  showFolderRenamed,
  showFolderTrashed,
  showMoved,
  showRenamed,
  showRestored,
  showTrashed,
  type Change,
  type Queued,
} from './changes'
import { canDropOnFolder, parentFolderPath, type InternalDragPayload } from './dragDrop'
import type { MoveTarget, RenameTarget } from './DriveModals'
import { FILE_CACHE_MAX_BYTES, cachedOrDownload, fileCacheKey, getCachedFile } from './fileCache'
import { baseName, fmtDateTime, subFolders } from './format'
import { categoryLabel, useI18n, type PlainMessageKey } from './i18n'
import { fileOf, saveBytes, saveFile, type Saved } from './saveFile'
import type { NavView } from './Sidebar'
import type { FileHit } from './SmartSearch'
import type { TagBatchChanges } from './TagPickerDialog'
import type { ToastKind, ToastMsg } from './Toast'
import type { DriveGrouping } from './useCategories'
import type { RecordActivityFn } from './useUploadQueue'
import { backendFor, SHARE_DAYS, shareGrant } from './v2drive'
import type { WalletState } from './wallet'

type MutationActivityEntry = Parameters<RecordActivityFn>[0] & {
  messageKey?: PlainMessageKey
}

interface FileSystemWritableLike {
  write(data: Uint8Array): Promise<void>
  close(): Promise<void>
}

declare global {
  interface Window {
    showSaveFilePicker?: (opts?: {
      suggestedName?: string
      types?: Array<{ description: string; accept: Record<string, string[]> }>
    }) => Promise<{ createWritable: () => Promise<FileSystemWritableLike> }>
  }
}

export function useDriveMutations({
  wallet,
  masterKeyHex,
  drive,
  driveRef,
  storeRef,
  currentPath,
  setCurrentPath,
  setExpandedFolders,
  view,
  setView,
  setNavOpen,
  readOnly,
  busy,
  changesAdd,
  failed,
  recordActivity,
  showToast,
  closeToastKind,
  announceStatus,
  clearSelection,
  selectedIds,
  selectedSet,
  searchModeRef,
  smartResultsRef,
  catsRef,
}: {
  wallet: WalletState | null
  masterKeyHex: string | null
  drive: DriveState | null
  driveRef: React.MutableRefObject<DriveState | null>
  storeRef: React.MutableRefObject<DriveStore | null>
  currentPath: string
  setCurrentPath: React.Dispatch<React.SetStateAction<string>>
  setExpandedFolders: React.Dispatch<React.SetStateAction<string[]>>
  view: NavView
  setView: React.Dispatch<React.SetStateAction<NavView>>
  setNavOpen: React.Dispatch<React.SetStateAction<boolean>>
  readOnly: boolean
  busy: string | null
  changesAdd: (c: Change) => Queued
  failed: (what: string) => (err: Error) => void
  recordActivity: (entry: MutationActivityEntry) => void
  showToast: (t: ToastMsg) => number
  closeToastKind: (kind: ToastKind) => void
  announceStatus: (msg: string) => void
  clearSelection: () => void
  selectedIds: string[]
  selectedSet: ReadonlySet<string>
  searchModeRef: React.RefObject<boolean>
  smartResultsRef: React.MutableRefObject<FileHit[] | null>
  catsRef: React.MutableRefObject<DriveGrouping | null>
}) {
  const { t, tp, formatNumber } = useI18n()

  const [shareFor, setShareFor] = useState<FileMeta | null>(null)
  const [shareFolder, setShareFolder] = useState('')
  const [shareExpiresAt, setShareExpiresAt] = useState<number | null>(null)
  const [shareLink, setShareLink] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState<string | null>(null)
  const [shareDays, setShareDays] = useState<number>(SHARE_DAYS[0])
  const [shareError, setShareError] = useState<string | null>(null)

  const [renameFor, setRenameFor] = useState<RenameTarget | null>(null)
  const [renameTo, setRenameTo] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)

  const [moveFor, setMoveFor] = useState<MoveTarget | null>(null)
  const [moveDest, setMoveDest] = useState<string | null>(null)
  const [movePending, setMovePending] = useState<string[]>([])
  const [moveNewName, setMoveNewName] = useState<string | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)

  const [newFolderOpen, setNewFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [newFolderError, setNewFolderError] = useState<string | null>(null)

  // Download and read bytes

  const fileKeyFor = useCallback(
    async (meta: FileMeta): Promise<Uint8Array | null> => {
      if (!masterKeyHex) return null
      if (meta.wrappedKey) {
        try {
          return await unwrapFileKey(hexToBytes(masterKeyHex), meta.wrappedKey)
        } catch (err) {
          recordActivity({
            icon: 'alert',
            failed: true,
            text: t('app.file.decryptKeyFailed', { name: meta.name }),
            detail: (err as Error).message,
          })
          return null
        }
      }
      return hexToBytes(masterKeyHex)
    },
    [masterKeyHex, recordActivity, t]
  )

  const readFile = useCallback(
    (meta: FileMeta, opts?: DownloadOpts) => {
      if (storeRef.current) return storeRef.current.backend.download(meta, opts)
      if (!masterKeyHex) return Promise.reject(new Error(t('app.file.openDriveToRead')))
      return backendFor(hexToBytes(masterKeyHex)).download(meta, opts)
    },
    [masterKeyHex, storeRef, t]
  )

  const loadBytes = useCallback(
    async (meta: FileMeta, onProgress?: (msg: string, pct?: number) => void) => {
      const fileKey = meta.encryption === 'none' ? null : await fileKeyFor(meta)
      if (meta.encryption !== 'none' && !fileKey) throw new Error(t('app.file.cannotUnwrap'))
      if (meta.rootHashes.length === 1 && meta.size <= FILE_CACHE_MAX_BYTES) {
        const raw = await cachedOrDownload(fileCacheKey(meta.rootHashes), async () =>
          (await readFile(meta, { onProgress })).data
        )
        if (!fileKey) return raw
        const { data, decrypted } = decryptDownloaded(raw, { symmetricKey: fileKey })
        if (!decrypted) throw new Error(t('app.file.decryptionFailed'))
        return data
      }
      const { data, decrypted } = await readFile(meta, {
        decryption: fileKey ? { symmetricKey: fileKey } : undefined,
        onProgress,
      })
      if (fileKey && !decrypted) throw new Error(t('app.file.decryptionFailed'))
      return data
    },
    [fileKeyFor, readFile, t]
  )

  const saved = useCallback(
    (result: Saved, data: Uint8Array, meta: FileMeta) => {
      if (result === 'needs-tap') {
        closeToastKind('download')
        showToast({
          kind: 'save',
          text: t('app.download.ready', { name: meta.name }),
          action: { label: t('common.save'), run: () => void saveFile(fileOf(data, meta.name, meta.mime)) },
          ms: 60_000,
        })
      } else if (result === 'cancelled') {
        closeToastKind('download')
      } else {
        showToast({ kind: 'download', text: t('app.download.done', { name: meta.name }) })
      }
    },
    [showToast, closeToastKind, t]
  )

  const download = useCallback(
    async (meta: FileMeta) => {
      if (!wallet) return
      const fileKey = meta.encryption === 'none' ? null : await fileKeyFor(meta)
      if (meta.encryption !== 'none' && !fileKey) return
      showToast({
        kind: 'download',
        text: t('app.download.progress', { name: meta.name, percent: formatNumber(0) }),
        progress: 0,
      })
      try {
        // Reuse the local encrypted file cache when present (instant decrypt, zero re-download).
        let cachedPlain: Uint8Array | null = null
        if (meta.rootHashes.length === 1 && meta.size <= FILE_CACHE_MAX_BYTES) {
          const cachedRaw = await getCachedFile(fileCacheKey(meta.rootHashes)).catch(() => null)
          if (cachedRaw) {
            if (!fileKey) {
              cachedPlain = cachedRaw
            } else {
              const { data, decrypted } = decryptDownloaded(cachedRaw, { symmetricKey: fileKey })
              if (decrypted) cachedPlain = data
            }
          }
        }

        let lastDownloadPct = 0
        const reportDownloadProgress = (_msg: string, pct?: number) => {
          const p = Math.round(pct ?? 0)
          if (p === lastDownloadPct) return
          lastDownloadPct = p
          showToast({
            kind: 'download',
            text: t('app.download.progress', { name: meta.name, percent: formatNumber(p) }),
            progress: p,
          })
        }

        if (window.showSaveFilePicker) {
          const handle = await window.showSaveFilePicker({ suggestedName: meta.name })
          const writable = await handle.createWritable()
          if (cachedPlain) {
            await writable.write(cachedPlain)
            await writable.close()
          } else {
            let chain = Promise.resolve()
            await readFile(meta, {
              decryption: fileKey ? { symmetricKey: fileKey } : undefined,
              onProgress: reportDownloadProgress,
              onPlainChunk: (chunk) => {
                chain = chain.then(() => writable.write(chunk))
              },
            })
            await chain
            await writable.close()
          }
          showToast({ kind: 'download', text: t('app.download.done', { name: meta.name }) })
        } else if (cachedPlain) {
          saved(await saveBytes(cachedPlain, meta.name, meta.mime), cachedPlain, meta)
        } else {
          const { data, decrypted } = await readFile(meta, {
            decryption: fileKey ? { symmetricKey: fileKey } : undefined,
            onProgress: reportDownloadProgress,
          })
          if (fileKey && !decrypted) {
            throw new Error(t('app.file.decryptionFailed'))
          }
          saved(await saveBytes(data, meta.name, meta.mime), data, meta)
        }
      } catch (err) {
        closeToastKind('download')
        if ((err as { name?: string })?.name === 'AbortError') return
        recordActivity({
          icon: 'alert',
          failed: true,
          text: t('app.download.failed', { name: meta.name }),
          detail: (err as Error).message,
        })
        showToast({
          kind: 'error',
          text: t('app.download.failed', { name: meta.name }),
          error: true,
          action: { label: t('common.tryAgain'), run: () => void download(meta) },
        })
      }
    },
    [wallet, fileKeyFor, readFile, saved, showToast, closeToastKind, recordActivity, t, formatNumber]
  )

  // Sharing

  const openShare = useCallback(
    (meta: FileMeta, folder?: string) => {
      let resolved = folder
      if (resolved === undefined && drive) {
        for (const [p, f] of drive.folders) {
          if (f?.files.some((item) => item.id === meta.id)) {
            resolved = p
            break
          }
        }
      }
      setShareFor(meta)
      setShareFolder(resolved ?? currentPath)
      setShareDays(SHARE_DAYS[0])
      setShareLink(null)
      setShareExpiresAt(null)
      setShareError(null)
    },
    [drive, currentPath]
  )

  const doShare = useCallback(async () => {
    if (!shareFor || !masterKeyHex) return
    setShareBusy(t('share.creating'))
    setShareError(null)
    setShareLink(null)
    try {
      const fileKey = await fileKeyFor(shareFor)
      if (!fileKey) throw new Error(t('app.file.cannotUnwrap'))
      const base = `${window.location.origin}${window.location.pathname}`
      const { grant, expiresAt } = await shareGrant(hexToBytes(masterKeyHex), shareFor.rootHashes, shareDays)
      const link = `${base}${buildShareLink({
        v: 1,
        n: shareFor.name,
        m: shareFor.mime,
        z: shareFor.size,
        r: shareFor.rootHashes,
        q: [],
        k: bytesToHex(fileKey),
        g: grant,
        x: expiresAt,
      })}`
      setShareLink(link)
      setShareExpiresAt(expiresAt)
      recordActivity({
        icon: 'share',
        itemName: shareFor.name,
        itemFolder: shareFolder,
        messageKey: 'app.share.createdActivity',
        messageParams: { date: fmtDateTime(expiresAt) },
      })
    } catch (err) {
      setShareError((err as Error).message)
    } finally {
      setShareBusy(null)
    }
  }, [shareFor, shareFolder, masterKeyHex, fileKeyFor, shareDays, recordActivity, t])

  // File and folder CRUD

  const restoreFiles = useCallback(
    (metas: FileMeta[]) => {
      const store = storeRef.current
      if (!store || metas.length === 0) return
      const one = metas.length === 1 ? metas[0] : null
      const what = one ? one.name : tp('common.fileCount', metas.length)
      changesAdd({
        label: t('app.restore.working', { what }),
        shows: (d) => showRestored(d, metas),
        run: async () => {
          const renamed = await store.restoreRecords(metas.map((m) => m.id))
          if (one) {
            const where = one.originalPath || t('common.myDrive')
            recordActivity({
              icon: 'restore',
              itemName: one.name,
              itemFolder: one.originalPath ?? '',
              messageKey: renamed.length > 0 ? 'app.restore.restoredAs' : 'app.restore.restoredTo',
              messageParams: renamed.length > 0 ? { where, name: renamed[0].to } : { where },
            })
          } else {
            recordActivity({ icon: 'restore', text: t('app.restore.manyRestored', { what }) })
          }
        },
        failed: failed(t('app.restore.failed', { what })),
      }).done.catch(() => undefined)
      showToast({ kind: 'confirm', text: t('app.restore.toast', { what }) })
    },
    [storeRef, changesAdd, recordActivity, failed, showToast, t, tp]
  )

  const restoreFile = useCallback((meta: FileMeta) => restoreFiles([meta]), [restoreFiles])

  const trashFiles = useCallback(
    (path: string, metas: FileMeta[]) => {
      const store = storeRef.current
      if (!store || metas.length === 0) return
      const what = metas.length === 1 ? metas[0].name : tp('common.fileCount', metas.length)
      const queued = changesAdd({
        label: t('app.trash.moving', { what }),
        shows: (d) => showTrashed(d, path, metas),
        run: async () => {
          await store.removeFileRecords(path, metas.map((m) => m.id), true)
          recordActivity({ icon: 'trash', text: t('app.trash.movedActivity', { what }) })
        },
        failed: failed(t('app.trash.moveFailed', { what })),
      })
      queued.done.catch(() => undefined)
      showToast({
        kind: 'undo',
        text: t('app.trash.movedToast', { what }),
        action: {
          label: t('common.undo'),
          run: () => queued.cancel() || restoreFiles(metas.map((m) => ({ ...m, originalPath: path }))),
        },
      })
    },
    [storeRef, changesAdd, recordActivity, failed, showToast, restoreFiles, t, tp]
  )

  const deleteFiles = useCallback(
    (metas: FileMeta[], done: string) => {
      const store = storeRef.current
      if (!store || metas.length === 0) return
      const what = metas.length === 1 ? metas[0].name : tp('common.fileCount', metas.length)
      const ids = metas.map((m) => m.id)
      changesAdd({
        label: t('app.delete.working', { what }),
        shows: (d) => showDeleted(d, ids),
        run: async () => {
          await store.removeFileRecords(TRASH_PATH, ids, false)
          recordActivity({ icon: 'deleteForever', text: done })
        },
        failed: failed(t('app.delete.failed', { what })),
      }).done.catch(() => undefined)
      showToast({ kind: 'confirm', text: t('app.delete.toast', { what }) })
    },
    [storeRef, changesAdd, recordActivity, failed, showToast, t, tp]
  )

  const deleteFileForever = useCallback(
    async (meta: FileMeta) => {
      if (
        await askConfirm({
          title: t('app.delete.confirmOneTitle', { name: meta.name }),
          message: t('app.delete.confirmOneMessage'),
          action: t('common.deleteForever'),
          danger: true,
        })
      ) {
        deleteFiles([meta], t('app.delete.doneOne', { name: meta.name }))
      }
    },
    [deleteFiles, t]
  )

  const moveFiles = useCallback(
    (groups: Array<{ from: string; metas: FileMeta[] }>, to: string, label: string, undo = true) => {
      const store = storeRef.current
      const nonEmpty = groups.filter((g) => g.from !== to && g.metas.length > 0)
      if (!store || nonEmpty.length === 0) return
      const where = to === '' ? t('common.myDrive') : baseName(to)
      const movedMessage = t('app.move.toast', { what: label, where })
      const queued = changesAdd({
        label: t('app.move.working', { what: label }),
        shows: (d) => nonEmpty.reduce((acc, g) => showMoved(acc, g.from, g.metas, to), d),
        run: async () => {
          for (const g of nonEmpty) {
            await store.moveRecords(
              g.from,
              g.metas.map((m) => ({ id: m.id, to })),
              { refuseNameClash: true }
            )
          }
          recordActivity({
            icon: 'move',
            itemName: label,
            itemFolder: to,
            messageKey: 'app.move.movedActivity',
            messageParams: { where },
          })
        },
        failed: failed(t('app.move.failed', { what: label })),
      })
      queued.done.catch(() => undefined)
      announceStatus(movedMessage)
      showToast({
        kind: 'undo',
        text: movedMessage,
        action: undo
          ? {
              label: t('common.undo'),
              run: () => {
                if (queued.cancel()) return
                if (nonEmpty.length === 1) {
                  moveFiles([{ from: to, metas: nonEmpty[0].metas }], nonEmpty[0].from, label, false)
                  return
                }
                const reverse = nonEmpty.map((g) => ({ from: to, metas: g.metas, to: g.from }))
                changesAdd({
                  label: t('app.move.undoing', { what: label }),
                  shows: (d) => reverse.reduce((acc, g) => showMoved(acc, g.from, g.metas, g.to), d),
                  run: async () => {
                    await store.moveRecords(
                      to,
                      reverse.flatMap((g) => g.metas.map((m) => ({ id: m.id, to: g.to }))),
                      { refuseNameClash: true }
                    )
                    recordActivity({
                      icon: 'move',
                      itemName: label,
                      messageKey: 'app.move.returnedActivity',
                    })
                  },
                  failed: failed(t('app.move.undoFailed', { what: label })),
                }).done.catch(() => undefined)
              },
            }
          : undefined,
      })
    },
    [storeRef, changesAdd, recordActivity, failed, showToast, announceStatus, t]
  )

  const renameOne = useCallback(
    (path: string, meta: FileMeta, name: string, undo = true) => {
      const store = storeRef.current
      if (!store) return
      const queued = changesAdd({
        label: t('app.rename.working', { name: meta.name }),
        shows: (d) => showRenamed(d, path, meta.id, name),
        run: async () => {
          const search = await entryForRename(meta.search, name)
          await store.renameFile(path, meta.id, name, search)
          recordActivity({
            icon: 'rename',
            itemName: name,
            itemFolder: path,
            messageKey: 'app.rename.activity',
            messageParams: { oldName: meta.name },
          })
        },
        failed: failed(t('app.rename.failed', { name: meta.name })),
      })
      queued.done.catch(() => undefined)
      showToast({
        kind: 'undo',
        text: t('app.rename.toast', { name }),
        action: undo
          ? { label: t('common.undo'), run: () => queued.cancel() || renameOne(path, { ...meta, name }, meta.name, false) }
          : undefined,
      })
    },
    [storeRef, changesAdd, recordActivity, failed, showToast, t]
  )

  const openRename = useCallback((meta: FileMeta, folder: string) => {
    setRenameFor({ kind: 'file', meta, folder })
    setRenameTo(meta.name)
    setRenameError(null)
  }, [])

  const openFolderRename = useCallback(
    (path: string) => {
      setRenameFor({ kind: 'folder', path })
      setRenameTo(baseName(path))
      setRenameError(null)
      setNavOpen(false)
    },
    [setNavOpen]
  )

  const submitRename = useCallback(async () => {
    const store = storeRef.current
    const target = renameFor
    if (!store || !target) return
    const name = renameTo.trim()
    const oldName = target.kind === 'file' ? target.meta.name : baseName(target.path)
    if (name === oldName) {
      setRenameFor(null)
      return
    }
    setRenameError(null)
    if (target.kind === 'file') {
      setRenameFor(null)
      return renameOne(target.folder, target.meta, name)
    }
    const parent = parentFolderPath(target.path)
    const newPath = parent === '' ? name : `${parent}/${name}`
    const moved = (p: string) =>
      p === target.path ? newPath : p.startsWith(`${target.path}/`) ? `${newPath}${p.slice(target.path.length)}` : p
    const reverted = (p: string) =>
      p === newPath ? target.path : p.startsWith(`${newPath}/`) ? `${target.path}${p.slice(newPath.length)}` : p
    setRenameFor(null)
    setCurrentPath(moved)
    setExpandedFolders((prev) => prev.map(moved))
    changesAdd({
      label: t('app.rename.working', { name: oldName }),
      shows: (d) => showFolderRenamed(d, target.path, name),
      run: async () => {
        const storedPath = await store.renameFolder(target.path, name)
        recordActivity({ icon: 'rename', text: t('app.rename.folderActivity', { from: target.path, to: storedPath }) })
      },
      failed: (err) => {
        setCurrentPath(reverted)
        setExpandedFolders((prev) => prev.map(reverted))
        failed(t('app.rename.failed', { name: oldName }))(err)
      },
    }).done.catch(() => undefined)
    showToast({ kind: 'confirm', text: t('app.rename.toast', { name }) })
  }, [storeRef, renameFor, renameTo, changesAdd, recordActivity, renameOne, failed, showToast, setCurrentPath, setExpandedFolders, t])

  const openMove = useCallback(
    (target: MoveTarget) => {
      setMoveFor(target)
      setMoveDest(null)
      setMovePending([])
      setMoveNewName(null)
      setMoveError(null)
      setNavOpen(false)
    },
    [setNavOpen]
  )

  const submitMove = useCallback(async () => {
    const store = storeRef.current
    const target = moveFor
    const dest = moveDest
    if (!store || !target || dest === null) return
    setMoveError(null)
    if (target.kind === 'files') {
      const byFolder = new Map<string, FileMeta[]>()
      const taken = new Set((drive?.folders.get(dest)?.files ?? []).map((f) => f.name.toLowerCase()))
      for (const item of target.items) {
        if (item.folder === dest) continue
        const meta = drive?.folders.get(item.folder)?.files.find((f) => f.id === item.id)
        if (!meta) continue
        const key = meta.name.toLowerCase()
        if (taken.has(key)) {
          return setMoveError(
            dest === ''
              ? t('modals.move.fileExistsInMyDrive', { name: meta.name })
              : t('modals.move.fileExistsIn', { name: meta.name, where: baseName(dest) })
          )
        }
        taken.add(key)
        const list = byFolder.get(item.folder) ?? []
        list.push(meta)
        byFolder.set(item.folder, list)
      }
      setMoveFor(null)
      clearSelection()
      if (byFolder.size === 0) return
      return moveFiles(
        [...byFolder.entries()].map(([from, metas]) => ({ from, metas })),
        dest,
        target.label
      )
    }
    if (drive) {
      const folderName = baseName(target.path)
      const clash = subFolders(drive, dest).find((p) => baseName(p).toLowerCase() === folderName.toLowerCase())
      if (clash) {
        return setMoveError(
          dest === ''
            ? t('modals.move.folderExistsInMyDrive', { name: baseName(clash) })
            : t('modals.move.folderExistsIn', { name: baseName(clash), where: baseName(dest) })
        )
      }
    }
    const folderName = baseName(target.path)
    const newPath = dest === '' ? folderName : `${dest}/${folderName}`
    const moved = (p: string) =>
      p === target.path ? newPath : p.startsWith(`${target.path}/`) ? `${newPath}${p.slice(target.path.length)}` : p
    const reverted = (p: string) =>
      p === newPath ? target.path : p.startsWith(`${newPath}/`) ? `${target.path}${p.slice(newPath.length)}` : p
    setMoveFor(null)
    setCurrentPath(moved)
    setExpandedFolders((prev) => [...new Set([...prev.map(moved), ...(dest ? [dest] : [])])])
    changesAdd({
      label: t('app.move.working', { what: target.path }),
      shows: (d) => showFolderMoved(d, target.path, dest),
      run: async () => {
        const storedPath = await store.moveFolder(target.path, dest)
        recordActivity({ icon: 'move', text: t('app.move.folderActivity', { from: target.path, to: storedPath }) })
      },
      failed: (err) => {
        setCurrentPath(reverted)
        failed(t('app.move.failed', { what: folderName }))(err)
      },
    }).done.catch(() => undefined)
    showToast({
      kind: 'confirm',
      text: t('app.move.toast', {
        what: folderName,
        where: dest === '' ? t('common.myDrive') : baseName(dest),
      }),
    })
  }, [storeRef, moveFor, moveDest, drive, changesAdd, recordActivity, moveFiles, failed, showToast, clearSelection, setCurrentPath, setExpandedFolders, t])

  const openNewFolder = useCallback(() => {
    setNewFolderName('')
    setNewFolderError(null)
    setNewFolderOpen(true)
  }, [])

  const submitNewFolder = useCallback(() => {
    const store = storeRef.current
    if (!store) return
    const name = newFolderName.trim()
    if (!name) return
    const path = currentPath === '' ? name : `${currentPath}/${name}`
    setNewFolderOpen(false)
    setNewFolderName('')
    setNewFolderError(null)
    announceStatus(t('app.folder.createdStatus', { name }))
    requestAnimationFrame(() => {
      const btn = document.querySelector<HTMLButtonElement>(
        `.folder-open[data-folder-path="${CSS.escape(path)}"]`
      )
      btn?.scrollIntoView({ block: 'nearest' })
    })
    changesAdd({
      label: t('app.folder.creating', { name }),
      shows: (d) => showFolderCreated(d, path),
      run: async () => {
        await store.createFolder(path)
        recordActivity({ icon: 'folder', text: t('app.folder.createdActivity', { path }) })
      },
      failed: failed(t('app.folder.createFailed', { name })),
    }).done.catch(() => undefined)
  }, [storeRef, newFolderName, currentPath, changesAdd, recordActivity, failed, announceStatus, t])

  const removeFolder = useCallback(
    async (path: string) => {
      const store = storeRef.current
      if (!store) return
      const count =
        drive?.paths
          .filter((f) => f === path || f.startsWith(`${path}/`))
          .reduce((n, f) => n + (drive.folders.get(f)?.files.length ?? 0), 0) ?? 0
      const msg =
        count > 0
          ? tp('app.folder.trashConfirm', count, { path })
          : t('app.folder.deleteEmptyConfirm', { path })
      if (
        !(await askConfirm({
          title: msg,
          action: count > 0 ? t('common.moveToTrash') : t('common.delete'),
          danger: count === 0,
        }))
      ) {
        return
      }
      const prevPath = currentPath
      const wasInside = prevPath === path || prevPath.startsWith(`${path}/`)
      if (wasInside) {
        setView('drive')
        setCurrentPath('')
      }
      setExpandedFolders((prev) => prev.filter((p) => p !== path && !p.startsWith(`${path}/`)))
      changesAdd({
        label: t('app.trash.moving', { what: path }),
        shows: (d) => showFolderTrashed(d, path),
        run: async () => {
          await store.trashFolder(path)
          recordActivity({
            icon: 'trash',
            text:
              count > 0
                ? tp('app.folder.trashedWithCountActivity', count, { path })
                : t('app.folder.trashedActivity', { path }),
          })
        },
        failed: (err) => {
          if (wasInside) setCurrentPath(prevPath)
          failed(t('app.trash.moveFailed', { what: path }))(err)
        },
      }).done.catch(() => undefined)
      showToast({
        kind: 'confirm',
        text: count > 0 ? t('app.folder.trashedToast', { path }) : t('app.folder.deletedToast', { path }),
      })
    },
    [storeRef, drive, currentPath, changesAdd, recordActivity, failed, showToast, setView, setCurrentPath, setExpandedFolders, t, tp]
  )

  const trashSelected = useCallback(async () => {
    const results = smartResultsRef.current
    if (searchModeRef.current && results) {
      const byFolder = new Map<string, FileMeta[]>()
      for (const h of results) {
        if (!selectedSet.has(h.meta.id)) continue
        const list = byFolder.get(h.folder) ?? []
        list.push(h.meta)
        byFolder.set(h.folder, list)
      }
      clearSelection()
      for (const [folder, metas] of byFolder) trashFiles(folder, metas)
      return
    }
    const cats = catsRef.current
    if (view === 'tags' && cats) {
      const byFolder = new Map<string, FileMeta[]>()
      for (const id of selectedIds) {
        const found = cats.files.get(id)
        if (!found) continue
        const list = byFolder.get(found.folder) ?? []
        list.push(found.meta)
        byFolder.set(found.folder, list)
      }
      clearSelection()
      for (const [folder, metas] of byFolder) trashFiles(folder, metas)
      return
    }
    const path = view === 'trash' ? TRASH_PATH : currentPath
    const metas = ((path === TRASH_PATH ? drive?.trash : drive?.folders.get(path))?.files ?? []).filter((f) =>
      selectedSet.has(f.id)
    )
    if (metas.length === 0) return
    const n = metas.length
    const files = tp('common.fileCount', n)
    if (view !== 'trash') {
      clearSelection()
      return trashFiles(path, metas)
    }
    if (
      !(await askConfirm({
        title: tp('app.delete.confirmManyTitle', n),
        message: n === 1 ? t('app.delete.confirmOneMessage') : t('app.delete.confirmManyMessage'),
        action: t('common.deleteForever'),
        danger: true,
      }))
    ) {
      return
    }
    clearSelection()
    deleteFiles(metas, t('app.delete.doneMany', { what: files }))
  }, [searchModeRef, smartResultsRef, catsRef, drive, selectedIds, selectedSet, currentPath, view, trashFiles, deleteFiles, clearSelection, t, tp])

  const emptyTrash = useCallback(async () => {
    const metas = drive?.trash?.files ?? []
    if (metas.length === 0) return
    const files = tp('common.fileCount', metas.length)
    if (
      !(await askConfirm({
        title: t('app.trash.emptyConfirmTitle'),
        message: tp('app.trash.emptyConfirmMessage', metas.length),
        action: t('files.emptyTrash'),
        danger: true,
      }))
    ) {
      return
    }
    clearSelection()
    deleteFiles(metas, t('app.trash.emptiedActivity', { what: files }))
  }, [drive, deleteFiles, clearSelection, t, tp])

  const restoreSelected = useCallback(() => {
    const metas = (drive?.trash?.files ?? []).filter((f) => selectedSet.has(f.id))
    clearSelection()
    restoreFiles(metas)
  }, [drive, selectedSet, clearSelection, restoreFiles])

  // Categories

  const editCategories = useCallback(
    (label: string, edit: (c: DriveCategories) => DriveCategories, done: string, failText: string) => {
      const store = storeRef.current
      if (!store) return
      const queued = changesAdd({
        label,
        shows: (d) => ({ ...d, categories: edit(d.categories ?? emptyCategories()) }),
        run: () => store.updateCategories(edit),
        failed: failed(failText),
      })
      queued.done.catch(() => undefined)
      showToast({ kind: 'confirm', text: done })
    },
    [storeRef, changesAdd, failed, showToast]
  )

  const ownNameProblem = useCallback(
    (name: string, except?: string) => {
      const n = name.trim().toLowerCase()
      if (!n) return t('tags.errEmpty')
      const own = drive?.categories?.own ?? []
      const taken = [...own.filter((c) => c.id !== except), ...TOPICS].some(
        (c) => c.name.toLowerCase() === n || categoryLabel(c.id, c.name).toLowerCase() === n
      )
      return taken ? t('tags.errTaken') : null
    },
    [drive, t]
  )

  const createCategory = useCallback(
    (name: string, fileIds: string[], grow?: boolean) => {
      const id = `own:${bytesToHex(crypto.getRandomValues(new Uint8Array(8)))}`
      const keep = new Set(catsRef.current?.files.keys() ?? [])
      const edit = (c: DriveCategories) => {
        const made = addOwn(id, name, grow)(c)
        return fileIds.length ? pin(fileIds, id, true, keep)(made) : made
      }
      editCategories(
        t('app.tags.creating', { name }),
        edit,
        fileIds.length ? t('app.tags.taggedToast', { name }) : t('app.tags.createdToast', { name }),
        t('app.tags.createFailed', { name })
      )
    },
    [catsRef, editCategories, t]
  )

  const newCategory = useCallback(async () => {
    const name = await askText({
      title: t('tags.newTag'),
      message: t('tags.newTagMessage'),
      action: t('common.create'),
      input: { label: t('tags.nameField'), placeholder: t('tags.namePlaceholder'), check: (v) => ownNameProblem(v) },
    })
    if (name) createCategory(name, [])
  }, [createCategory, ownNameProblem, t])

  const renameCategory = useCallback(
    async (c: Category) => {
      const name = await askText({
        title: t('tags.renameTitle'),
        action: t('common.rename'),
        input: {
          label: t('tags.nameField'),
          value: c.name,
          check: (v) => (v.trim() === c.name ? t('tags.errSame') : ownNameProblem(v, c.id)),
        },
      })
      if (name) {
        editCategories(
          t('app.tags.renaming', { name: c.name }),
          renameOwn(c.id, name),
          t('app.rename.toast', { name }),
          t('app.tags.renameFailed', { name: c.name })
        )
      }
    },
    [editCategories, ownNameProblem, t]
  )

  const deleteCategory = useCallback(
    async (c: Category) => {
      const ok = await askConfirm({
        title: t('tags.deleteTitle', { name: c.name }),
        message: t('tags.deleteMessage'),
        action: t('tags.deleteAction'),
        danger: true,
      })
      if (!ok) return
      editCategories(
        t('app.tags.deleting', { name: c.name }),
        removeOwn(c.id),
        t('app.tags.deletedToast', { name: c.name }),
        t('app.tags.deleteFailed', { name: c.name })
      )
    },
    [editCategories, t]
  )

  const applyTagChanges = useCallback(
    (fileIds: string[], batch: TagBatchChanges) => {
      const cats = catsRef.current
      const keep = new Set(cats?.files.keys() ?? [])
      const what =
        fileIds.length === 1
          ? cats?.files.get(fileIds[0])?.meta.name ?? tp('common.fileCount', 1)
          : tp('common.fileCount', fileIds.length)
      const added = [...batch.created, ...batch.add]
      const totalChanges = added.length + batch.remove.length
      if (totalChanges === 0) return
      const edit = (c: DriveCategories): DriveCategories => {
        let next = c
        for (const item of batch.created) {
          next = addOwn(item.id, item.name)(next)
          next = pin(fileIds, item.id, true, keep)(next)
        }
        for (const item of batch.add) {
          next = pin(fileIds, item.id, true, keep)(next)
        }
        for (const item of batch.remove) {
          next = pin(fileIds, item.id, false, keep)(next)
        }
        return next
      }
      const label =
        totalChanges > 1
          ? t('app.tags.updating', { what })
          : added.length === 1
            ? t('app.tags.tagging', { what, name: added[0].name })
            : t('app.tags.removing', { tag: batch.remove[0].name, file: what })
      const done =
        totalChanges > 1
          ? t('app.tags.changedToast', { what })
          : added.length === 1
            ? t('app.tags.taggedWhatToast', { what, name: added[0].name })
            : t('app.tags.removedToast', { tag: batch.remove[0].name, file: what })
      const failText =
        totalChanges > 1
          ? t('app.tags.updateFailed', { what })
          : added.length === 1
            ? t('app.tags.tagFailed', { what, name: added[0].name })
            : t('app.tags.removeFailed', { tag: batch.remove[0].name, file: what })
      editCategories(label, edit, done, failText)
    },
    [catsRef, editCategories, t, tp]
  )

  const takeOutOfCategory = useCallback(
    (meta: FileMeta, c: Category) => {
      const keep = new Set(catsRef.current?.files.keys() ?? [])
      editCategories(
        t('app.tags.removing', { tag: c.name, file: meta.name }),
        pin([meta.id], c.id, false, keep),
        t('app.tags.removedToast', { tag: c.name, file: meta.name }),
        t('app.tags.removeFailed', { tag: c.name, file: meta.name })
      )
    },
    [catsRef, editCategories, t]
  )

  // Internal drag-and-drop move

  const moveFolderDirect = useCallback(
    (sourcePath: string, dest: string, undo = true) => {
      const store = storeRef.current
      const currentDrive = driveRef.current
      if (!store || !currentDrive) return
      const folderName = baseName(sourcePath)
      const clash = subFolders(currentDrive, dest).find((p) => baseName(p).toLowerCase() === folderName.toLowerCase())
      if (clash) {
        showToast({
          kind: 'error',
          text:
            dest === ''
              ? t('modals.move.folderExistsInMyDrive', { name: baseName(clash) })
              : t('modals.move.folderExistsIn', { name: baseName(clash), where: baseName(dest) }),
          error: true,
        })
        return
      }
      const oldParent = parentFolderPath(sourcePath)
      let newPath = dest === '' ? folderName : `${dest}/${folderName}`
      const moved = (p: string) =>
        p === sourcePath ? newPath : p.startsWith(`${sourcePath}/`) ? `${newPath}${p.slice(sourcePath.length)}` : p
      const reverted = (p: string) =>
        p === newPath ? sourcePath : p.startsWith(`${newPath}/`) ? `${sourcePath}${p.slice(newPath.length)}` : p
      setCurrentPath(moved)
      setExpandedFolders((prev) => [...new Set([...prev.map(moved), ...(dest ? [dest] : [])])])
      const queued = changesAdd({
        label: t('app.move.working', { what: sourcePath }),
        shows: (d) => showFolderMoved(d, sourcePath, dest),
        run: async () => {
          newPath = await store.moveFolder(sourcePath, dest)
          recordActivity({ icon: 'move', text: t('app.move.folderActivity', { from: sourcePath, to: newPath }) })
        },
        failed: (err) => {
          setCurrentPath(reverted)
          failed(t('app.move.failed', { what: folderName }))(err)
        },
      })
      queued.done.catch(() => undefined)
      const where = dest === '' ? t('common.myDrive') : baseName(dest)
      const movedMessage = t('app.move.toast', { what: folderName, where })
      announceStatus(movedMessage)
      showToast({
        kind: 'undo',
        text: movedMessage,
        action: undo
          ? {
              label: t('common.undo'),
              run: () => {
                if (queued.cancel()) {
                  setCurrentPath(reverted)
                  return
                }
                moveFolderDirect(newPath, oldParent, false)
              },
            }
          : undefined,
      })
    },
    [storeRef, driveRef, changesAdd, recordActivity, failed, showToast, announceStatus, setCurrentPath, setExpandedFolders, t]
  )

  const handleInternalDrop = useCallback(
    (payload: InternalDragPayload, destPath: string) => {
      if (!drive || readOnly || busy !== null) return
      if (!canDropOnFolder(payload, destPath)) return
      if (payload.kind === 'folder') {
        moveFolderDirect(payload.path, destPath)
        return
      }
      const byFolder = new Map<string, FileMeta[]>()
      const taken = new Set((drive.folders.get(destPath)?.files ?? []).map((f) => f.name.toLowerCase()))
      for (const item of payload.items) {
        if (item.folder === destPath) continue
        const meta = drive.folders.get(item.folder)?.files.find((f) => f.id === item.id)
        if (!meta) continue
        const key = meta.name.toLowerCase()
        if (taken.has(key)) {
          showToast({
            kind: 'error',
            text:
              destPath === ''
                ? t('modals.move.fileExistsInMyDrive', { name: meta.name })
                : t('modals.move.fileExistsIn', { name: meta.name, where: baseName(destPath) }),
            error: true,
          })
          return
        }
        taken.add(key)
        const list = byFolder.get(item.folder) ?? []
        list.push(meta)
        byFolder.set(item.folder, list)
      }
      const groups = [...byFolder.entries()].map(([from, metas]) => ({ from, metas }))
      const movedCount = groups.reduce((sum, g) => sum + g.metas.length, 0)
      if (movedCount === 0) return
      const label = movedCount === 1 ? groups[0].metas[0].name : tp('common.fileCount', movedCount)
      clearSelection()
      moveFiles(groups, destPath, label)
    },
    [drive, readOnly, busy, moveFolderDirect, showToast, clearSelection, moveFiles, t, tp]
  )

  return {
    loadBytes,
    saved,
    download,
    shareFor,
    setShareFor,
    shareLink,
    setShareLink,
    shareBusy,
    shareDays,
    setShareDays,
    shareExpiresAt,
    setShareExpiresAt,
    shareError,
    openShare,
    doShare,
    restoreFile,
    trashFiles,
    deleteFileForever,
    renameFor,
    setRenameFor,
    renameTo,
    setRenameTo,
    renameError,
    openRename,
    openFolderRename,
    submitRename,
    moveFor,
    setMoveFor,
    moveDest,
    setMoveDest,
    movePending,
    setMovePending,
    moveNewName,
    setMoveNewName,
    moveError,
    setMoveError,
    openMove,
    submitMove,
    newFolderOpen,
    setNewFolderOpen,
    newFolderName,
    setNewFolderName,
    newFolderError,
    setNewFolderError,
    openNewFolder,
    submitNewFolder,
    removeFolder,
    trashSelected,
    emptyTrash,
    restoreSelected,
    ownNameProblem,
    createCategory,
    newCategory,
    renameCategory,
    deleteCategory,
    applyTagChanges,
    takeOutOfCategory,
    handleInternalDrop,
  }
}
