import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { isAllowedExternalUrl, resolvePublicUrl } from '../../assistant/src/knowledge.ts'
import { Markdown } from '../../assistant/src/Markdown.tsx'
import { TRASH_PATH } from '../../core/dist/index.js'
import { isSameOriginAccountRequest, validateAccountPostBody } from '../../web/api/account.ts'
import { resolveModelRedirect, validateModelTarget } from '../../web/api/models.ts'
import { isAllowedNodeRpc, isPublicIp } from '../../web/api/node.ts'
import {
  clusterByAverageLinkage,
  DISCOVER,
  discover,
  SimilarityMatrixCache,
} from '../../web/src/ai/discover.ts'
import { quantize } from '../../web/src/ai/searchcore.ts'
import { cleanText } from '../../web/src/ai/subject.ts'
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
} from '../../web/src/changes.ts'
import { canDropOnFolder, parentFolderPath } from '../../web/src/dragDrop.ts'
import { BOOT_STAGES, isBootTerminal, stageAt } from '../../web/src/BootSplash.tsx'
import { codeCellStates, codeOf } from '../../web/src/CodeEntry.tsx'
import {
  formatDestPath,
  groupMoveSuggestions,
  nextTagAfterDecision,
  SUGGEST_COUNT_FROM,
  SUGGEST_FILES_SHOWN,
  SUGGEST_NAME_MAX,
} from '../../web/src/suggestHelpers.ts'
import { classifyUploadQueue, TRAY_CLOSE_AFTER_MS, TrayTimer } from '../../web/src/trayTimer.ts'
import {
  isScrollableY,
  parseSheetDragMessage,
  scrollRoomAbove,
  SHEET_CLOSE_DISTANCE,
  SHEET_CLOSE_SHARE,
  SHEET_DRAG_SLOP,
  SHEET_FLICK_DISTANCE,
  SHEET_FLICK_SPEED,
  SHEET_SPEED_WINDOW_MS,
  sheetDragDecision,
  sheetDragSpeed,
  sheetScrimShown,
  shouldCloseSheet,
} from '../../web/src/useSheetDrag.ts'
import { extractWalletErrorMessage, walletErrorCode } from '../../web/src/walletErrors.ts'
import {
  HTML_PREVIEW_CSP,
  inertHtml,
  inertSvgDocument,
  isSvgMime,
  normalizeMime,
  previewKind,
  SVG_PREVIEW_CSP,
  sanitizeSvgMarkup,
} from '../../web/src/previewSanitize.ts'
import {
  computeGridWindow,
  computeListWindow,
  VIRTUAL_THRESHOLD,
} from '../../web/src/virtualWindow.ts'
import { validateWalletRedirectUrl } from '../../web/src/walletConnect.ts'

// Deterministic Mulberry32 PRNG for reproducible bounded property fuzzing.
function makeRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = (rng, list) => list[Math.floor(rng() * list.length)]

