// Changes to the drive, shown at once and stored one at a time.
//
// DriveStore changes read a folder, change it and write it back, so two at
// once would lose one: they run here in order, one after another. Each is
// shown the moment it's made (`shows`, applied over the drive as last
// loaded); when nothing is left to store, the drive is loaded again and the
// changes shown are dropped, as the drive now has them. One that fails is
// dropped at once, so what it changed is shown as it was.
//
// `shows` must give the same result over a drive that already has the
// change (a reload can land before it's dropped): remove what's there, add
// what isn't.
import { useCallback, useMemo, useRef, useState } from 'react'
import { TRASH_PATH, type DriveState, type FileMeta, type FolderManifest } from '@0gdrive/core'
import { t } from './i18n'

export interface Change {
  /** what's being stored, for the progress line ("Moving a.txt to trash…") */
  label: string
  /** the drive with this change, shown until the drive is loaded again */
  shows?: (d: DriveState) => DriveState
  /** stores it */
  run: () => Promise<void>
  /** after it failed (the change shown is already gone) */
  failed?: (err: Error) => void
}

export interface Queued {
  /** settles when it's stored (rejects with its error) */
  done: Promise<void>
  /** drop it if it hasn't started: true if dropped */
  cancel: () => boolean
}

interface Entry {
  change: Change
  state: 'waiting' | 'running' | 'stored' | 'dropped'
}

/**
 * The change queue over the drive as last loaded (`loaded`): `drive` is it
 * with the changes not loaded back yet; `working` names what's being stored
 * (null when nothing is).
 */
export function useChanges(loaded: DriveState | null, load: () => Promise<DriveState | null>, setLoaded: (d: DriveState) => void) {
  const entries = useRef<Entry[]>([])
  const [version, setVersion] = useState(0)
  const [working, setWorking] = useState<string | null>(null)
  const chain = useRef<Promise<void>>(Promise.resolve())
  /** something was stored (or tried) since the drive was last loaded */
  const reload = useRef(false)
  const bump = useCallback(() => setVersion((v) => v + 1), [])
  const remove = useCallback(
    (gone: (e: Entry) => boolean) => {
      entries.current = entries.current.filter((e) => !gone(e))
      bump()
    },
    [bump]
  )

  const add = useCallback(
    (change: Change): Queued => {
      const entry: Entry = { change, state: 'waiting' }
      entries.current = [...entries.current, entry]
      bump()
      setWorking((w) => w ?? change.label)
      const done = chain.current.then(async () => {
        try {
          if (entry.state === 'dropped') return
          entry.state = 'running'
          setWorking(change.label)
          reload.current = true
          try {
            await change.run()
            entry.state = 'stored'
          } catch (err) {
            remove((e) => e === entry)
            change.failed?.(err as Error)
            throw err
          }
        } finally {
          if (entries.current.some((e) => e.state === 'waiting' || e.state === 'running')) {
            // the next one runs
          } else if (!reload.current) {
            setWorking(null) // only dropped ones since the last reload
          } else {
            reload.current = false
            // all stored: the drive as it is now, in place of the changes shown
            setWorking(t('common.saving'))
            const stored = new Set(entries.current.filter((e) => e.state === 'stored'))
            const next = await load().catch((err) => {
              console.warn('[drive] reload after changes', err)
              return null
            })
            if (next) {
              setLoaded(next)
              remove((e) => stored.has(e))
            }
            if (!entries.current.some((e) => e.state !== 'stored')) setWorking(null)
          }
        }
      })
      chain.current = done.catch(() => undefined)
      return {
        done,
        cancel: () => {
          if (entry.state !== 'waiting') return false
          entry.state = 'dropped'
          remove((e) => e === entry)
          return true
        },
      }
    },
    [load, setLoaded, bump, remove]
  )

  const drive = useMemo(
    () => (loaded === null || version < 0 ? null : entries.current.reduce((s, e) => e.change.shows?.(s) ?? s, loaded)),
    [loaded, version]
  )
  return { add, drive, working }
}

// ─── Changes as shown ─────────────────────────────────────────────────

const emptyFolder = (d: DriveState, path: string): FolderManifest => ({
  path: d.tree.idOf(path) ?? path,
  files: [],
  updatedAt: Date.now(),
  version: 0,
})

/** `d` with the folder at `path` ('' = root, TRASH_PATH = trash) changed by `edit`. */
function withFolder(d: DriveState, path: string, edit: (files: FileMeta[]) => FileMeta[]): DriveState {
  if (path === TRASH_PATH) {
    const trash = d.trash ?? { path: TRASH_PATH, files: [], updatedAt: Date.now(), version: 0 }
    return { ...d, trash: { ...trash, files: edit(trash.files) } }
  }
  // a folder not in the drive (gone, or new and not loaded yet): it shows after the reload
  if (path !== '' && !d.folders.has(path)) return d
  const folder = d.folders.get(path) ?? emptyFolder(d, path)
  const folders = new Map(d.folders)
  folders.set(path, { ...folder, files: edit(folder.files) })
  return { ...d, folders }
}

const without = (ids: Set<string>) => (files: FileMeta[]) => files.filter((f) => !ids.has(f.id))
const adding = (records: FileMeta[]) => (files: FileMeta[]) => {
  const have = new Set(files.map((f) => f.id))
  return [...files, ...records.filter((r) => !have.has(r.id))]
}

/** `metas` moved from `path` to trash. */
export function showTrashed(d: DriveState, path: string, metas: FileMeta[]): DriveState {
  const ids = new Set(metas.map((m) => m.id))
  const now = Date.now()
  const records = metas.map((m) => ({ ...m, originalPath: path, trashedAt: m.trashedAt ?? now }))
  return withFolder(withFolder(d, path, without(ids)), TRASH_PATH, adding(records))
}