// 1. Markdown & SVG/HTML preview sanitization
describe('Markdown and SVG/HTML preview sanitization', () => {
  const safeAssistantLink = (href, children, key) => {
    if (/^https:\/\//.test(href)) {
      return createElement('a', { key, href, target: '_blank', rel: 'noopener noreferrer' }, children)
    }
    return createElement('span', { key }, children)
  }

  it('escapes hostile raw HTML and blocks unsafe link schemes in Markdown', () => {
    const hostileCases = [
      '<script>alert(1)</script><img src=x onerror=alert(1)>',
      '[click](javascript:alert(1)) [data](data:text/html,<script>alert(1)</script>) [vb](vbscript:msgbox(1))',
      '![img](javascript:alert(1)) <svg onload=alert(1)>',
      `${'**[a]('.repeat(24)}https://0g.ai${')**'.repeat(24)}`,
      '| col1 | col2 |\n| --- | --- |\n| <iframe src="https://evil.test"> | [ok](https://0g.ai) |',
    ]
    for (const md of hostileCases) {
      const html = renderToStaticMarkup(createElement(Markdown, { text: md, link: safeAssistantLink }))
      assert.doesNotMatch(html, /<script\b/i)
      assert.doesNotMatch(html, /<iframe\b/i)
      assert.doesNotMatch(html, /<svg\b/i)
      assert.doesNotMatch(html, /<img\b/i)
      assert.doesNotMatch(html, /href\s*=\s*["']\s*(?:javascript|vbscript|data):/i)
      assert.doesNotMatch(html, /<[^>]+\bon[a-z]+\s*=/i)
    }
  })

  it('fuzzes Markdown with malformed syntax and control characters without crashing or injecting markup', () => {
    const rng = makeRng(0x51a7f00d)
    const tokens = [
      '# ',
      '```',
      '**',
      '*',
      '_',
      '`',
      '[x](javascript:alert(1))',
      '[ok](https://0g.ai/docs)',
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '| a | b |',
      '| --- | --- |',
      '- item',
      '> quote',
      '\n',
      '\\',
      'plain',
    ]
    for (let trial = 0; trial < 80; trial++) {
      const len = 4 + Math.floor(rng() * 18)
      let md = ''
      for (let i = 0; i < len; i++) md += pick(rng, tokens)
      const html = renderToStaticMarkup(createElement(Markdown, { text: md, link: safeAssistantLink }))
      assert.doesNotMatch(html, /<script\b/i)
      assert.doesNotMatch(html, /href\s*=\s*["']\s*(?:javascript|vbscript|data):/i)
    }
  })

  it('strips active scripts, foreignObject, handlers, external URLs, and nested obfuscations in SVG previews', () => {
    const hostileSvgs = [
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle r="10"/></svg>',
      '<svg><scr<script></script>ipt>alert(1)</script><rect width="10" height="10"/></svg>',
      '<svg><foreignObject width="100" height="100"><body onload="alert(1)"><iframe src="https://evil.test"></iframe></body></foreignObject></svg>',
      '<svg><a xlink:href="javascript:alert(1)" href="data:text/html,<script>1</script>"><text>hi</text></a></svg>',
      '<svg><use href="https://evil.test/sprite.svg#x"/><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
      '<svg><style>@import url("https://evil.test/x.css"); rect { fill: url("https://evil.test/p.png"); stroke: url(#grad1); }</style><rect/></svg>',
      '<svg><circle onclick=alert(1) onpointerover=\'alert(2)\' r="5"/><script>unclosed',
    ]
    for (const raw of hostileSvgs) {
      const cleaned = sanitizeSvgMarkup(raw)
      const doc = inertSvgDocument(raw)
      assert.doesNotMatch(cleaned, /<script\b/i)
      assert.doesNotMatch(cleaned, /<foreignObject\b/i)
      assert.doesNotMatch(cleaned, /<iframe\b/i)
      assert.doesNotMatch(cleaned, /\bon[a-z]+\s*=/i)
      assert.doesNotMatch(cleaned, /javascript:/i)
      assert.doesNotMatch(cleaned, /data:text\/html/i)
      assert.doesNotMatch(cleaned, /data:image\/svg\+xml/i)
      assert.doesNotMatch(cleaned, /https:\/\/evil\.test/i)
      assert.doesNotMatch(cleaned, /@import/i)
      assert.ok(doc.includes(SVG_PREVIEW_CSP))
    }
    // Preserve benign local #fragment refs and raster data:image/png URIs
    const benign =
      '<svg viewBox="0 0 24 24"><defs><linearGradient id="g1"/></defs><rect fill="url(#g1)"/><image href="data:image/png;base64,AAAA"/></svg>'
    const kept = sanitizeSvgMarkup(benign)
    assert.ok(kept.includes('url(#g1)'))
    assert.ok(kept.includes('data:image/png;base64,AAAA'))
  })

  it('strips active scripts, event handlers, meta refresh, and hrefs in inertHtml', () => {
    const hostile =
      '<html><head><base href="https://evil.test/"><meta http-equiv="refresh" content="0;url=https://evil.test"><script>alert(1)</script></head><body onload="alert(2)"><scr<script></script>ipt>alert(3)</script><a href="javascript:alert(4)">link</a><iframe src="https://evil.test"></iframe></body></html>'
    const out = inertHtml(hostile)
    assert.ok(out.includes(HTML_PREVIEW_CSP))
    assert.doesNotMatch(out, /<script\b/i)
    assert.doesNotMatch(out, /<iframe\b/i)
    assert.doesNotMatch(out, /<base\b/i)
    assert.doesNotMatch(out, /http-equiv\s*=\s*["']?refresh/i)
    assert.doesNotMatch(out, /\bonload\s*=/i)
    assert.doesNotMatch(out, /\bhref\s*=\s*["']javascript:/i)
  })

  it('classifies parameterised and uppercase SVG MIME types as sandboxed svg, never image', () => {
    const base = { id: 'f1', name: 'payload.bin', size: 128, rootHashes: ['0x1'], uploadedAt: 1 }
    for (const mime of ['image/svg+xml', 'image/svg+xml; charset=utf-8', 'IMAGE/SVG+XML', ' Image/SVG+XML ; version=1.1 ']) {
      assert.equal(isSvgMime(mime), true)
      assert.equal(previewKind({ ...base, mime }), 'svg')
    }
    assert.equal(normalizeMime('IMAGE/PNG; charset=binary'), 'image/png')
    assert.equal(isSvgMime('image/png'), false)
    assert.equal(previewKind({ ...base, name: 'photo.png', mime: 'IMAGE/PNG; charset=binary' }), 'image')
  })
})

// 2. Drag-and-drop folder tree invariants
describe('canDropOnFolder property invariants', () => {
  it('enforces sibling-prefix safety, cycle freedom, and current-parent rejection across random trees', () => {
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a', label: 'a' }, 'a2'), true)
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a', label: 'a' }, 'a/b'), false)
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a', label: 'a' }, 'a'), false)
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a', label: 'a' }, ''), false)
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a/b', label: 'b' }, 'a'), false)
    assert.equal(canDropOnFolder({ kind: 'folder', path: 'a/b', label: 'b' }, ''), true)
    assert.equal(canDropOnFolder({ kind: 'files', items: [], label: '' }, 'a'), false)

    const rng = makeRng(0xdecafbad)
    const names = ['a', 'a2', 'ab', 'docs', 'docs_old', 'work', 'z']
    for (let trial = 0; trial < 120; trial++) {
      const folders = ['']
      const folderCount = 4 + Math.floor(rng() * 14)
      for (let i = 0; i < folderCount; i++) {
        const parent = pick(rng, folders)
        const seg = pick(rng, names) + (rng() < 0.3 ? String(i) : '')
        const path = parent ? `${parent}/${seg}` : seg
        if (!folders.includes(path)) folders.push(path)
      }

      for (const src of folders) {
        if (!src) continue
        for (const dest of folders) {
          const allowed = canDropOnFolder({ kind: 'folder', path: src, label: src }, dest)
          const isSelf = dest === src
          const isDescendant = dest.startsWith(`${src}/`)
          const isCurrentParent = dest === parentFolderPath(src)
          assert.equal(allowed, !(isSelf || isDescendant || isCurrentParent))
          if (allowed) {
            // Performing the move cannot create a cycle (new path is never a prefix of dest).
            const baseName = src.slice(src.lastIndexOf('/') + 1)
            const movedPath = dest ? `${dest}/${baseName}` : baseName
            assert.notEqual(movedPath, src)
            assert.equal(dest === movedPath || dest.startsWith(`${movedPath}/`), false)
          }
        }
      }

      // Multi-file selection drop is allowed iff at least one file is not already in dest.
      const itemCount = 1 + Math.floor(rng() * 5)
      const items = Array.from({ length: itemCount }, (_, idx) => ({
        id: `f${idx}`,
        name: `file-${idx}.txt`,
        folder: pick(rng, folders),
      }))
      for (const dest of folders) {
        const expected = items.some((it) => it.folder !== dest)
        assert.equal(canDropOnFolder({ kind: 'files', items, label: `${items.length} files` }, dest), expected)
      }
    }
  })
})

// 3. Optimistic drive mutation invariants (changes.ts)
describe('changes.ts optimistic mutation invariants', () => {
  function makeDrive(paths, filesByFolder, trashFiles = []) {
    const folders = new Map()
    for (const p of ['', ...paths]) {
      folders.set(p, {
        path: p || 'root',
        files: [...(filesByFolder.get(p) ?? [])],
        updatedAt: 1,
        version: 1,
      })
    }
    return {
      tree: { idOf: (p) => p || 'root' },
      paths: [...paths],
      folders,
      trash: { path: TRASH_PATH, files: [...trashFiles], updatedAt: 1, version: 1 },
    }
  }

  function collectAllIds(drive) {
    const all = []
    for (const folder of drive.folders.values()) {
      for (const f of folder.files) all.push(f.id)
    }
    for (const f of drive.trash?.files ?? []) all.push(f.id)
    return all
  }

  it('preserves file conservation, uniqueness, and idempotency over random operation sequences', () => {
    const rng = makeRng(0x1337c0de)

    for (let trial = 0; trial < 40; trial++) {
      const initialFolders = ['docs', 'photos', 'photos/trips']
      const allKnownIds = new Set()
      const deletedIds = new Set()
      const filesByFolder = new Map()
      const pool = ['', ...initialFolders]
      for (let i = 0; i < 12; i++) {
        const id = `file-${trial}-${i}`
        allKnownIds.add(id)
        const folder = pick(rng, pool)
        const list = filesByFolder.get(folder) ?? []
        list.push({ id, name: `item-${i}.txt`, size: 100 + i, rootHashes: [`0x${i}`], uploadedAt: i })
        filesByFolder.set(folder, list)
      }
      let drive = makeDrive(initialFolders, filesByFolder)

      for (let step = 0; step < 35; step++) {
        const op = Math.floor(rng() * 6)
        const activeFolders = ['', ...drive.paths]
        if (op === 0) {
          // Move 1..3 files from a non-empty folder to another folder
          const from = pick(rng, activeFolders)
          const srcFiles = drive.folders.get(from)?.files ?? []
          if (srcFiles.length === 0) continue
          const to = pick(rng, activeFolders)
          const count = 1 + Math.floor(rng() * Math.min(3, srcFiles.length))
          const picked = srcFiles.slice(0, count)
          const next = showMoved(drive, from, picked, to)
          // Idempotent if re-applied over already-updated state
          const again = showMoved(next, from, picked, to)
          assert.deepEqual(collectAllIds(again).toSorted(), collectAllIds(next).toSorted())
          drive = next
        } else if (op === 1) {
          // Rename a file in place
          const folder = pick(rng, activeFolders)
          const srcFiles = drive.folders.get(folder)?.files ?? []
          if (srcFiles.length === 0) continue
          const target = pick(rng, srcFiles)
          const newName = `renamed-${step}.txt`
          drive = showRenamed(drive, folder, target.id, newName)
          const found = drive.folders.get(folder)?.files.find((f) => f.id === target.id)
          assert.equal(found?.name, newName)
        } else if (op === 2) {
          // Trash 1..3 files
          const folder = pick(rng, activeFolders)
          const srcFiles = drive.folders.get(folder)?.files ?? []
          if (srcFiles.length === 0) continue
          const picked = srcFiles.slice(0, 1 + Math.floor(rng() * Math.min(3, srcFiles.length)))
          const next = showTrashed(drive, folder, picked)
          const again = showTrashed(next, folder, picked)
          assert.deepEqual(collectAllIds(again).toSorted(), collectAllIds(next).toSorted())
          drive = next
        } else if (op === 3) {
          // Batched restore of 1..5 trashed files across multiple destination folders
          const trashed = drive.trash?.files ?? []
          if (trashed.length === 0) continue
          const picked = trashed.slice(0, 1 + Math.floor(rng() * Math.min(5, trashed.length)))
          const next = showRestored(drive, picked)
          const again = showRestored(next, picked)
          assert.deepEqual(collectAllIds(again).toSorted(), collectAllIds(next).toSorted())
          drive = next
        } else if (op === 4) {
          // Permanently delete 1 trashed file
          const trashed = drive.trash?.files ?? []
          if (trashed.length === 0) continue
          const target = pick(rng, trashed)
          deletedIds.add(target.id)
          drive = showDeleted(drive, [target.id])
        } else {
          // Create a new folder
          const name = `extra-${step}`
          drive = showFolderCreated(drive, name)
          assert.ok(drive.paths.includes(name))
        }

        // Invariant: zero duplicate file IDs anywhere in folders + trash, and exact conservation.
        const present = collectAllIds(drive)
        const unique = new Set(present)
        assert.equal(unique.size, present.length, 'duplicate file ID detected after optimistic update')
        for (const id of allKnownIds) {
          if (deletedIds.has(id)) {
            assert.equal(unique.has(id), false, `deleted file ${id} reappeared`)
          } else {
            assert.equal(unique.has(id), true, `live file ${id} was lost`)
          }
        }
      }
    }
  })

  it('optimistically moves folders and descendants while conserving files and staying idempotent', () => {
    const filesByFolder = new Map([
      ['', [{ id: 'f0', name: 'root.txt', size: 10, rootHashes: ['0x0'], uploadedAt: 1 }]],
      ['photos', [{ id: 'f1', name: 'cover.jpg', size: 20, rootHashes: ['0x1'], uploadedAt: 2 }]],
      ['photos/2026', [{ id: 'f2', name: 'trip.jpg', size: 30, rootHashes: ['0x2'], uploadedAt: 3 }]],
      ['archive', []],
    ])
    const drive = makeDrive(['photos', 'photos/2026', 'archive'], filesByFolder)

    // Move photos (with descendant photos/2026) into archive
    const moved = showFolderMoved(drive, 'photos', 'archive')
    assert.deepEqual(moved.paths.toSorted(), ['archive', 'archive/photos', 'archive/photos/2026'])
    assert.deepEqual(moved.folders.get('archive/photos')?.files.map((f) => f.id), ['f1'])
    assert.deepEqual(moved.folders.get('archive/photos/2026')?.files.map((f) => f.id), ['f2'])
    assert.equal(moved.folders.has('photos'), false)
    assert.deepEqual(collectAllIds(moved).toSorted(), ['f0', 'f1', 'f2'])

    // Idempotent when applied again after reload
    const again = showFolderMoved(moved, 'photos', 'archive')
    assert.equal(again, moved)

    // Rejects self/descendant cycles without mutating
    assert.equal(showFolderMoved(drive, 'photos', 'photos'), drive)
    assert.equal(showFolderMoved(drive, 'photos', 'photos/2026'), drive)

    // Move back to root
    const back = showFolderMoved(moved, 'archive/photos', '')
    assert.deepEqual(back.paths.toSorted(), ['archive', 'photos', 'photos/2026'])
    assert.deepEqual(collectAllIds(back).toSorted(), ['f0', 'f1', 'f2'])
  })

  it('optimistically renames and trashes folders and descendants while staying idempotent', () => {
    const filesByFolder = new Map([
      ['', [{ id: 'f0', name: 'root.txt', size: 10, rootHashes: ['0x0'], uploadedAt: 1 }]],
      ['photos', [{ id: 'f1', name: 'cover.jpg', size: 20, rootHashes: ['0x1'], uploadedAt: 2 }]],
      ['photos/2026', [{ id: 'f2', name: 'trip.jpg', size: 30, rootHashes: ['0x2'], uploadedAt: 3 }]],
      ['empty', []],
    ])
    const drive = makeDrive(['photos', 'photos/2026', 'empty'], filesByFolder)

    // Rename photos -> pictures (remaps descendants)
    const renamed = showFolderRenamed(drive, 'photos', 'pictures')
    assert.deepEqual(renamed.paths.toSorted(), ['empty', 'pictures', 'pictures/2026'])
    assert.deepEqual(renamed.folders.get('pictures')?.files.map((f) => f.id), ['f1'])
    assert.deepEqual(renamed.folders.get('pictures/2026')?.files.map((f) => f.id), ['f2'])
    assert.equal(showFolderRenamed(renamed, 'photos', 'pictures'), renamed)

    // Trash pictures (removes subtree, moves files to trash with originalPath)
    const trashed = showFolderTrashed(renamed, 'pictures')
    assert.deepEqual(trashed.paths.toSorted(), ['empty'])
    assert.equal(trashed.folders.has('pictures'), false)
    assert.equal(trashed.folders.has('pictures/2026'), false)
    assert.deepEqual(trashed.trash.files.map((f) => f.id).toSorted(), ['f1', 'f2'])
    assert.equal(trashed.trash.files.find((f) => f.id === 'f1')?.originalPath, 'pictures')
    assert.equal(trashed.trash.files.find((f) => f.id === 'f2')?.originalPath, 'pictures/2026')
    assert.deepEqual(collectAllIds(trashed).toSorted(), ['f0', 'f1', 'f2'])
    assert.equal(showFolderTrashed(trashed, 'pictures'), trashed)

    // Delete empty folder (removes folder, adds nothing to trash)
    const noEmpty = showFolderTrashed(trashed, 'empty')
    assert.deepEqual(noEmpty.paths, [])
    assert.deepEqual(noEmpty.trash.files.map((f) => f.id).toSorted(), ['f1', 'f2'])
  })
})

// 4. Clustering & similarity matrix invariants (ai/discover.ts)
describe('ai/discover.ts clustering and similarity cache invariants', () => {
  // Naive O(N^3) reference average-linkage clustering for exact equivalence testing.
  function naiveAverageLinkage(n, baseSim, link) {
    const groups = Array.from({ length: n }, (_, i) => [i])
    const sim = new Float32Array(baseSim)
    while (groups.length > 1) {
      let best = link - 1
      let bi = -1
      let bj = -1
      for (let i = 0; i < groups.length; i++) {
        for (let j = i + 1; j < groups.length; j++) {
          let sum = 0
          for (const u of groups[i]) {
            for (const v of groups[j]) {
              sum += sim[u * n + v]
            }
          }
          const avg = sum / (groups[i].length * groups[j].length)
          if (avg > best) {
            best = avg
            bi = i
            bj = j
          }
        }
      }
      if (bi < 0 || best < link) break
      groups[bi] = groups[bi].concat(groups[bj])
      groups.splice(bj, 1)
    }
    return groups
  }

  const canonical = (groups) =>
    groups
      .map((g) => g.toSorted((a, b) => a - b).join(','))
      .toSorted()

  it('handles empty, sub-threshold, NaN, Infinity, and zero vectors safely', () => {
    assert.deepEqual(clusterByAverageLinkage(0, new Float32Array(0)), [])
    assert.deepEqual(
      discover([], () => [], () => 0),
      []
    )
    const nanSim = new Float32Array([1, Number.NaN, Number.POSITIVE_INFINITY, Number.NaN, 1, 0, Number.POSITIVE_INFINITY, 0, 1])
    const res = clusterByAverageLinkage(3, nanSim, 0.24)
    assert.equal(res.reduce((acc, g) => acc + g.length, 0), 3)

    // Degenerate zero-vector search entries should not crash or emit NaN centres.
    const zeroEnc = quantize(new Float32Array(16))
    const files = Array.from({ length: DISCOVER.minFiles + 1 }, (_, i) => ({
      id: `z-${i}`,
      name: `notes-${i}.txt`,
      uploadedAt: i,
      search: { v: 2, e: zeroEnc, t: 'sample content repeated words' },
    }))
    const found = discover(files, () => [], () => 0)
    for (const group of found) {
      for (let k = 0; k < group.centre.length; k++) {
        assert.ok(Number.isFinite(group.centre[k]))
      }
    }
  })

  it('matches exact naive average-linkage clustering on random non-degenerate similarity matrices', () => {
    const rng = makeRng(0x42424242)
    for (let trial = 0; trial < 30; trial++) {
      const n = 4 + Math.floor(rng() * 14)
      const mat = new Float32Array(n * n)
      for (let i = 0; i < n; i++) {
        mat[i * n + i] = 1
        for (let j = i + 1; j < n; j++) {
          // Continuous random similarities avoid exact floating-point tie ambiguity.
          const val = -0.2 + rng() * 1.15
          mat[i * n + j] = val
          mat[j * n + i] = val
        }
      }
      const fast = clusterByAverageLinkage(n, mat, 0.3)
      const ref = naiveAverageLinkage(n, mat, 0.3)
      assert.deepEqual(canonical(fast), canonical(ref))
    }
  })

  it('produces identical similarity matrices for incremental 1-5 file updates vs full rebuild', () => {
    const rng = makeRng(0x99887766)
    const dim = 32
    const makeUnitVec = () => {
      const v = new Float32Array(dim)
      let norm = 0
      for (let i = 0; i < dim; i++) {
        v[i] = rng() * 2 - 1
        norm += v[i] * v[i]
      }
      const s = 1 / Math.sqrt(norm)
      for (let i = 0; i < dim; i++) v[i] *= s
      return v
    }

    const baseFiles = Array.from({ length: 40 }, (_, i) => ({
      id: `doc-${i}`,
      search: { v: 2, e: `sig-${i}`, t: 'text' },
    }))
    const baseLike = baseFiles.map(makeUnitVec)
    const baseShift = baseFiles.map(() => 0.05)

    const cache = new SimilarityMatrixCache()
    cache.compute(baseFiles, baseLike, baseShift)

    // Append 3 new files + remove 1 + reorder slightly
    const extraFiles = Array.from({ length: 3 }, (_, i) => ({
      id: `new-${i}`,
      search: { v: 2, e: `new-sig-${i}`, t: 'text' },
    }))
    const nextFiles = [...baseFiles.slice(1), ...extraFiles]
    const nextLike = [...baseLike.slice(1), ...extraFiles.map(makeUnitVec)]
    const nextShift = [...baseShift.slice(1), 0.05, 0.05, 0.05]

    const inc = cache.compute(nextFiles, nextLike, nextShift)
    const fresh = new SimilarityMatrixCache().compute(nextFiles, nextLike, nextShift)

    assert.equal(inc.length, fresh.length)
    for (let i = 0; i < inc.length; i++) {
      assert.ok(Math.abs(inc[i] - fresh[i]) < 1e-6, `mismatch at ${i}: ${inc[i]} vs ${fresh[i]}`)
    }
  })
})

// 5. Windowing geometry invariants (virtualWindow.ts)
describe('virtualWindow.ts geometry invariants', () => {
  it('stays unvirtualized at or below VIRTUAL_THRESHOLD and virtualizes strictly above it', () => {
    for (const count of [0, 1, 10, VIRTUAL_THRESHOLD]) {
      const list = computeListWindow({ count, scrollTop: 500, viewportHeight: 600 })
      assert.equal(list.virtualized, false)
      assert.equal(list.start, 0)
      assert.equal(list.end, count)
      assert.equal(list.topPx, 0)
      assert.equal(list.bottomPx, 0)
      assert.deepEqual(list.pinnedBefore, [])
      assert.deepEqual(list.pinnedAfter, [])

      const grid = computeGridWindow({
        count,
        containerWidth: 960,
        minTileWidth: 180,
        gap: 12,
        scrollTop: 500,
        viewportHeight: 600,
      })
      assert.equal(grid.virtualized, false)
      assert.equal(grid.start, 0)
      assert.equal(grid.end, count)
      assert.equal(grid.paddingTop, 0)
      assert.equal(grid.paddingBottom, 0)
    }

    const overList = computeListWindow({ count: VIRTUAL_THRESHOLD + 1, scrollTop: 0, viewportHeight: 600 })
    assert.equal(overList.virtualized, true)
    assert.ok(overList.end < VIRTUAL_THRESHOLD + 1)

    const overGrid = computeGridWindow({
      count: VIRTUAL_THRESHOLD + 1,
      containerWidth: 960,
      minTileWidth: 180,
      gap: 12,
      scrollTop: 0,
      viewportHeight: 600,
    })
    assert.equal(overGrid.virtualized, true)

    // Explicit measured cols (e.g. <= 360px 1fr or <= 520px 2-col) overrides width estimate and keeps start column-aligned.
    for (const cols of [1, 2, 3, 5]) {
      const aligned = computeGridWindow({
        count: 300,
        containerWidth: 900,
        minTileWidth: 180,
        cols,
        gap: 12,
        rowHeight: 200,
        scrollTop: 3200,
        viewportHeight: 600,
        pinnedIndices: [0, 299],
      })
      assert.equal(aligned.cols, cols)
      assert.equal(aligned.start % cols, 0)
      assert.deepEqual(aligned.pinnedBefore, [0])
      assert.deepEqual(aligned.pinnedAfter, [299])
    }
  })

  it('satisfies bounds, pinned uniqueness, and non-negative spacer invariants over random inputs', () => {
    const rng = makeRng(0xabcdef01)
    for (let trial = 0; trial < 200; trial++) {
      const count = VIRTUAL_THRESHOLD + 1 + Math.floor(rng() * 5000)
      const rowHeight = 36 + Math.floor(rng() * 40)
      const viewportHeight = 200 + Math.floor(rng() * 1400)
      const scrollTop = (rng() - 0.1) * count * rowHeight
      const pinned = [
        -5,
        0,
        Math.floor(rng() * count),
        Math.floor(rng() * count),
        count - 1,
        count + 10,
      ]

      const lw = computeListWindow({ count, scrollTop, viewportHeight, rowHeight, pinnedIndices: pinned })
      assert.equal(lw.virtualized, true)
      assert.ok(lw.start >= 0 && lw.start <= lw.end && lw.end <= count)
      assert.ok(lw.topPx >= 0 && lw.bottomPx >= 0)
      for (const idx of lw.pinnedBefore) assert.ok(idx >= 0 && idx < lw.start)
      for (const idx of lw.pinnedAfter) assert.ok(idx >= lw.end && idx < count)
      // Rendered indices are strictly ascending and unique
      const rendered = [
        ...lw.pinnedBefore,
        ...Array.from({ length: lw.end - lw.start }, (_, k) => lw.start + k),
        ...lw.pinnedAfter,
      ]
      for (let i = 1; i < rendered.length; i++) {
        assert.ok(rendered[i] > rendered[i - 1], 'list rendered indices not strictly ascending')
      }

      const gw = computeGridWindow({
        count,
        containerWidth: 280 + Math.floor(rng() * 1400),
        minTileWidth: 150 + Math.floor(rng() * 80),
        gap: 8 + Math.floor(rng() * 12),
        rowHeight: 180 + Math.floor(rng() * 80),
        scrollTop,
        viewportHeight,
        pinnedIndices: pinned,
      })
      assert.equal(gw.virtualized, true)
      assert.ok(gw.cols >= 1)
      assert.ok(gw.start >= 0 && gw.start <= gw.end && gw.end <= count)
      assert.ok(gw.paddingTop >= 0 && gw.paddingBottom >= 0)
      for (const idx of gw.pinnedBefore) assert.ok(idx >= 0 && idx < gw.start)
      for (const idx of gw.pinnedAfter) assert.ok(idx >= gw.end && idx < count)
    }
  })
})

// 6. Security invariants (WalletConnect, sanitizers, regex, relays, assistant)
describe('Security invariants', () => {
  it('allows only https universal links or explicit safe wallet schemes for WalletConnect redirects', () => {
    assert.equal(validateWalletRedirectUrl('https://metamask.app.link/wc'), 'https://metamask.app.link/wc')
    assert.equal(validateWalletRedirectUrl('metamask://wc'), 'metamask://wc')
    assert.equal(validateWalletRedirectUrl('trust://'), 'trust://')
    for (const bad of [
      '',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      'http://metamask.app.link',
      'https://user:pass@metamask.app.link',
      'evilscheme://steal',
    ]) {
      assert.equal(validateWalletRedirectUrl(bad), null, `should reject ${bad}`)
    }
  })

  it('fails closed on SVG XML parsererror, strips CDATA/<link>/<animate>/<set>/href, and allowlists raster image MIMEs', () => {
    const prevDOMParser = globalThis.DOMParser
    try {
      globalThis.DOMParser = class {
        parseFromString() {
          return {
            documentElement: { localName: 'parsererror', tagName: 'parsererror' },
            getElementsByTagName: (tag) => (tag === 'parsererror' ? [{}] : []),
            getElementsByTagNameNS: () => [{}],
          }
        }
      }
      assert.equal(sanitizeSvgMarkup('<svg><broken'), '')
    } finally {
      if (prevDOMParser === undefined) delete globalThis.DOMParser
      else globalThis.DOMParser = prevDOMParser
    }

    const svgInput =
      '<svg><![CDATA[<script>alert(1)</script>]]><link rel="stylesheet" href="https://evil.test/x.css"/><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onbegin" to="alert(1)"/><a href="https://evil.test"><text>x</text></a><circle r="4"/></svg>'
    const cleanedSvg = sanitizeSvgMarkup(svgInput)
    assert.doesNotMatch(cleanedSvg, /CDATA|<link\b|<animate\b|<set\b|evil\.test|href=/i)

    const htmlInput =
      '<html><head><link rel="prefetch" href="https://evil.test/ping"><meta name="x" content="y"></head><body><svg><a xlink:href="https://evil.test"><text>go</text></a></svg></body></html>'
    const cleanedHtml = inertHtml(htmlInput)
    assert.doesNotMatch(cleanedHtml, /<link\b|xlink:href|evil\.test/i)

    const base = { id: 'f1', name: 'mystery.bin', size: 128, rootHashes: ['0x1'], uploadedAt: 1 }
    assert.equal(previewKind({ ...base, mime: 'image/png' }), 'image')
    assert.equal(previewKind({ ...base, mime: 'image/x-exotic-scriptable' }), 'none')
  })

  it('runs subject.ts cleanText in linear time on adversarial footnote-mark inputs while stripping author lists', () => {
    const start = performance.now()
    const out1 = cleanText(`John Smith ${'1'.repeat(20_000)}!`)
    const out2 = cleanText(`John Smith ${'1 '.repeat(5_000)}!`)
    const elapsedMs = performance.now() - start
    assert.ok(elapsedMs < 200, `cleanText took ${elapsedMs.toFixed(1)} ms`)
    assert.ok(out1.includes('John Smith'))
    assert.ok(out2.includes('John Smith'))

    const paper = cleanText('Ming Zeng¹, Xiang Li* and Wei Chen. Transformer routing study.')
    assert.doesNotMatch(paper, /Ming Zeng|Xiang Li|Wei Chen/)
    assert.match(paper, /Transformer routing study/)
  })

  it('enforces assistant publicUrl allowlist and external link host allowlist', () => {
    const docs = new Map([['0gdrive:README.md', { u: 'https://github.com/0gfoundation/0g-drive/blob/abc/README.md' }]])
    const repos = new Map([
      ['0gfoundation/0g-storage-node', { repo: '0gfoundation/0g-storage-node', commit: 'deadbeef', files: ['src/main.rs'] }],
    ])
    assert.equal(
      resolvePublicUrl('github:0gfoundation/0g-storage-node/src/main.rs', docs, repos),
      'https://github.com/0gfoundation/0g-storage-node/blob/deadbeef/src/main.rs'
    )
    assert.equal(resolvePublicUrl('github:0gfoundation/0g-storage-node/../../evil/repo/p.js', docs, repos), null)
    assert.equal(resolvePublicUrl('github:0gfoundation/0g-storage-node/unlisted.rs', docs, repos), null)
    assert.equal(resolvePublicUrl('docs:../escape', docs, repos), null)
    assert.equal(resolvePublicUrl('docs:concepts/storage.md', docs, repos), 'https://docs.0g.ai/concepts/storage')

    assert.equal(isAllowedExternalUrl('https://docs.0g.ai/storage'), true)
    assert.equal(isAllowedExternalUrl('https://0g.ai'), true)
    assert.equal(isAllowedExternalUrl('https://github.com/0gfoundation/0g-drive'), true)
    assert.equal(isAllowedExternalUrl('https://evil.test/phish'), false)
    assert.equal(isAllowedExternalUrl('https://0g.ai.evil.test/phish'), false)
    assert.equal(isAllowedExternalUrl('https://github.com/attacker/repo'), false)
    assert.equal(isAllowedExternalUrl('https://github.com/0gfoundation/../attacker/repo'), false)
  })

  it('hardens model, storage-node, and account relay validators', () => {
    assert.ok(validateModelTarget('huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/tokenizer.json'))
    assert.equal(validateModelTarget('huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/index.html'), null)
    assert.equal(validateModelTarget('huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/%2e%2e/secret'), null)
    assert.equal(validateModelTarget('huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/tokenizer.json?x=1'), null)
    assert.equal(resolveModelRedirect('https://evil.test/payload.html', 'https://huggingface.co/x'), null)
    assert.equal(
      resolveModelRedirect('https://cdn-lfs.hf.co/blob/123', 'https://huggingface.co/x'),
      'https://cdn-lfs.hf.co/blob/123'
    )

    assert.equal(isPublicIp('34.83.53.209'), true)
    assert.equal(isPublicIp('::127.0.0.1'), false)
    for (const priv of ['127.0.0.1', '10.0.0.1', '172.16.0.5', '192.168.1.1', '169.254.169.254', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:169.254.169.254']) {
      assert.equal(isPublicIp(priv), false, `should block private IP ${priv}`)
    }
    assert.equal(isAllowedNodeRpc({ method: 'zgs_getFileInfo' }), true)
    assert.equal(isAllowedNodeRpc({ method: 'zgs_adminReset' }), false)
    assert.equal(isAllowedNodeRpc({ method: 'eth_blockNumber' }), false)

    assert.equal(
      validateAccountPostBody('/v1/accounts/acc1/session-keys', JSON.stringify({
        product: 'storage',
        ttl_secs: 3600,
        address: '0xabc',
        nonce: 'n1',
        signature: '0xsig',
        extra_injected: true,
      })),
      JSON.stringify({ product: 'storage', ttl_secs: 3600, address: '0xabc', nonce: 'n1', signature: '0xsig' })
    )
    assert.equal(
      validateAccountPostBody('/v1/accounts/acc1/session-keys', JSON.stringify({
        product: 'storage',
        ttl_secs: 99999999,
        address: '0xabc',
        nonce: 'n1',
        signature: '0xsig',
      })),
      null
    )
    assert.equal(validateAccountPostBody('/v1/keys/nonce', ''), '')
    assert.equal(
      isSameOriginAccountRequest(new Request('https://drive.0g.ai/api/account', {
        headers: { origin: 'https://evil.test', 'sec-fetch-site': 'cross-site' },
      })),
      false
    )
    assert.equal(
      isSameOriginAccountRequest(new Request('https://drive.0g.ai/api/account', {
        headers: { origin: 'https://drive.0g.ai', 'sec-fetch-site': 'same-origin' },
      })),
      true
    )
  })

  it('extracts EIP-1193 codes and strips raw ethers v6 RPC payloads from wallet errors', () => {
    const coalesced = Object.assign(
      new Error(
        'could not coalesce error (error={ "code": 4100, "message": "The requested account and/or method has not been authorized by the user." }, payload={ "id": 9, "method": "personal_sign", "params": ["0xdeadbeef"] }, code=UNKNOWN_ERROR, version=6.13.1)'
      ),
      { code: 'UNKNOWN_ERROR', error: { code: 4100, message: 'The requested account and/or method has not been authorized by the user.' } }
    )
    assert.equal(walletErrorCode(coalesced), 4100)
    assert.equal(
      extractWalletErrorMessage(coalesced),
      'The requested account and/or method has not been authorized by the user.'
    )

    const embeddedOnly = Object.assign(
      new Error(
        'could not coalesce error (error={ "code": 4100, "message": "Unauthorized." }, payload={ "id": 1 }, code=UNKNOWN_ERROR, version=6.13.1)'
      ),
      { code: 'UNKNOWN_ERROR' }
    )
    assert.equal(walletErrorCode(embeddedOnly), 4100)
    assert.equal(extractWalletErrorMessage(embeddedOnly), 'Unauthorized.')

    const rejected = { code: 'ACTION_REJECTED', info: { error: { code: 4001, message: 'User rejected the request.' } } }
    assert.equal(walletErrorCode(rejected), 4001)
    assert.equal(extractWalletErrorMessage(rejected), 'User rejected the request.')
  })

  it('extracts 6-digit verification codes and computes cell active/selected states accurately', () => {
    assert.equal(codeOf('123 456'), '123456')
    assert.equal(codeOf('123-456'), '123456')
    assert.equal(codeOf('Your 0G code is 482 913.'), '482913')
    assert.equal(codeOf('48a29'), '4829')
    assert.equal(codeOf('12345678'), '123456')

    const empty = codeCellStates('', 0, 0)
    assert.equal(empty.length, 6)
    assert.equal(empty[0].active, 'before')
    assert.equal(empty.filter((c) => c.active !== null).length, 1)

    const fullEnd = codeCellStates('482913', 6, 6)
    assert.equal(fullEnd[5].active, 'after')
    assert.equal(fullEnd[5].digit, '3')
    assert.equal(fullEnd.filter((c) => c.selected).length, 0)

    const range = codeCellStates('482913', 0, 6)
    assert.equal(range.filter((c) => c.selected).length, 6)
    assert.equal(range.filter((c) => c.active !== null).length, 0)
  })
})

// 7. Bottom dock upload tray timer and AI suggestions helpers
describe('Upload tray timer and AI suggestions helpers', () => {
  function makeFakeClock() {
    let now = 0
    let nextId = 1
    const tasks = new Map()
    return {
      clock: {
        schedule: (fn, ms) => {
          const id = nextId++
          tasks.set(id, { fn, at: now + ms })
          return id
        },
        cancel: (id) => {
          tasks.delete(id)
        },
      },
      advance: (ms) => {
        const target = now + ms
        while (true) {
          let earliest = null
          for (const [id, task] of tasks) {
            if (task.at <= target && (!earliest || task.at < earliest.at)) {
              earliest = { id, ...task }
            }
          }
          if (!earliest) break
          now = earliest.at
          tasks.delete(earliest.id)
          earliest.fn()
        }
        now = target
      },
    }
  }

  it('auto-dismisses 4 s after arming and pauses/restarts in full across overlapping holds', () => {
    const fake = makeFakeClock()
    let expired = 0
    const timer = new TrayTimer(() => expired++, fake.clock)

    assert.equal(TRAY_CLOSE_AFTER_MS, 4000)
    assert.equal(timer.running, false)

    // Arming starts a 4 s countdown
    timer.arm(true)
    assert.equal(timer.running, true)
    fake.advance(3999)
    assert.equal(expired, 0)

    // Pointer hold pauses countdown; advancing well past 4 s must not expire
    timer.hold('pointer', true)
    assert.equal(timer.running, false)
    fake.advance(10_000)
    assert.equal(expired, 0)

    // Second overlapping hold (keyboard focus) keeps it paused after pointer leaves
    timer.hold('keyboard focus', true)
    timer.hold('pointer', false)
    assert.equal(timer.running, false)
    fake.advance(10_000)
    assert.equal(expired, 0)

    // Releasing the last hold restarts the FULL 4 s countdown from 0
    timer.hold('keyboard focus', false)
    assert.equal(timer.running, true)
    fake.advance(3999)
    assert.equal(expired, 0)
    fake.advance(1)
    assert.equal(expired, 1)
    assert.equal(timer.running, false)

    // Re-arming and disarming (e.g., manual toggle or new upload) cancels expiry
    timer.arm(true)
    fake.advance(2000)
    timer.arm(false)
    fake.advance(10_000)
    assert.equal(expired, 1)
    timer.dispose()
  })

  it('classifies upload queues so only all-succeeded finished batches arm auto-dismiss', () => {
    assert.deepEqual(classifyUploadQueue([]), {
      total: 0,
      doneCount: 0,
      failedCount: 0,
      cancelledCount: 0,
      activeCount: 0,
      finished: false,
      succeeded: false,
    })
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'done' }]).succeeded, true)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'uploading' }]).succeeded, false)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'queued' }]).succeeded, false)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'error' }]).succeeded, false)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'error' }]).finished, true)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'cancelled' }]).succeeded, false)
    assert.equal(classifyUploadQueue([{ state: 'done' }, { state: 'cancelled' }]).finished, true)
  })

  it('groups move suggestions by destination path in order, formats paths, and advances tag cards cleanly', () => {
    assert.equal(SUGGEST_FILES_SHOWN, 3)
    assert.equal(SUGGEST_NAME_MAX, 40)
    assert.equal(SUGGEST_COUNT_FROM, 30)

    const grouped = groupMoveSuggestions([
      { item: 'a', to: 'Photos/2026' },
      { item: 'b', to: 'Contracts' },
      { item: 'c', to: 'Photos/2026' },
      { item: 'd', to: 'Taxes 2026' },
    ])
    assert.deepEqual(
      grouped.map((g) => [g.to, g.items.map((x) => x.item)]),
      [
        ['Photos/2026', ['a', 'c']],
        ['Contracts', ['b']],
        ['Taxes 2026', ['d']],
      ]
    )
    assert.equal(formatDestPath('Photos/2026', 'My drive'), 'Photos / 2026')
    assert.equal(formatDestPath('', 'My drive'), 'My drive')

    const tags = [{ key: 'g1' }, { key: 'g2' }, { key: 'g3' }]
    assert.equal(nextTagAfterDecision(tags, 'g1'), 'g2')
    assert.equal(nextTagAfterDecision(tags, 'g2'), 'g3')
    assert.equal(nextTagAfterDecision(tags, 'g3'), 'g2')
    assert.equal(nextTagAfterDecision([{ key: 'only' }], 'only'), null)
  })
})

// 9. Phone tray swipe-down-to-close geometry, thresholds, and scroll-edge invariants (useSheetDrag.ts)
describe('useSheetDrag.ts swipe-down-to-close invariants', () => {
  it('enforces 4 px movement slop and downward-dominant drag claim', () => {
    assert.equal(SHEET_DRAG_SLOP, 4)
    assert.equal(sheetDragDecision(0, 0), 'wait')
    assert.equal(sheetDragDecision(2, 3), 'wait')
    assert.equal(sheetDragDecision(0, 3.9), 'wait')
    assert.equal(sheetDragDecision(0, 4), 'claim')
    assert.equal(sheetDragDecision(3, 5), 'claim')
    assert.equal(sheetDragDecision(-3, 5), 'claim')
    assert.equal(sheetDragDecision(4, 4), 'reject')
    assert.equal(sheetDragDecision(5, 3), 'reject')
    assert.equal(sheetDragDecision(0, -5), 'reject')
    assert.equal(sheetDragDecision(-5, -2), 'reject')
  })

  it('computes close threshold as min(100 px, height / 3) or flick >= 24 px at >= 0.5 px/ms', () => {
    assert.equal(SHEET_CLOSE_DISTANCE, 100)
    assert.equal(SHEET_CLOSE_SHARE, 1 / 3)
    assert.equal(SHEET_FLICK_DISTANCE, 24)
    assert.equal(SHEET_FLICK_SPEED, 0.5)
    assert.equal(SHEET_SPEED_WINDOW_MS, 100)

    // Tall sheet (600 px): capped at 100 px
    assert.equal(shouldCloseSheet({ distance: 99, height: 600, speed: 0.1 }), false)
    assert.equal(shouldCloseSheet({ distance: 100, height: 600, speed: 0.1 }), true)

    // Short sheet (210 px): height / 3 = 70 px
    assert.equal(shouldCloseSheet({ distance: 69, height: 210, speed: 0.1 }), false)
    assert.equal(shouldCloseSheet({ distance: 70, height: 210, speed: 0.1 }), true)

    // Quick flick: >= 24 px at >= 0.5 px/ms
    assert.equal(shouldCloseSheet({ distance: 23, height: 600, speed: 0.9 }), false)
    assert.equal(shouldCloseSheet({ distance: 24, height: 600, speed: 0.49 }), false)
    assert.equal(shouldCloseSheet({ distance: 24, height: 600, speed: 0.5 }), true)
    assert.equal(shouldCloseSheet({ distance: 40, height: 600, speed: 1.2 }), true)
  })

  it('computes recent velocity over the 100 ms window and clamps scrim visibility to [0, 1]', () => {
    assert.equal(sheetDragSpeed([], 100), 0)
    assert.equal(sheetDragSpeed([{ y: 10, time: 100 }], 100), 0)
    // Ignores stale marks older than 100 ms
    const marks = [
      { y: 0, time: 0 },
      { y: 10, time: 150 },
      { y: 60, time: 200 },
    ]
    assert.equal(sheetDragSpeed(marks, 200), 1)
    assert.equal(sheetDragSpeed(marks, 350), 0)

    assert.equal(sheetScrimShown(0, 400), 1)
    assert.equal(sheetScrimShown(100, 400), 0.75)
    assert.equal(sheetScrimShown(400, 400), 0)
    assert.equal(sheetScrimShown(500, 400), 0)
    assert.equal(sheetScrimShown(-20, 400), 1)
    assert.equal(sheetScrimShown(50, 0), 1)
  })

  it('detects scrollable containers and top scroll edge for both normal and column-reverse flows', () => {
    assert.equal(isScrollableY({ scrollHeight: 500, clientHeight: 300 }, 'auto'), true)
    assert.equal(isScrollableY({ scrollHeight: 500, clientHeight: 300 }, 'scroll'), true)
    assert.equal(isScrollableY({ scrollHeight: 500, clientHeight: 300 }, 'hidden'), false)
    assert.equal(isScrollableY({ scrollHeight: 300, clientHeight: 300 }, 'auto'), false)

    // Normal flow: top is scrollTop < 1
    assert.equal(scrollRoomAbove({ scrollHeight: 500, clientHeight: 300, scrollTop: 0 }, 'column'), 0)
    assert.equal(scrollRoomAbove({ scrollHeight: 500, clientHeight: 300, scrollTop: 42 }, 'column'), 42)

    // column-reverse (e.g. chat log): scrollTop is 0 at bottom (latest), negative up to -(scrollHeight - clientHeight) at oldest/top
    assert.equal(scrollRoomAbove({ scrollHeight: 500, clientHeight: 300, scrollTop: 0 }, 'column-reverse'), 200)
    assert.equal(scrollRoomAbove({ scrollHeight: 500, clientHeight: 300, scrollTop: -120 }, 'column-reverse'), 80)
    assert.equal(scrollRoomAbove({ scrollHeight: 500, clientHeight: 300, scrollTop: -200 }, 'column-reverse'), 0)
  })

  it('validates cross-origin 0ga:drag bridge payloads strictly', () => {
    assert.deepEqual(parseSheetDragMessage({ type: '0ga:drag', phase: 'start', dy: 6, t: 100 }), {
      phase: 'start',
      dy: 6,
      t: 100,
    })
    assert.deepEqual(parseSheetDragMessage({ type: '0ga:drag', phase: 'move', dy: 84.5, t: 140 }), {
      phase: 'move',
      dy: 84.5,
      t: 140,
    })
    assert.deepEqual(parseSheetDragMessage({ type: '0ga:drag', phase: 'end', dy: 120, t: 180 }), {
      phase: 'end',
      dy: 120,
      t: 180,
    })
    assert.deepEqual(parseSheetDragMessage({ type: '0ga:drag', phase: 'cancel', dy: 0, t: 190 }), {
      phase: 'cancel',
      dy: 0,
      t: 190,
    })
    assert.equal(parseSheetDragMessage(null), null)
    assert.equal(parseSheetDragMessage([]), null)
    assert.equal(parseSheetDragMessage({ type: '0ga:close', phase: 'start', dy: 0, t: 1 }), null)
    assert.equal(parseSheetDragMessage({ type: '0ga:drag', phase: 'drag', dy: 10, t: 1 }), null)
    assert.equal(parseSheetDragMessage({ type: '0ga:drag', phase: 'move', dy: Number.NaN, t: 1 }), null)
    assert.equal(parseSheetDragMessage({ type: '0ga:drag', phase: 'move', dy: 50000, t: 1 }), null)
    assert.equal(parseSheetDragMessage({ type: '0ga:drag', phase: 'move', dy: 10, t: -5 }), null)
  })
})