/** `metas` restored from trash to the folders they came from (batched per destination folder). */
export function showRestored(d: DriveState, metas: FileMeta[]): DriveState {
  if (metas.length === 0) return d
  const ids = new Set(metas.map((m) => m.id))
  const withoutTrash = withFolder(d, TRASH_PATH, without(ids))
  const byFolder = new Map<string, FileMeta[]>()
  for (const m of metas) {
    const { originalPath, originalFolder: _f, trashedAt: _t, ...clean } = m
    const dest = originalPath ?? ''
    if (dest !== '' && !withoutTrash.folders.has(dest)) continue
    let list = byFolder.get(dest)
    if (!list) {
      list = []
      byFolder.set(dest, list)
    }
    list.push(clean)
  }
  if (byFolder.size === 0) return withoutTrash
  const folders = new Map(withoutTrash.folders)
  for (const [dest, records] of byFolder) {
    const folder = folders.get(dest) ?? emptyFolder(withoutTrash, dest)
    folders.set(dest, { ...folder, files: adding(records)(folder.files) })
  }
  return { ...withoutTrash, folders }
}

/** `ids` deleted forever from trash. */
export function showDeleted(d: DriveState, ids: string[]): DriveState {
  return withFolder(d, TRASH_PATH, without(new Set(ids)))
}

export function showFolderCreated(d: DriveState, path: string): DriveState {
  if (d.paths.includes(path)) return d
  const folders = new Map(d.folders)
  folders.set(path, emptyFolder(d, path))
  return { ...d, paths: [...d.paths, path], folders }
}

/** Folder `sourcePath` (and all descendants) moved into `destPath` ('' = root). */
export function showFolderMoved(d: DriveState, sourcePath: string, destPath: string): DriveState {
  if (!sourcePath || !d.paths.includes(sourcePath)) return d
  if (destPath === sourcePath || destPath.startsWith(`${sourcePath}/`)) return d
  const base = sourcePath.slice(sourcePath.lastIndexOf('/') + 1)
  const nextRoot = destPath === '' ? base : `${destPath}/${base}`
  if (nextRoot === sourcePath) return d
  const remap = (p: string): string =>
    p === sourcePath ? nextRoot : p.startsWith(`${sourcePath}/`) ? `${nextRoot}${p.slice(sourcePath.length)}` : p

  const pathSet = new Set<string>()
  const paths: string[] = []
  const addPath = (p: string) => {
    if (!p || pathSet.has(p)) return
    pathSet.add(p)
    paths.push(p)
  }
  if (destPath !== '') addPath(destPath)
  for (const p of d.paths) addPath(remap(p))

  const folders = new Map<string, FolderManifest | null>()
  if (destPath !== '' && !d.folders.has(destPath)) {
    folders.set(destPath, emptyFolder(d, destPath))
  }
  for (const [p, manifest] of d.folders) {
    folders.set(remap(p), manifest)
  }
  return { ...d, paths, folders }
}

/** Folder `folderPath` (and all descendants) renamed in place to `newName`. */
export function showFolderRenamed(d: DriveState, folderPath: string, newName: string): DriveState {
  if (!folderPath || !newName || !d.paths.includes(folderPath)) return d
  const slash = folderPath.lastIndexOf('/')
  const parent = slash === -1 ? '' : folderPath.slice(0, slash)
  const nextRoot = parent === '' ? newName : `${parent}/${newName}`
  if (nextRoot === folderPath) return d
  const remap = (p: string): string =>
    p === folderPath ? nextRoot : p.startsWith(`${folderPath}/`) ? `${nextRoot}${p.slice(folderPath.length)}` : p

  const pathSet = new Set<string>()
  const paths: string[] = []
  for (const p of d.paths) {
    const mapped = remap(p)
    if (mapped && !pathSet.has(mapped)) {
      pathSet.add(mapped)
      paths.push(mapped)
    }
  }
  const folders = new Map<string, FolderManifest | null>()
  for (const [p, manifest] of d.folders) {
    folders.set(remap(p), manifest)
  }
  return { ...d, paths, folders }
}

/** Folder `folderPath` (and all descendants) removed from the tree, with any files moved to trash. */
export function showFolderTrashed(d: DriveState, folderPath: string): DriveState {
  if (!folderPath || !d.paths.includes(folderPath)) return d
  const inSubtree = (p: string) => p === folderPath || p.startsWith(`${folderPath}/`)
  const now = Date.now()
  const records: FileMeta[] = []
  for (const [p, manifest] of d.folders) {
    if (!inSubtree(p)) continue
    for (const f of manifest?.files ?? []) {
      records.push({ ...f, originalPath: p, trashedAt: f.trashedAt ?? now })
    }
  }
  const paths = d.paths.filter((p) => !inSubtree(p))
  const folders = new Map<string, FolderManifest | null>()
  for (const [p, manifest] of d.folders) {
    if (!inSubtree(p)) folders.set(p, manifest)
  }
  const withoutSubtree: DriveState = { ...d, paths, folders }
  return records.length > 0 ? withFolder(withoutSubtree, TRASH_PATH, adding(records)) : withoutSubtree
}

/** `metas` moved from folder `from` to folder `to`. */
export function showMoved(d: DriveState, from: string, metas: FileMeta[], to: string): DriveState {
  const next = to !== '' && !d.folders.has(to) ? showFolderCreated(d, to) : d
  return withFolder(withFolder(next, from, without(new Set(metas.map((m) => m.id)))), to, adding(metas))
}

/** The file `id` in folder `path` named `name`. */
export function showRenamed(d: DriveState, path: string, id: string, name: string): DriveState {
  return withFolder(d, path, (files) => files.map((f) => (f.id === id ? { ...f, name } : f)))
}