describe('BootSplash stage schedule and Boot Gate terminal invariants', () => {
  it('maps elapsed milliseconds to quiet, status, and stalled stages monotonically', () => {
    assert.deepEqual(BOOT_STAGES, [
      ['quiet', 0],
      ['status', 350],
      ['stalled', 7000],
    ])
    assert.equal(stageAt(-50), 'quiet')
    assert.equal(stageAt(0), 'quiet')
    assert.equal(stageAt(349), 'quiet')
    assert.equal(stageAt(350), 'status')
    assert.equal(stageAt(6999), 'status')
    assert.equal(stageAt(7000), 'stalled')
    assert.equal(stageAt(30_000), 'stalled')
  })

  it('holds Boot Gate until a terminal screen is settled and never traps on errors', () => {
    const base = {
      reconnecting: true,
      hasWallet: false,
      backupCheckError: false,
      otherWallet: false,
      needSignIn: false,
      hasBackup: null,
      hasCard: false,
      localKeyMatchesCard: false,
      driveReady: false,
      driveInitSettled: false,
      setupStandingReady: false,
    }
    // Reconnecting without wallet holds splash until reconnect ends
    assert.equal(isBootTerminal(base), false)
    assert.equal(isBootTerminal({ ...base, reconnecting: false }), true)

    // Wallet adopted, checkBackup in flight -> hold
    const connected = { ...base, reconnecting: false, hasWallet: true }
    assert.equal(isBootTerminal(connected), false)

    // Early terminal states
    assert.equal(isBootTerminal({ ...connected, backupCheckError: true }), true)
    assert.equal(isBootTerminal({ ...connected, otherWallet: true }), true)
    assert.equal(isBootTerminal({ ...connected, needSignIn: true }), true)

    // Existing drive, key missing/mismatched -> settles straight to Open your drive
    assert.equal(isBootTerminal({ ...connected, hasBackup: true, hasCard: true, localKeyMatchesCard: false }), true)

    // Existing drive, matching local key -> holds until loadDrive finishes (success or error)
    assert.equal(isBootTerminal({ ...connected, hasBackup: true, hasCard: true, localKeyMatchesCard: true }), false)
    assert.equal(
      isBootTerminal({ ...connected, hasBackup: true, hasCard: true, localKeyMatchesCard: true, driveReady: true }),
      true
    )
    assert.equal(
      isBootTerminal({ ...connected, hasBackup: true, hasCard: true, localKeyMatchesCard: true, driveInitSettled: true }),
      true
    )

    // New drive (no backup) -> holds until setupStanding resolves
    assert.equal(isBootTerminal({ ...connected, hasBackup: false, setupStandingReady: false }), false)
    assert.equal(isBootTerminal({ ...connected, hasBackup: false, setupStandingReady: true }), true)
  })
})
