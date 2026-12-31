// Sidebar folder tree selection and phone drawer/FAB, sticky scroll fade, selection borders,
// unclipped focus rings, multi-select Shift/Ctrl+Click ranges, and toolbar Type filter regressions.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { dismissToasts } from './layout-audit-helpers.mjs'

export async function runInteractionAndOverlayChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
}) {
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })

    const refCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const refPage = await refCtx.newPage()
    refPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    refPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(refCtx, refPage, wallet, state)
    await refPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await refPage.goto(server.url)
    await refPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    await refPage.locator('.folder-row', { hasText: 'Photos' }).locator('.folder-open').dblclick()
    await refPage.locator('.breadcrumb').getByText('Photos').waitFor()
    for (const subName of ['2025', '2026']) {
      await refPage.locator('.sidebar .new-btn').click()
      await refPage.getByRole('menuitem', { name: 'New folder', exact: true }).click()
      await refPage.locator('.new-folder-modal').waitFor()
      await refPage.locator('#new-folder-name').fill(subName)
      await refPage.locator('.new-folder-modal button[type="submit"]').click()
      await refPage.locator('.new-folder-modal').waitFor({ state: 'detached' })
      await refPage.locator(`.folder-open[data-folder-path="Photos/${subName}"]`).waitFor({ timeout: 10_000 })
    }
    await refPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await refPage.locator('.file-table tbody tr').first().waitFor()

    const collapsePhotosBtn = refPage.locator('.sidebar .tree-row', { hasText: 'Photos' }).locator('.tree-caret')
    if ((await collapsePhotosBtn.getAttribute('aria-expanded')) === 'true') {
      await collapsePhotosBtn.click()
    }
    await refPage.locator('.sidebar .tree-row', { hasText: '2026' }).waitFor({ state: 'detached' })

    const rootSidebarState = await refPage.evaluate(() => {
      const myDrive = [...document.querySelectorAll('.sidebar .nav-item')].find((el) => el.textContent?.trim() === 'My drive')
      const selectedTrees = document.querySelectorAll('.sidebar .tree-row.selected').length
      return {
        ok: Boolean(myDrive?.classList.contains('active')) && selectedTrees === 0,
        myDriveActive: Boolean(myDrive?.classList.contains('active')),
        selectedTrees,
      }
    })
    check('Root drive highlights My drive and has no selected folder row', Boolean(rootSidebarState.ok), JSON.stringify(rootSidebarState))

    const desktopSidebarClean = await refPage.evaluate(() => {
      const actsCount = document.querySelectorAll('.sidebar .tree-row .tree-acts').length
      const photosRow = [...document.querySelectorAll('.sidebar .tree-row')].find((el) =>
        el.textContent?.includes('Photos')
      )
      const hasChevron = Boolean(photosRow?.querySelector('button.tree-caret'))
      return { ok: actsCount === 0 && hasChevron, actsCount, hasChevron }
    })
    check(
      'Desktop sidebar folder rows have zero hover .tree-acts and parent folders show left disclosure chevron',
      Boolean(desktopSidebarClean.ok),
      JSON.stringify(desktopSidebarClean)
    )

    await refPage.locator('.folder-row', { hasText: 'Contracts' }).locator('.folder-open').dblclick()
    await refPage.locator('.breadcrumb').getByText('Contracts').waitFor()
    const contractsSidebarState = await refPage.evaluate(() => {
      const myDrive = [...document.querySelectorAll('.sidebar .nav-item')].find((el) => el.textContent?.trim() === 'My drive')
      const selected = [...document.querySelectorAll('.sidebar .tree-row.selected')].map((el) => el.querySelector('.tree-name')?.textContent?.trim())
      return {
        ok: Boolean(myDrive && !myDrive.classList.contains('active')) && JSON.stringify(selected) === JSON.stringify(['Contracts']),
        myDriveActive: Boolean(myDrive?.classList.contains('active')),
        selected,
      }
    })
    check('Opening Contracts deselects My drive and selects Contracts in sidebar', Boolean(contractsSidebarState.ok), JSON.stringify(contractsSidebarState))

    await refPage.locator('.sidebar .tree-row', { hasText: 'Photos' }).locator('.tree-label').click()
    await refPage.locator('.folder-open[data-folder-path="Photos/2026"]').waitFor()
    await refPage.locator('.sidebar .tree-row', { hasText: '2026' }).locator('.tree-label').waitFor()
    const photosCollapseAgain = refPage.locator('.sidebar .tree-row', { hasText: 'Photos' }).locator('.tree-caret')
    await refPage.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await refPage.locator('.file-table tbody tr').first().waitFor()
    if ((await photosCollapseAgain.getAttribute('aria-expanded')) === 'true') {
      await photosCollapseAgain.click()
    }
    await refPage.locator('.folder-row', { hasText: 'Photos' }).locator('.folder-open').dblclick()
    await refPage.locator('.folder-open[data-folder-path="Photos/2026"]').dblclick()
    await refPage.locator('.breadcrumb').getByText('2026').waitFor()
    await refPage.locator('.sidebar .tree-row.selected', { hasText: '2026' }).waitFor()
    const nestedSidebarState = await refPage.evaluate(() => {
      const myDrive = [...document.querySelectorAll('.sidebar .nav-item')].find((el) => el.textContent?.trim() === 'My drive')
      const photosCaret = [...document.querySelectorAll('.sidebar .tree-row')].find((r) => r.textContent?.includes('Photos'))?.querySelector('.tree-caret')
      const selectedRows = [...document.querySelectorAll('.sidebar .tree-row.selected')]
      const selected = selectedRows.map((el) => el.querySelector('.tree-name')?.textContent?.trim())
      const selRow = selectedRows[0]
      const selLabel = selRow?.querySelector('.tree-label')
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--tree-bg-selected)'
      document.body.append(probe)
      const wantBg = getComputedStyle(probe).backgroundColor
      probe.remove()
      const rowBg = selRow ? getComputedStyle(selRow).backgroundColor : ''
      return {
        ok:
          Boolean(myDrive && !myDrive.classList.contains('active') && !myDrive.hasAttribute('aria-current')) &&
          photosCaret?.getAttribute('aria-expanded') === 'true' &&
          JSON.stringify(selected) === JSON.stringify(['2026']) &&
          rowBg === wantBg &&
          rowBg !== 'rgba(0, 0, 0, 0)' &&
          selLabel?.getAttribute('aria-current') === 'page',
        myDriveActive: Boolean(myDrive?.classList.contains('active')),
        photosExpanded: photosCaret?.getAttribute('aria-expanded'),
        selected,
        rowBg,
        wantBg,
        ariaCurrent: selLabel?.getAttribute('aria-current') ?? null,
      }
    })
    check('Navigating into nested Photos/2026 auto-expands Photos, fills .tree-row.selected background, and sets aria-current="page"', Boolean(nestedSidebarState.ok), JSON.stringify(nestedSidebarState))

    await refPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await refPage.locator('.file-table tbody tr').first().waitFor()

    await refPage.setViewportSize({ width: 1280, height: 260 })
    const paneScrollCheck = await refPage.evaluate(async () => {
      const pane = document.querySelector('.workspace-pane')
      const header = document.querySelector('.header')
      const th = document.querySelector('.file-table thead th.col-name')
      if (!pane || !header || !th) return { ok: false, missing: true }
      const paneCs = getComputedStyle(pane)
      const thCs = getComputedStyle(th)
      const docScroll = document.documentElement.scrollHeight - window.innerHeight
      pane.scrollTop = 0
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const afterAtTop = getComputedStyle(th, '::after')
      const opAtTop = Number.parseFloat(afterAtTop.opacity)
      const fadeH = afterAtTop.height
      const headerTopBefore = header.getBoundingClientRect().top
      const scrollTarget = pane.scrollHeight - pane.clientHeight
      pane.scrollTop = scrollTarget
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      const opScrolled = Number.parseFloat(getComputedStyle(th, '::after').opacity)
      const headerTopAfter = header.getBoundingClientRect().top
      const paneTop = pane.getBoundingClientRect().top
      const thTopAfter = th.getBoundingClientRect().top
      const actualScrollTop = pane.scrollTop
      pane.scrollTop = 0
      return {
        ok:
          docScroll <= 1 &&
          paneCs.overflowY === 'auto' &&
          pane.scrollHeight > pane.clientHeight + 20 &&
          actualScrollTop >= 12 &&
          thCs.position === 'sticky' &&
          thCs.top === '0px' &&
          fadeH === '10px' &&
          opAtTop === 0 &&
          opScrolled === 1 &&
          Math.abs(headerTopAfter - headerTopBefore) <= 0.5 &&
          Math.abs(thTopAfter - paneTop) <= 1.5,
        docScroll,
        overflowY: paneCs.overflowY,
        scrollH: pane.scrollHeight,
        clientH: pane.clientHeight,
        actualScrollTop,
        thPos: thCs.position,
        thTopStyle: thCs.top,
        fadeH,
        opAtTop,
        opScrolled,
        headerTopBefore,
        headerTopAfter,
        paneTop: Math.round(paneTop),
        thTopAfter: Math.round(thTopAfter),
      }
    })
    await refPage.setViewportSize({ width: 1280, height: 900 })
    check(
      '.workspace-pane scrolls independently with sticky thead th and 10 px scroll-driven fade (0 -> 1)',
      Boolean(paneScrollCheck.ok),
      JSON.stringify(paneScrollCheck)
    )

    const darkSelectionBorders = await (async () => {
      const boxes = refPage.locator('.file-table tbody tr input[type="checkbox"]')
      await boxes.nth(0).check()
      await boxes.nth(1).check()
      const res = await refPage.evaluate(() => {
        const nav = document.querySelector('.sidebar .nav-item.active')
        const row0 = document.querySelectorAll('.file-table tbody tr.row-selected')[0]
        const td0 = row0?.querySelector('td.fname')
        return {
          ok:
            Boolean(nav && td0) &&
            getComputedStyle(nav).boxShadow === 'none' &&
            getComputedStyle(td0).boxShadow === 'none',
          navShadow: nav ? getComputedStyle(nav).boxShadow : null,
          tdShadow: td0 ? getComputedStyle(td0).boxShadow : null,
        }
      })
      await refPage.getByRole('button', { name: 'Clear selection' }).click()
      return res
    })()
    check('Dark mode active nav and selected rows keep no selection border', Boolean(darkSelectionBorders.ok), JSON.stringify(darkSelectionBorders))

    await refPage.locator('.header .theme-switch').click()
    await refPage.waitForFunction(() => document.documentElement.dataset.theme === 'light')

    const lightNavAndRows = await (async () => {
      const boxes = refPage.locator('.file-table tbody tr input[type="checkbox"]')
      await boxes.nth(0).check()
      await boxes.nth(1).check()
      const adj = await refPage.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--selected-line)'
        document.body.append(probe)
        const selectedLine = getComputedStyle(probe).color
        probe.remove()
        const nav = document.querySelector('.sidebar .nav-item.active')
        const rows = [...document.querySelectorAll('.file-table tbody tr.row-selected')]
        const r0First = getComputedStyle(rows[0].querySelector('td:first-child')).boxShadow
        const r0Mid = getComputedStyle(rows[0].querySelector('td.fname')).boxShadow
        const r0Last = getComputedStyle(rows[0].querySelector('td:last-child')).boxShadow
        const r1First = getComputedStyle(rows[1].querySelector('td:first-child')).boxShadow
        const r1Mid = getComputedStyle(rows[1].querySelector('td.fname')).boxShadow
        const r1Last = getComputedStyle(rows[1].querySelector('td:last-child')).boxShadow
        const topOnly = `${selectedLine} 0px 1px 0px 0px inset`
        const bottomOnly = `${selectedLine} 0px -1px 0px 0px inset`
        const startOnly = `${selectedLine} 1px 0px 0px 0px inset`
        const endOnly = `${selectedLine} -1px 0px 0px 0px inset`
        return {
          ok:
            Boolean(nav && rows.length === 2) &&
            getComputedStyle(nav).boxShadow.includes(selectedLine) &&
            r0Mid.includes(topOnly) &&
            !r0Mid.includes(bottomOnly) &&
            r0First.includes(startOnly) &&
            r0Last.includes(endOnly) &&
            !r1Mid.includes(topOnly) &&
            r1Mid.includes(bottomOnly) &&
            r1First.includes(startOnly) &&
            r1Last.includes(endOnly),
          selectedLine,
          navShadow: nav ? getComputedStyle(nav).boxShadow : null,
          r0Mid,
          r1Mid,
        }
      })
      await boxes.nth(1).uncheck()
      const single = await refPage.evaluate(() => {
        const probe = document.createElement('span')
        probe.style.color = 'var(--selected-line)'
        document.body.append(probe)
        const selectedLine = getComputedStyle(probe).color
        probe.remove()
        const row = document.querySelector('.file-table tbody tr.row-selected')
        const mid = getComputedStyle(row.querySelector('td.fname')).boxShadow
        return {
          ok:
            mid.includes(`${selectedLine} 0px 1px 0px 0px inset`) &&
            mid.includes(`${selectedLine} 0px -1px 0px 0px inset`),
          mid,
        }
      })
      await refPage.getByRole('button', { name: 'Clear selection' }).click()
      return { adj, single }
    })()
    check(
      'Light mode nav-item.active and adjacent row-selected rows share continuous --selected-line outline',
      Boolean(lightNavAndRows.adj.ok && lightNavAndRows.single.ok),
      JSON.stringify(lightNavAndRows)
    )

    const firstRefRow = refPage.locator('.file-table tbody tr').first()
    await firstRefRow.hover()
    await firstRefRow.getByRole('button', { name: 'Move to…' }).click()
    await refPage.locator('.move-modal').waitFor()
    await refPage.locator('.move-opt', { has: refPage.locator('.move-name', { hasText: /^Photos$/ }) }).click()
    const lightMoveOpt = await refPage.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--selected-line)'
      document.body.append(probe)
      const selectedLine = getComputedStyle(probe).color
      probe.remove()
      const opt = document.querySelector('.move-opt.selected')
      const shadow = opt ? getComputedStyle(opt).boxShadow : ''
      return { ok: Boolean(opt && shadow.includes(selectedLine)), shadow, selectedLine }
    })
    check('Light mode move-opt.selected has --selected-line border', Boolean(lightMoveOpt.ok), JSON.stringify(lightMoveOpt))
    await refPage.keyboard.press('Escape')
    await refPage.locator('.move-modal').waitFor({ state: 'detached' })

    await refPage.locator('.folder-row', { hasText: 'Contracts' }).locator('.folder-open').dblclick()
    await refPage.locator('.sidebar .tree-row.selected', { hasText: 'Contracts' }).waitFor()
    const lightTreeSelected = await refPage.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--selected-line)'
      document.body.append(probe)
      const selectedLine = getComputedStyle(probe).color
      probe.remove()
      const row = document.querySelector('.sidebar .tree-row.selected')
      const shadow = row ? getComputedStyle(row).boxShadow : ''
      return { ok: Boolean(row && shadow.includes(selectedLine)), shadow, selectedLine }
    })
    check('Light mode tree-row.selected has --selected-line border', Boolean(lightTreeSelected.ok), JSON.stringify(lightTreeSelected))
    await refPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await refPage.locator('.file-table tbody tr').first().waitFor()

    await refPage.locator('.file-table tbody tr').first().locator('input[type="checkbox"]').focus()
    await refPage.keyboard.press('Tab')
    const fnameFocusCheck = await refPage.evaluate(() => {
      const btn = document.activeElement
      if (!btn || !btn.classList.contains('fname-btn')) return { ok: false, tag: btn?.className ?? null }
      const cs = getComputedStyle(btn)
      const w = Number.parseFloat(cs.outlineWidth)
      const off = Number.parseFloat(cs.outlineOffset)
      const reach = Math.max(0, w + off)
      const r = btn.getBoundingClientRect()
      const clipAncestors = []
      for (let p = btn.parentElement; p && p !== document.body; p = p.parentElement) {
        const pcs = getComputedStyle(p)
        if (pcs.overflowX !== 'visible' || pcs.overflowY !== 'visible') {
          const pr = p.getBoundingClientRect()
          const clipped =
            r.left - reach < pr.left - 0.5 ||
            r.right + reach > pr.right + 0.5 ||
            r.top - reach < pr.top - 0.5 ||
            r.bottom + reach > pr.bottom + 0.5
          clipAncestors.push({ cls: p.className, overflowX: pcs.overflowX, overflowY: pcs.overflowY, clipped })
        }
      }
      return {
        ok:
          cs.outlineStyle === 'solid' &&
          w >= 2 &&
          clipAncestors.every((a) => !a.clipped) &&
          getComputedStyle(btn.closest('.fname-text')).overflow === 'visible',
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        outlineOffset: cs.outlineOffset,
        clipAncestors,
      }
    })
    check('List view .fname-btn focus ring is unclipped on all 4 sides', Boolean(fnameFocusCheck.ok), JSON.stringify(fnameFocusCheck))

    await refPage.evaluate(() => {
      delete window.showSaveFilePicker
    })
    await refPage.route('https://mock-hot.test/blob/**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/octet-stream', body: Buffer.from('corrupt') })
    })
    const notesRefRow = refPage.locator('.file-table tbody tr', { hasText: 'notes.md' })
    await notesRefRow.hover()
    await notesRefRow.getByRole('button', { name: 'Download' }).click()
    await refPage.locator('.toast-stack-region[role="alert"] .toast.error').waitFor({ timeout: 10_000 })
    await refPage.unroute('https://mock-hot.test/blob/**')
    const errorToastRegion = await refPage.evaluate(() => {
      const alertRegion = document.querySelector('.toast-stack-region[role="alert"]')
      const statusRegion = document.querySelector('.toast-stack-region[role="status"]')
      const alertToast = alertRegion?.querySelector('.toast.error')
      if (!alertRegion || !statusRegion || !alertToast) return { ok: false, missing: true }
      return {
        ok:
          !alertRegion.closest('[role="status"]') &&
          !alertToast.closest('[role="status"]') &&
          !statusRegion.contains(alertRegion) &&
          !statusRegion.contains(alertToast),
        alertText: alertToast.querySelector('.toast-text')?.textContent?.trim() ?? '',
      }
    })
    check('Error Toast (role="alert") is not nested inside [role="status"]', Boolean(errorToastRegion.ok), JSON.stringify(errorToastRegion))
    await dismissToasts(refPage)

    await refPage.getByRole('button', { name: 'Grid view' }).click()
    await refPage.locator('.tile.v1').first().waitFor()
    await refPage.locator('.tile.v1').first().locator('.tile-check').check()
    const tileSelLight = await refPage.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--selected-line)'
      document.body.append(probe)
      const selectedLine = getComputedStyle(probe).color
      probe.remove()
      const tile = document.querySelector('.tile.tile-selected')
      const cs = tile ? getComputedStyle(tile) : null
      return {
        ok: Boolean(cs && cs.outlineStyle === 'solid' && cs.outlineColor === selectedLine && cs.outlineOffset === '-1px'),
        outlineStyle: cs?.outlineStyle,
        outlineColor: cs?.outlineColor,
        outlineOffset: cs?.outlineOffset,
        selectedLine,
      }
    })
    check('Light mode tile.tile-selected has --selected-line outline', Boolean(tileSelLight.ok), JSON.stringify(tileSelLight))

    await refPage.locator('.tile.v1').first().locator('.tile-check').focus()
    await refPage.keyboard.press('Tab')
    const tileMediaFocusCheck = await refPage.evaluate(() => {
      const media = document.activeElement
      const tile = media?.closest('.tile')
      if (!media || !media.classList.contains('tile-media') || !tile) return { ok: false, cls: media?.className ?? null }
      const mcs = getComputedStyle(media)
      const tcs = getComputedStyle(tile)
      const mr = media.getBoundingClientRect()
      const tr = tile.getBoundingClientRect()
      const w = Number.parseFloat(mcs.outlineWidth)
      const off = Number.parseFloat(mcs.outlineOffset)
      const reach = w + off
      const borderL = Number.parseFloat(tcs.borderLeftWidth)
      const borderR = Number.parseFloat(tcs.borderRightWidth)
      const borderT = Number.parseFloat(tcs.borderTopWidth)
      const borderB = Number.parseFloat(tcs.borderBottomWidth)
      const unclipped =
        mr.left - reach >= tr.left + borderL - 0.5 &&
        mr.right + reach <= tr.right - borderR + 0.5 &&
        mr.top - reach >= tr.top + borderT - 0.5 &&
        mr.bottom + reach <= tr.bottom - borderB + 0.5
      return {
        ok:
          mcs.outlineStyle === 'solid' &&
          w >= 2 &&
          off <= -w &&
          unclipped &&
          tcs.outlineColor === 'rgba(0, 0, 0, 0)',
        outlineStyle: mcs.outlineStyle,
        outlineWidth: mcs.outlineWidth,
        outlineOffset: mcs.outlineOffset,
        unclipped,
        tileOutlineColor: tcs.outlineColor,
      }
    })
    check('Grid view .tile-media focus ring is unclipped and suppresses tile-selected outline', Boolean(tileMediaFocusCheck.ok), JSON.stringify(tileMediaFocusCheck))

    await refPage.keyboard.press('Tab')
    const tileNameFocusCheck = await refPage.evaluate(() => {
      const btn = document.activeElement
      const tile = btn?.closest('.tile')
      if (!btn || !btn.classList.contains('tile-name') || !tile) return { ok: false, cls: btn?.className ?? null }
      const bcs = getComputedStyle(btn)
      const tcs = getComputedStyle(tile)
      const br = btn.getBoundingClientRect()
      const tr = tile.getBoundingClientRect()
      const w = Number.parseFloat(bcs.outlineWidth)
      const off = Number.parseFloat(bcs.outlineOffset)
      const reach = Math.max(0, w + off)
      const unclipped =
        br.left - reach >= tr.left + Number.parseFloat(tcs.borderLeftWidth) - 0.5 &&
        br.right + reach <= tr.right - Number.parseFloat(tcs.borderRightWidth) + 0.5 &&
        br.top - reach >= tr.top + Number.parseFloat(tcs.borderTopWidth) - 0.5 &&
        br.bottom + reach <= tr.bottom - Number.parseFloat(tcs.borderBottomWidth) + 0.5
      return {
        ok: bcs.outlineStyle === 'solid' && w >= 2 && unclipped,
        outlineStyle: bcs.outlineStyle,
        outlineWidth: bcs.outlineWidth,
        outlineOffset: bcs.outlineOffset,
        unclipped,
      }
    })
    check('Grid view .tile-name.fname-btn focus ring is unclipped on all 4 sides', Boolean(tileNameFocusCheck.ok), JSON.stringify(tileNameFocusCheck))

    await refCtx.close()

    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'light' })
    const phonePage = await phoneCtx.newPage()
    phonePage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    phonePage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(phoneCtx, phonePage, wallet, state)
    await phonePage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'light')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await phonePage.goto(server.url)
    await phonePage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    const phoneScrollbarGutter = await phonePage.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter)
    check('Phone <= 760 px html scrollbar-gutter is auto', phoneScrollbarGutter === 'auto', String(phoneScrollbarGutter))

    const phoneFabGroup = await phonePage.evaluate(() => {
      const grp = document.querySelector('.drive-actions')
      const btns = [...(grp?.querySelectorAll('button') ?? [])]
      return {
        role: grp?.getAttribute('role') ?? null,
        label: grp?.getAttribute('aria-label') ?? null,
        firstIsNewFolder: btns[0]?.getAttribute('data-guide') === 'new-folder',
        secondIsUpload: btns[1]?.classList.contains('upload-target') ?? false,
      }
    })
    await phonePage.locator('.drive-actions [data-guide="new-folder"]').focus()
    await phonePage.keyboard.press('Tab')
    const phoneFabTabTarget = await phonePage.evaluate(() => Boolean(document.activeElement?.classList.contains('upload-target')))
    check(
      'Phone 390 FAB uses role="group" and Tab order New folder then Upload',
      phoneFabGroup.role === 'group' &&
        Boolean(phoneFabGroup.label) &&
        phoneFabGroup.firstIsNewFolder &&
        phoneFabGroup.secondIsUpload &&
        phoneFabTabTarget,
      JSON.stringify({ ...phoneFabGroup, phoneFabTabTarget })
    )
    const phoneNoNew = await phonePage.evaluate(() => {
      const shown = (el) => Boolean(el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0)
      const fab = document.querySelector('.drive-actions')
      const fr = fab?.getBoundingClientRect()
      const folderLabel = fab?.querySelector('[data-guide="new-folder"] .label')
      const uploadLabel = fab?.querySelector('.upload-target .label')
      return {
        newShown: shown(document.querySelector('.sidebar .nav-new')),
        fabFixed: Boolean(fab && getComputedStyle(fab).position === 'fixed'),
        fabInView: Boolean(fr && fr.right <= innerWidth && fr.bottom <= innerHeight && fr.width > 0),
        fabButtons: [...(fab?.querySelectorAll('button') ?? [])].map((b) => b.getAttribute('aria-label')),
        folderLabelHidden: !shown(folderLabel),
        uploadLabelShown: shown(uploadLabel),
      }
    })
    check(
      'Phone 390 has no New button, keeps floating icon-only New folder beside Upload',
      !phoneNoNew.newShown &&
        phoneNoNew.fabFixed &&
        phoneNoNew.fabInView &&
        phoneNoNew.fabButtons.join('|') === 'New folder|Upload' &&
        phoneNoNew.folderLabelHidden &&
        phoneNoNew.uploadLabelShown,
      JSON.stringify(phoneNoNew)
    )

    await phonePage.getByRole('button', { name: 'Navigation', exact: true }).click()
    await phonePage.locator('.sidebar.open').waitFor()
    const phoneTreeVisible = await phonePage.evaluate(() => {
      const tree = document.querySelector('.sidebar.open .folder-tree')
      const driveCaret = document.querySelector('.sidebar.open .drive-caret')
      if (!tree || !driveCaret) return { ok: false, missing: true }
      const cs = getComputedStyle(tree)
      const dcr = driveCaret.getBoundingClientRect()
      const labels = [...tree.querySelectorAll('.tree-label')]
      const carets = [...tree.querySelectorAll('.tree-caret:not(.spacer)')]
      const minLabelH = labels.length ? Math.min(...labels.map((el) => el.getBoundingClientRect().height)) : 0
      const minCaretH = carets.length ? Math.min(...carets.map((el) => el.getBoundingClientRect().height)) : 0
      const minCaretW = carets.length ? Math.min(...carets.map((el) => el.getBoundingClientRect().width)) : 0
      return {
        ok:
          cs.display !== 'none' &&
          getComputedStyle(driveCaret).display !== 'none' &&
          dcr.width >= 43.5 &&
          dcr.height >= 43.5 &&
          labels.length >= 2 &&
          minLabelH >= 43.5 &&
          minCaretH >= 43.5 &&
          minCaretW >= 43.5,
        display: cs.display,
        driveCaretW: Math.round(dcr.width),
        driveCaretH: Math.round(dcr.height),
        labels: labels.length,
        minLabelH: Math.round(minLabelH),
        minCaretH: Math.round(minCaretH),
        minCaretW: Math.round(minCaretW),
      }
    })
    check('Phone 390 sidebar displays collapsible My drive chevron and folder tree with >= 44 px touch targets', Boolean(phoneTreeVisible.ok), JSON.stringify(phoneTreeVisible))
    await phonePage.locator('.sidebar.open .drive-caret').click()
    const phoneMyDriveFolded = await phonePage.evaluate(() => {
      const tree = document.querySelector('.sidebar.open .folder-tree')
      const caret = document.querySelector('.sidebar.open .drive-caret')
      return Boolean(tree?.hidden && tree.getClientRects().length === 0 && caret?.getAttribute('aria-expanded') === 'false')
    })
    await phonePage.locator('.sidebar.open .drive-caret').click()
    const phoneMyDriveReopened = await phonePage.evaluate(() => {
      const tree = document.querySelector('.sidebar.open .folder-tree')
      const caret = document.querySelector('.sidebar.open .drive-caret')
      return Boolean(tree && !tree.hidden && tree.getClientRects().length > 0 && caret?.getAttribute('aria-expanded') === 'true')
    })
    check('Phone 390 sidebar My drive chevron collapses and re-expands folder tree', phoneMyDriveFolded && phoneMyDriveReopened)
    const phoneDrawerScroll = await phonePage.evaluate(() => {
      const side = document.querySelector('.sidebar.open')
      const area = side?.querySelector('.nav-scroll')
      const end = side?.querySelector('.nav-end')
      if (!side || !area || !end) return { ok: false, missing: true }
      const nav = side.querySelector('.nav').getBoundingClientRect()
      const e = end.getBoundingClientRect()
      return {
        ok: true,
        areaDisplay: getComputedStyle(area).display,
        drawerOverflow: getComputedStyle(side).overflowY,
        endRule: getComputedStyle(end).borderTopWidth,
        endFullWidth: Math.abs(e.left - nav.left) <= 0.5 && Math.abs(e.right - nav.right) <= 0.5,
      }
    })
    check(
      'Phone 390 drawer scrolls as a whole, with no inner scroll area and Settings under a full-width rule',
      phoneDrawerScroll.ok &&
        phoneDrawerScroll.areaDisplay === 'contents' &&
        phoneDrawerScroll.drawerOverflow === 'auto' &&
        phoneDrawerScroll.endRule === '1px' &&
        phoneDrawerScroll.endFullWidth,
      JSON.stringify(phoneDrawerScroll)
    )
    await auditPage(phonePage, 'Phone 390 sidebar tree light', { phone: true })
    const phoneSidebarClean = await phonePage.evaluate(() => {
      const actsCount = document.querySelectorAll('.sidebar.open .folder-tree .tree-row .tree-acts').length
      const photosRow = [...document.querySelectorAll('.sidebar.open .folder-tree .tree-row')].find((el) =>
        el.textContent?.includes('Photos')
      )
      const hasChevron = Boolean(photosRow?.querySelector('button.tree-caret'))
      return { ok: actsCount === 0 && hasChevron, actsCount, hasChevron }
    })
    check('Phone 390 sidebar tree has zero .tree-acts and shows parent disclosure chevron', Boolean(phoneSidebarClean.ok), JSON.stringify(phoneSidebarClean))
    const contractsLabelBox = await phonePage
      .locator('.sidebar.open .folder-tree .tree-row', { hasText: 'Contracts' })
      .locator('.tree-label')
      .boundingBox()
    await phonePage.touchscreen.tap(
      contractsLabelBox.x + contractsLabelBox.width - 12,
      contractsLabelBox.y + contractsLabelBox.height / 2
    )
    await phonePage.locator('.breadcrumb').getByText('Contracts').waitFor()
    await phonePage.waitForFunction(() => !document.querySelector('.sidebar')?.classList.contains('open'))
    const phoneTreeNavigated = await phonePage.evaluate(() => {
      const sb = document.querySelector('.sidebar')
      const myDrive = [...document.querySelectorAll('.sidebar .nav-item')].find((el) => el.textContent?.trim() === 'My drive')
      const selected = [...document.querySelectorAll('.sidebar .tree-row.selected')].map((el) => el.querySelector('.tree-name')?.textContent?.trim())
      return {
        ok:
          Boolean(sb && !sb.classList.contains('open')) &&
          Boolean(myDrive && !myDrive.classList.contains('active')) &&
          JSON.stringify(selected) === JSON.stringify(['Contracts']),
        open: sb?.classList.contains('open'),
        myDriveActive: myDrive?.classList.contains('active'),
        selected,
      }
    })
    check('Phone 390 tapping folder in sidebar opens folder and closes drawer', Boolean(phoneTreeNavigated.ok), JSON.stringify(phoneTreeNavigated))
    await phonePage.getByRole('button', { name: 'Navigation', exact: true }).click()
    await phonePage.locator('.sidebar.open').waitFor()
    await auditPage(phonePage, 'Phone 390 sidebar tree selected Contracts light', { phone: true })
    await phoneCtx.close()
  }

  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })

    const multiCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const multiPage = await multiCtx.newPage()
    multiPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    multiPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(multiCtx, multiPage, wallet, state)
    await multiPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await multiPage.goto(server.url)
    await multiPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    await multiPage.locator('input.file-picker').setInputFiles([
      { name: 'alpha-spec.txt', mimeType: 'text/plain', buffer: Buffer.from('Alpha spec\n') },
      { name: 'beta-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Beta notes\n') },
      { name: 'gamma-draft.txt', mimeType: 'text/plain', buffer: Buffer.from('Gamma draft\n') },
    ])
    await multiPage.waitForFunction(
      () => document.querySelectorAll('.upload-drawer .queue-item .q-state.s-done').length === 3,
      { timeout: 20_000 }
    )
    await multiPage.locator('.file-table tbody tr', { hasText: 'gamma-draft.txt' }).waitFor({ timeout: 20_000 })
    await multiPage.getByRole('button', { name: 'Clear upload list' }).click()
    await multiPage.locator('.upload-drawer').waitFor({ state: 'detached' })

    await multiPage.locator('.file-table tbody tr', { hasText: 'gamma-draft.txt' }).locator('.row-more-btn .more-btn').click()
    await multiPage.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
    await multiPage.locator('.file-table tbody tr', { hasText: 'gamma-draft.txt' }).waitFor({ state: 'detached' })
    await dismissToasts(multiPage)

    const readListSel = () =>
      multiPage.evaluate(() => {
        const rows = [...document.querySelectorAll('.file-table tbody tr')]
        const selected = rows.map((tr, i) => (tr.classList.contains('row-selected') ? i : -1)).filter((i) => i >= 0)
        const checked = rows
          .map((tr, i) => (tr.querySelector('td.td-check input[type="checkbox"]')?.checked ? i : -1))
          .filter((i) => i >= 0)
        return {
          total: rows.length,
          selected,
          checked,
          selCount: document.querySelector('.selection-bar .sel-count')?.textContent?.trim() ?? null,
          previewCount: document.querySelectorAll('.preview-modal').length,
          textSel: window.getSelection()?.toString() ?? '',
        }
      })

    const listRows = multiPage.locator('.file-table tbody tr')
    await listRows.nth(0).locator('td.td-check input[type="checkbox"]').click()
    await multiPage.locator('.selection-bar').waitFor()
    const listStep1 = await readListSel()
    check(
      'Multi-select list: clicking row 1 checkbox selects 1 file',
      listStep1.total === 5 &&
        JSON.stringify(listStep1.selected) === '[0]' &&
        JSON.stringify(listStep1.checked) === '[0]' &&
        listStep1.selCount === '1 selected' &&
        listStep1.previewCount === 0,
      JSON.stringify(listStep1)
    )

    await listRows.nth(3).locator('.fname-btn').click({ modifiers: ['Shift'] })
    const listStep2 = await readListSel()
    check(
      'Multi-select list: Shift+Click row 4 selects range 1..4 without opening preview or selecting text',
      JSON.stringify(listStep2.selected) === '[0,1,2,3]' &&
        JSON.stringify(listStep2.checked) === '[0,1,2,3]' &&
        listStep2.selCount === '4 selected' &&
        listStep2.previewCount === 0 &&
        listStep2.textSel === '',
      JSON.stringify(listStep2)
    )

    await listRows.nth(1).locator('td.col-size').click({ modifiers: ['Shift'] })
    const listStep3 = await readListSel()
    check(
      'Multi-select list: Shift+Click row 2 shrinks range to 1..2 keeping anchor at row 1',
      JSON.stringify(listStep3.selected) === '[0,1]' &&
        JSON.stringify(listStep3.checked) === '[0,1]' &&
        listStep3.selCount === '2 selected' &&
        listStep3.previewCount === 0 &&
        listStep3.textSel === '',
      JSON.stringify(listStep3)
    )

    await listRows.nth(4).locator('.fname-btn').click({ modifiers: ['ControlOrMeta'] })
    const listStep4 = await readListSel()
    check(
      'Multi-select list: Ctrl+Click row 5 toggles row 5 in without opening preview',
      JSON.stringify(listStep4.selected) === '[0,1,4]' &&
        JSON.stringify(listStep4.checked) === '[0,1,4]' &&
        listStep4.selCount === '3 selected' &&
        listStep4.previewCount === 0 &&
        listStep4.textSel === '',
      JSON.stringify(listStep4)
    )

    await listRows.nth(1).locator('td.col-size').click({ modifiers: ['ControlOrMeta'] })
    const listStep5 = await readListSel()
    check(
      'Multi-select list: Ctrl+Click row 2 toggles row 2 out leaving rows 1 and 5',
      JSON.stringify(listStep5.selected) === '[0,4]' &&
        JSON.stringify(listStep5.checked) === '[0,4]' &&
        listStep5.selCount === '2 selected' &&
        listStep5.previewCount === 0 &&
        listStep5.textSel === '',
      JSON.stringify(listStep5)
    )

    await listRows.nth(2).locator('.fname-btn').click({ modifiers: ['ControlOrMeta', 'Shift'] })
    const listStep6 = await readListSel()
    check(
      'Multi-select list: Ctrl+Shift+Click row 3 unions anchor (row 2) to row 3 without clearing row 5',
      JSON.stringify(listStep6.selected) === '[0,1,2,4]' &&
        JSON.stringify(listStep6.checked) === '[0,1,2,4]' &&
        listStep6.selCount === '4 selected' &&
        listStep6.previewCount === 0 &&
        listStep6.textSel === '',
      JSON.stringify(listStep6)
    )

    await multiPage.getByRole('button', { name: 'Clear selection' }).click()
    await multiPage.locator('.selection-bar').waitFor({ state: 'detached' })

    await multiPage.getByRole('button', { name: 'Grid view' }).click()
    await multiPage.locator('.tile.v1').first().waitFor()
    const readGridSel = () =>
      multiPage.evaluate(() => {
        const tiles = [...document.querySelectorAll('.tile.v1')]
        const selected = tiles.map((el, i) => (el.classList.contains('tile-selected') ? i : -1)).filter((i) => i >= 0)
        const checked = tiles
          .map((el, i) => (el.querySelector('.tile-check')?.checked ? i : -1))
          .filter((i) => i >= 0)
        return {
          total: tiles.length,
          selected,
          checked,
          selCount: document.querySelector('.selection-bar .sel-count')?.textContent?.trim() ?? null,
          previewCount: document.querySelectorAll('.preview-modal').length,
          textSel: window.getSelection()?.toString() ?? '',
        }
      })

    const gridTiles = multiPage.locator('.tile.v1')
    await gridTiles.nth(0).locator('.tile-check').click()
    await multiPage.locator('.selection-bar').waitFor()
    await gridTiles.nth(2).locator('.tile-media').click({ modifiers: ['Shift'] })
    const gridStep1 = await readGridSel()
    check(
      'Multi-select grid: tile 1 checkbox + Shift+Click tile 3 surface selects 3 without opening preview',
      gridStep1.total === 5 &&
        JSON.stringify(gridStep1.selected) === '[0,1,2]' &&
        JSON.stringify(gridStep1.checked) === '[0,1,2]' &&
        gridStep1.selCount === '3 selected' &&
        gridStep1.previewCount === 0 &&
        gridStep1.textSel === '',
      JSON.stringify(gridStep1)
    )

    await gridTiles.nth(1).locator('.tile-name').click({ modifiers: ['ControlOrMeta'] })
    const gridStep2 = await readGridSel()
    check(
      'Multi-select grid: Ctrl+Click tile 2 surface toggles tile 2 out without opening preview',
      JSON.stringify(gridStep2.selected) === '[0,2]' &&
        JSON.stringify(gridStep2.checked) === '[0,2]' &&
        gridStep2.selCount === '2 selected' &&
        gridStep2.previewCount === 0 &&
        gridStep2.textSel === '',
      JSON.stringify(gridStep2)
    )

    await multiPage.getByRole('button', { name: 'Clear selection' }).click()
    await multiPage.locator('.selection-bar').waitFor({ state: 'detached' })
    await multiPage.getByRole('button', { name: 'List view' }).click()
    await multiPage.locator('.file-table tbody tr').first().waitFor()

    const tagRowCheck = (name) =>
      multiPage.locator('.file-table tbody tr', { hasText: name }).locator('td.td-check input[type="checkbox"]')
    await tagRowCheck('alpha-spec.txt').check()
    await tagRowCheck('beta-notes.txt').check()
    await multiPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await multiPage.locator('.categorize-modal').waitFor()
    await multiPage.locator('.categorize-modal input[role="combobox"]').fill('Clients')
    await multiPage.locator('.categorize-modal .tag-opt-create').waitFor()
    await multiPage.locator('.categorize-modal input[role="combobox"]').press('Enter')
    await multiPage.locator('.categorize-modal').getByRole('button', { name: 'Apply' }).click()
    await multiPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    await dismissToasts(multiPage)

    await tagRowCheck('alpha-spec.txt').check()
    await tagRowCheck('notes.md').check()
    await multiPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await multiPage.locator('.categorize-modal').waitFor()
    await multiPage.locator('.categorize-modal input[role="combobox"]').fill('Projects')
    await multiPage.locator('.categorize-modal .tag-opt-create').waitFor()
    await multiPage.locator('.categorize-modal input[role="combobox"]').press('Enter')
    await multiPage.locator('.categorize-modal').getByRole('button', { name: 'Apply' }).click()
    await multiPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    await dismissToasts(multiPage)

    await multiPage.locator('.sidebar').getByRole('button', { name: 'Tags' }).click()
    await multiPage.locator('.categories tbody.tag-group').first().waitFor()
    const readTagsSel = () =>
      multiPage.evaluate(() => {
        const rows = [...document.querySelectorAll('.categories tbody.tag-group tr:has(td.td-check)')]
        const selected = rows.map((tr, i) => (tr.classList.contains('row-selected') ? i : -1)).filter((i) => i >= 0)
        const checked = rows
          .map((tr, i) => (tr.querySelector('td.td-check input[type="checkbox"]')?.checked ? i : -1))
          .filter((i) => i >= 0)
        return {
          total: rows.length,
          selected,
          checked,
          selCount: document.querySelector('.selection-bar .sel-count')?.textContent?.trim() ?? null,
          previewCount: document.querySelectorAll('.preview-modal').length,
          textSel: window.getSelection()?.toString() ?? '',
        }
      })

    const tagFileRows = multiPage.locator('.categories tbody.tag-group tr:has(td.td-check)')
    await tagFileRows.nth(0).locator('td.td-check input[type="checkbox"]').click()
    await multiPage.locator('.selection-bar').waitFor()
    await tagFileRows.nth(3).locator('.fname-btn').click({ modifiers: ['Shift'] })
    const tagsStep1 = await readTagsSel()
    check(
      'Multi-select grouped Tags: Shift+Click across tag groups selects exact visual range without opening preview',
      tagsStep1.total === 6 &&
        JSON.stringify(tagsStep1.selected) === '[0,1,2,3]' &&
        JSON.stringify(tagsStep1.checked) === '[0,1,2,3]' &&
        tagsStep1.selCount === '3 selected' &&
        tagsStep1.previewCount === 0 &&
        tagsStep1.textSel === '',
      JSON.stringify(tagsStep1)
    )

    await tagFileRows.nth(1).locator('.fname-btn').click({ modifiers: ['ControlOrMeta'] })
    const tagsStep2 = await readTagsSel()
    check(
      'Multi-select grouped Tags: Ctrl+Click toggles file out across groups without opening preview',
      JSON.stringify(tagsStep2.selected) === '[0,2,3]' &&
        JSON.stringify(tagsStep2.checked) === '[0,2,3]' &&
        tagsStep2.selCount === '2 selected' &&
        tagsStep2.previewCount === 0 &&
        tagsStep2.textSel === '',
      JSON.stringify(tagsStep2)
    )

    await multiPage.getByRole('button', { name: 'Clear selection' }).click()
    await multiPage.locator('.selection-bar').waitFor({ state: 'detached' })

    await multiPage.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await multiPage.waitForFunction(() => document.querySelectorAll('.file-table tbody tr').length === 2)
    const trashRows = multiPage.locator('.file-table tbody tr')
    await trashRows.nth(0).locator('td.td-check input[type="checkbox"]').click()
    await multiPage.locator('.selection-bar').waitFor()
    await trashRows.nth(1).locator('.fname-btn').click({ modifiers: ['Shift'] })
    const trashStep1 = await readListSel()
    check(
      'Multi-select Trash: Shift+Click selects trashed range without opening preview',
      trashStep1.total === 2 &&
        JSON.stringify(trashStep1.selected) === '[0,1]' &&
        JSON.stringify(trashStep1.checked) === '[0,1]' &&
        trashStep1.selCount === '2 selected' &&
        trashStep1.previewCount === 0 &&
        trashStep1.textSel === '',
      JSON.stringify(trashStep1)
    )

    await trashRows.nth(0).locator('.fname-btn').click({ modifiers: ['ControlOrMeta'] })
    const trashStep2 = await readListSel()
    check(
      'Multi-select Trash: Ctrl+Click toggles trashed file out without opening preview',
      JSON.stringify(trashStep2.selected) === '[1]' &&
        JSON.stringify(trashStep2.checked) === '[1]' &&
        trashStep2.selCount === '1 selected' &&
        trashStep2.previewCount === 0 &&
        trashStep2.textSel === '',
      JSON.stringify(trashStep2)
    )

    await multiCtx.close()
  }

  // Toolbar multi-select Type filter regression (desktop dark & light + phone 390x844)
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })

    for (const themeMode of ['dark', 'light']) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: themeMode })
      const page = await ctx.newPage()
      page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
      page.on('pageerror', (e) => pageErrors.push(e.message))
      await attachOfflineHarness(ctx, page, wallet, state)
      await page.addInitScript(
        ({ addr, key, theme }) => {
          localStorage.setItem('0gdrive:smart-search', 'off')
          localStorage.setItem('0gdrive:layout', 'list')
          localStorage.setItem('0gdrive:theme', theme)
          localStorage.setItem('0gdrive:wallet', 'injected')
          localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
        },
        { addr: wallet.address, key: seeded.masterKeyHex, theme: themeMode }
      )

      await page.goto(server.url)
      await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

      if (themeMode === 'dark') {
        await page.locator('input.file-picker').setInputFiles([
          { name: 'bundle.zip', mimeType: 'application/zip', buffer: Buffer.from('PK\x03\x04zip') },
        ])
        await page.waitForFunction(
          () => document.querySelectorAll('.upload-drawer .queue-item .q-state.s-done').length === 1,
          { timeout: 20_000 }
        )
        await page.locator('.file-table tbody tr', { hasText: 'bundle.zip' }).waitFor({ timeout: 20_000 })
        await page.getByRole('button', { name: 'Clear upload list' }).click()
        await page.locator('.upload-drawer').waitFor({ state: 'detached' })
      }

      const restInfo = await page.evaluate(() => {
        const trigger = document.querySelector('.type-filter-trigger')
        const toggle = document.querySelector('.layout-toggle')
        const toggleBtns = [...document.querySelectorAll('.layout-toggle button')]
        const stray = document.querySelectorAll('.drive-actions, .upload-target, [data-guide="new-folder"]').length
        const wrap = document.querySelector('.type-filter-wrap')
        if (!trigger || !toggle || !wrap || toggleBtns.length !== 2) return { ok: false, missing: true }
        const tr = trigger.getBoundingClientRect()
        const to = toggle.getBoundingClientRect()
        const minToggleBtnH = Math.min(...toggleBtns.map((b) => b.getBoundingClientRect().height))
        const toggleCircular = toggleBtns.every((b) => {
          const r = b.getBoundingClientRect()
          return Math.abs(r.width - r.height) <= 0.5 && Math.abs(r.height - 26) <= 0.5
        })
        const heightsAligned =
          Math.abs(tr.height - 32) <= 0.5 &&
          Math.abs(to.height - 32) <= 0.5 &&
          minToggleBtnH >= 24 &&
          toggleCircular
        return {
          ok:
            trigger.textContent?.trim() === 'Type' &&
            !wrap.classList.contains('is-active') &&
            tr.right <= to.left + 2 &&
            Boolean(trigger.querySelector('.type-filter-chevron')) &&
            stray === 0 &&
            heightsAligned,
          text: trigger.textContent?.trim(),
          active: wrap.classList.contains('is-active'),
          triggerRight: Math.round(tr.right),
          toggleLeft: Math.round(to.left),
          stray,
          triggerH: Math.round(tr.height),
          toggleH: Math.round(to.height),
          toggleBtnH: Math.round(minToggleBtnH),
        }
      })
      check(`Type filter (${themeMode}): rest button and List/Grid toggle align at 32 px with no Upload or New folder in the toolbar`, Boolean(restInfo.ok), JSON.stringify(restInfo))

      // Select 1 document + 1 image to prove pruning when narrowing to Images
      await page.locator('.file-table tbody tr', { hasText: 'quarterly-report-q3.pdf' }).locator('td.td-check input[type="checkbox"]').check()
      await page.locator('.file-table tbody tr', { hasText: 'harbour-at-dusk.png' }).locator('td.td-check input[type="checkbox"]').check()
      await page.locator('.selection-bar').waitFor()

      await page.locator('.type-filter-trigger').click()
      await page.locator('.type-filter-menu [role="listbox"]').waitFor()
      const menuMeta = await page.evaluate(() => {
        const lb = document.querySelector('.type-filter-menu [role="listbox"]')
        const counts = Object.fromEntries(
          [...document.querySelectorAll('.type-filter-menu [role="option"]')].map((el) => [
            el.getAttribute('data-type-value'),
            el.querySelector('.type-filter-count')?.textContent?.trim(),
          ])
        )
        return {
          multiselect: lb?.getAttribute('aria-multiselectable'),
          counts,
        }
      })
      check(
        `Type filter (${themeMode}): popover opens with live counts before filtering`,
        menuMeta.multiselect === 'true' &&
          menuMeta.counts.all === '4' &&
          menuMeta.counts.documents === '2' &&
          menuMeta.counts.images === '1' &&
          menuMeta.counts.archives === '1' &&
          menuMeta.counts.videos === '0',
        JSON.stringify(menuMeta)
      )

      await page.locator('.type-filter-menu button[data-type-value="images"]').click()
      await page
        .locator('.selection-bar .sel-count', { hasText: '1 selected' })
        .waitFor({ timeout: 5_000 })
        .catch(() => undefined)
      const afterImages = await page.evaluate(() => {
        const menuOpen = Boolean(document.querySelector('.type-filter-menu'))
        const label = document.querySelector('.type-filter-label')?.textContent?.trim()
        const clearBtn = Boolean(document.querySelector('.type-filter-clear'))
        const rows = [...document.querySelectorAll('.file-table tbody tr .fname-btn')].map((el) => el.textContent?.trim())
        const folders = [...document.querySelectorAll('.folder-list tbody tr .folder-name')].map((el) => el.textContent?.trim())
        const selCount = document.querySelector('.selection-bar .sel-count')?.textContent?.trim()
        return { menuOpen, label, clearBtn, rows, folders, selCount }
      })
      check(
        `Type filter (${themeMode}): picking Images keeps menu open, filters list, keeps folders, prunes selection`,
        afterImages.menuOpen &&
          afterImages.label === 'Images' &&
          afterImages.clearBtn &&
          JSON.stringify(afterImages.rows) === JSON.stringify(['harbour-at-dusk.png']) &&
          afterImages.folders.length === 2 &&
          afterImages.selCount === '1 selected',
        JSON.stringify(afterImages)
      )
      await auditPage(page, `Type filter (${themeMode}): active Images pill & open popover contrast`)

      await page.locator('.type-filter-menu button[data-type-value="documents"]').click()
      const afterTwo = await page.evaluate(() => {
        const menuOpen = Boolean(document.querySelector('.type-filter-menu'))
        const label = document.querySelector('.type-filter-label')?.textContent?.trim()
        const rows = [...document.querySelectorAll('.file-table tbody tr .fname-btn')].map((el) => el.textContent?.trim())
        return { menuOpen, label, rows }
      })
      check(
        `Type filter (${themeMode}): ticking Documents keeps menu open, pill reads "2 types", shows images + documents`,
        afterTwo.menuOpen &&
          afterTwo.label === '2 types' &&
          afterTwo.rows.length === 3 &&
          afterTwo.rows.includes('harbour-at-dusk.png') &&
          afterTwo.rows.includes('quarterly-report-q3.pdf') &&
          afterTwo.rows.includes('notes.md') &&
          !afterTwo.rows.includes('bundle.zip'),
        JSON.stringify(afterTwo)
      )

      await page.keyboard.press('Escape')
      await page.locator('.type-filter-menu').waitFor({ state: 'detached' })
      const focusAfterEsc = await page.evaluate(() => {
        const trigger = document.activeElement
        const pill = document.querySelector('.type-filter-pill')
        const clearBtn = document.querySelector('.type-filter-clear')
        if (!trigger?.classList.contains('type-filter-trigger') || !pill || !clearBtn) return { ok: false }
        const tcs = getComputedStyle(trigger)
        const pcs = getComputedStyle(pill)
        return {
          ok:
            trigger.matches(':focus-visible') &&
            tcs.outlineStyle === 'none' &&
            tcs.boxShadow === 'none' &&
            pcs.outlineStyle === 'none' &&
            pcs.boxShadow.includes('inset') &&
            pcs.boxShadow.includes(pcs.borderTopColor),
          triggerOutline: tcs.outlineStyle,
          triggerShadow: tcs.boxShadow,
          pillOutline: pcs.outlineStyle,
          pillBorder: pcs.borderTopColor,
          pillShadow: pcs.boxShadow,
        }
      })
      check(
        `Type filter (${themeMode}): Escape closes menu and active pill uses single-border focus without trigger outline`,
        Boolean(focusAfterEsc.ok),
        JSON.stringify(focusAfterEsc)
      )
      await page.keyboard.press('Tab')
      const clearFocus = await page.evaluate(() => {
        const clearBtn = document.activeElement
        if (!clearBtn?.classList.contains('type-filter-clear')) return { ok: false }
        const cs = getComputedStyle(clearBtn)
        return {
          ok: clearBtn.matches(':focus-visible') && cs.outlineStyle === 'none' && cs.boxShadow.includes('inset'),
          outline: cs.outlineStyle,
          shadow: cs.boxShadow,
        }
      })
      check(
        `Type filter (${themeMode}): clear button uses inset circular focus ring`,
        Boolean(clearFocus.ok),
        JSON.stringify(clearFocus)
      )
      await auditPage(page, `Type filter (${themeMode}): active "2 types" pill contrast`)

      await page.getByRole('button', { name: 'Clear selection' }).click()
      await page.locator('.selection-bar').waitFor({ state: 'detached' })

      await page.getByRole('button', { name: 'Grid view' }).click()
      await page.locator('.tile.v1').first().waitFor()
      const gridPersisted = await page.evaluate(() => ({
        label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        tiles: [...document.querySelectorAll('.tile.v1 .tile-name')].map((el) => el.textContent?.trim()),
      }))
      check(
        `Type filter (${themeMode}): persists across List -> Grid`,
        gridPersisted.label === '2 types' && gridPersisted.tiles.length === 3 && !gridPersisted.tiles.includes('bundle.zip'),
        JSON.stringify(gridPersisted)
      )

      // Pick Videos alone via keyboard (All types clears & closes, reopen with ArrowDown, navigate to Videos, Space)
      await page.locator('.type-filter-trigger').click()
      await page.locator('.type-filter-menu button[data-type-value="all"]').click()
      await page.locator('.type-filter-menu').waitFor({ state: 'detached' })
      await page.keyboard.press('ArrowDown')
      await page.locator('.type-filter-menu').waitFor()
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Space')
      await page.keyboard.press('Escape')
      await page.locator('.type-filter-menu').waitFor({ state: 'detached' })

      const emptyVideos = await page.evaluate(() => ({
        label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        emptyText: document.querySelector('.empty-state p')?.textContent?.trim(),
        clearBtn: document.querySelector('.empty-state button')?.textContent?.trim(),
        folderTiles: document.querySelectorAll('.folder-tile').length,
        fileTiles: document.querySelectorAll('.tile.v1').length,
      }))
      check(
        `Type filter (${themeMode}): Videos alone shows empty-filter state + Clear filter while keeping folders`,
        emptyVideos.label === 'Videos' &&
          emptyVideos.emptyText === 'No videos in this folder.' &&
          emptyVideos.clearBtn === 'Clear filter' &&
          emptyVideos.folderTiles === 2 &&
          emptyVideos.fileTiles === 0,
        JSON.stringify(emptyVideos)
      )

      await page.locator('.empty-state').getByRole('button', { name: 'Clear filter' }).click()
      await page.locator('.tile.v1').first().waitFor()
      const afterClearBtn = await page.evaluate(() => ({
        label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        active: document.querySelector('.type-filter-wrap')?.classList.contains('is-active') ?? false,
        tiles: document.querySelectorAll('.tile.v1').length,
      }))
      check(
        `Type filter (${themeMode}): Clear filter restores all files and quiet Type button`,
        afterClearBtn.label === 'Type' && !afterClearBtn.active && afterClearBtn.tiles === 4,
        JSON.stringify(afterClearBtn)
      )

      // Inline × clear button on active pill
      await page.getByRole('button', { name: 'List view' }).click()
      await page.locator('.file-table tbody tr').first().waitFor()
      await page.locator('.type-filter-trigger').click()
      await page.locator('.type-filter-menu button[data-type-value="images"]').click()
      await page.keyboard.press('Escape')
      await page.locator('.type-filter-clear').click()
      const afterInlineClear = await page.evaluate(() => ({
        label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        active: document.querySelector('.type-filter-wrap')?.classList.contains('is-active') ?? false,
        rows: document.querySelectorAll('.file-table tbody tr').length,
        focused: document.activeElement?.classList.contains('type-filter-trigger') ?? false,
      }))
      check(
        `Type filter (${themeMode}): inline × restores all files, quiet Type button, and trigger focus`,
        afterInlineClear.label === 'Type' && !afterInlineClear.active && afterInlineClear.rows === 4 && afterInlineClear.focused,
        JSON.stringify(afterInlineClear)
      )
      await page.keyboard.press('Tab')
      await page.keyboard.press('Shift+Tab')
      const restFocus = await page.evaluate(() => {
        const trigger = document.activeElement
        if (!trigger?.classList.contains('type-filter-trigger')) return { ok: false }
        const cs = getComputedStyle(trigger)
        return {
          ok:
            trigger.matches(':focus-visible') &&
            cs.outlineStyle === 'none' &&
            cs.boxShadow.includes('inset') &&
            cs.boxShadow.includes(cs.borderTopColor),
          outline: cs.outlineStyle,
          border: cs.borderTopColor,
          shadow: cs.boxShadow,
        }
      })
      check(
        `Type filter (${themeMode}): resting trigger uses single-border focus`,
        Boolean(restFocus.ok),
        JSON.stringify(restFocus)
      )

      if (themeMode === 'dark') {
        // Folder change resets active filter
        await page.locator('.type-filter-trigger').click()
        await page.locator('.type-filter-menu button[data-type-value="images"]').click()
        await page.keyboard.press('Escape')
        await page.locator('.folder-list .folder-open', { hasText: 'Contracts' }).dblclick()
        await page
          .waitForFunction(() => !document.querySelector('.type-filter-wrap')?.classList.contains('is-active'), null, { timeout: 5_000 })
          .catch(() => undefined)
        const afterFolderChange = await page.evaluate(() => ({
          active: document.querySelector('.type-filter-wrap')?.classList.contains('is-active') ?? false,
          label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        }))
        check(
          'Type filter (dark): resets when changing folder',
          !afterFolderChange.active && afterFolderChange.label === 'Type',
          JSON.stringify(afterFolderChange)
        )

        // Trash view Type filter
        await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
        await page.locator('.file-table tbody tr').first().waitFor()
        await page.locator('.type-filter-trigger').click()
        await page.locator('.type-filter-menu button[data-type-value="images"]').click()
        await page.keyboard.press('Escape')
        const trashFiltered = await page.evaluate(() => ({
          emptyText: document.querySelector('.empty-state p')?.textContent?.trim(),
          clearBtn: document.querySelector('.empty-state button')?.textContent?.trim(),
        }))
        check(
          'Type filter (dark): Trash empty-filter state + Clear filter',
          trashFiltered.emptyText === 'No images in Trash.' && trashFiltered.clearBtn === 'Clear filter',
          JSON.stringify(trashFiltered)
        )
        await page.locator('.empty-state').getByRole('button', { name: 'Clear filter' }).click()
        await page.locator('.file-table tbody tr').first().waitFor()

        // Search results Type filter
        await page.locator('.header .searchbox input').fill('harbour')
        await page.locator('.file-table tbody tr', { hasText: 'harbour-at-dusk.png' }).waitFor()
        await page.locator('.type-filter-trigger').click()
        await page.locator('.type-filter-menu button[data-type-value="documents"]').click()
        await page.keyboard.press('Escape')
        const searchFiltered = await page.evaluate(() => ({
          emptyText: document.querySelector('.empty-state p')?.textContent?.trim(),
          clearBtn: document.querySelector('.empty-state button')?.textContent?.trim(),
        }))
        check(
          'Type filter (dark): Search empty-filter state + Clear filter',
          searchFiltered.emptyText === 'No documents match “harbour”.' && searchFiltered.clearBtn === 'Clear filter',
          JSON.stringify(searchFiltered)
        )
        await page.locator('.empty-state').getByRole('button', { name: 'Clear filter' }).click()
        await page.locator('.file-table tbody tr', { hasText: 'harbour-at-dusk.png' }).waitFor()
      }

      await ctx.close()
    }

    // Phone 390x844 bottom sheet check
    const phoneCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'dark' })
    const phonePage = await phoneCtx.newPage()
    phonePage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    phonePage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(phoneCtx, phonePage, wallet, state)
    await phonePage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await phonePage.goto(server.url)
    await phonePage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    const phoneRestAlign = await phonePage.evaluate(() => {
      const trigger = document.querySelector('.type-filter-trigger')
      const toggle = document.querySelector('.layout-toggle')
      const toggleBtns = [...document.querySelectorAll('.layout-toggle button')]
      const upload = document.querySelector('.drive-actions .upload-target')
      if (!trigger || !toggle || !upload || toggleBtns.length !== 2) return { ok: false, missing: true }
      const tr = trigger.getBoundingClientRect()
      const to = toggle.getBoundingClientRect()
      const up = upload.getBoundingClientRect()
      const minToggleBtnH = Math.min(...toggleBtns.map((b) => b.getBoundingClientRect().height))
      const minToggleBtnW = Math.min(...toggleBtns.map((b) => b.getBoundingClientRect().width))
      const paintedCircles = toggleBtns.map((b) => {
        const r = b.getBoundingClientRect()
        const cs = getComputedStyle(b)
        const pw = r.width - Number.parseFloat(cs.borderLeftWidth) - Number.parseFloat(cs.borderRightWidth)
        const ph = r.height - Number.parseFloat(cs.borderTopWidth) - Number.parseFloat(cs.borderBottomWidth)
        return { pw: Math.round(pw), ph: Math.round(ph), round: Math.abs(pw - ph) <= 0.5 }
      })
      return {
        ok:
          Math.abs(to.height - 44) <= 0.5 &&
          Math.abs(tr.height - 44) <= 0.5 &&
          tr.height >= 43.5 &&
          tr.width >= 43.5 &&
          minToggleBtnH >= 43.5 &&
          minToggleBtnW >= 43.5 &&
          paintedCircles.every((c) => c.round && Math.abs(c.pw - 38) <= 0.5) &&
          up.height >= 43.5,
        triggerHitH: Math.round(tr.height),
        toggleVisualH: Math.round(to.height),
        toggleBtnHitH: Math.round(minToggleBtnH),
        paintedCircles,
        uploadH: Math.round(up.height),
      }
    })
    check(
      'Phone 390 toolbar: Type and List/Grid align at 44 px with 38x38 circular toggle buttons',
      Boolean(phoneRestAlign.ok),
      JSON.stringify(phoneRestAlign)
    )
    await auditPage(phonePage, 'Phone 390 Type filter rest state', { phone: true })

    await phonePage.locator('.type-filter-trigger').click()
    await phonePage.locator('.type-filter-sheet').waitFor()

    const sheetCheck = await phonePage.evaluate(() => {
      const sheet = document.querySelector('.type-filter-sheet')
      const opts = [...document.querySelectorAll('.type-filter-sheet [role="option"]')]
      const doneBtn = document.querySelector('.type-filter-sheet .type-filter-done')
      const minOptH = Math.min(...opts.map((el) => el.getBoundingClientRect().height))
      return {
        isDialog: sheet?.getAttribute('role') === 'dialog' && sheet?.getAttribute('aria-modal') === 'true',
        optCount: opts.length,
        minOptH: Math.round(minOptH),
        headButtons: document.querySelectorAll('.type-filter-sheet .sheet-head button').length,
        doneH: doneBtn ? Math.round(doneBtn.getBoundingClientRect().height) : 0,
        scroll: document.documentElement.scrollWidth - window.innerWidth,
        focusInside: Boolean(sheet && sheet.contains(document.activeElement)),
      }
    })
    check(
      'Phone 390 Type filter: bottom sheet opens with 44 px targets and 0 horizontal overflow',
      sheetCheck.isDialog &&
        sheetCheck.optCount === 7 &&
        sheetCheck.minOptH >= 44 &&
        sheetCheck.headButtons === 0 &&
        sheetCheck.doneH >= 44 &&
        sheetCheck.scroll <= 0 &&
        sheetCheck.focusInside,
      JSON.stringify(sheetCheck)
    )

    // Tab focus trap inside phone bottom sheet
    let trapped = true
    for (let i = 0; i < 12; i++) {
      await phonePage.keyboard.press('Tab')
      const inside = await phonePage.evaluate(() => {
        const sheet = document.querySelector('.type-filter-sheet')
        return Boolean(sheet && sheet.contains(document.activeElement))
      })
      if (!inside) {
        trapped = false
        break
      }
    }
    check('Phone 390 Type filter: Tab focus trap stays inside bottom sheet', trapped)

    // Pick Images inside sheet -> Clear button appears beside Done
    await phonePage.locator('.type-filter-sheet button[data-type-value="images"]').click()
    const sheetActive = await phonePage.evaluate(() => {
      const clearBtn = document.querySelector('.type-filter-sheet .type-filter-foot button:not(.type-filter-done)')
      const doneBtn = document.querySelector('.type-filter-sheet .type-filter-done')
      return {
        clearText: clearBtn?.textContent?.trim(),
        clearH: clearBtn ? Math.round(clearBtn.getBoundingClientRect().height) : 0,
        doneText: doneBtn?.textContent?.trim(),
        doneH: doneBtn ? Math.round(doneBtn.getBoundingClientRect().height) : 0,
      }
    })
    check(
      'Phone 390 Type filter: Clear and Done buttons appear in sheet footer at 44 px height',
      sheetActive.clearText === 'Clear' &&
        sheetActive.clearH >= 44 &&
        sheetActive.doneText === 'Done' &&
        sheetActive.doneH >= 44,
      JSON.stringify(sheetActive)
    )

    // Divider lines of the sheet are inset on both sides, never edge to edge
    const sheetRules = await phonePage.evaluate(() => {
      const sheet = document.querySelector('.type-filter-sheet')
      const head = sheet?.querySelector('.sheet-head')
      const foot = sheet?.querySelector('.type-filter-foot')
      const sep = sheet?.querySelector('.type-filter-sep')
      if (!sheet || !head || !foot || !sep) return { ok: false, missing: true }
      const sheetRect = sheet.getBoundingClientRect()
      const pseudoInset = (el, pseudo) => {
        const cs = getComputedStyle(el, pseudo)
        return {
          left: Number.parseFloat(cs.left),
          right: Number.parseFloat(cs.right),
          line: Number.parseFloat(pseudo === '::after' ? cs.borderBottomWidth : cs.borderTopWidth),
          ownBorder: Number.parseFloat(pseudo === '::after' ? getComputedStyle(el).borderBottomWidth : getComputedStyle(el).borderTopWidth),
        }
      }
      const sepRect = sep.getBoundingClientRect()
      const headRule = pseudoInset(head, '::after')
      const footRule = pseudoInset(foot, '::before')
      const sepInset = { left: Math.round(sepRect.left - sheetRect.left), right: Math.round(sheetRect.right - sepRect.right) }
      const inset = (r) => Math.abs(r.left - 16) <= 0.5 && Math.abs(r.right - 16) <= 0.5
      return {
        ok:
          inset(headRule) &&
          inset(footRule) &&
          inset(sepInset) &&
          headRule.line > 0 &&
          footRule.line > 0 &&
          headRule.ownBorder === 0 &&
          footRule.ownBorder === 0,
        headRule,
        footRule,
        sepInset,
      }
    })
    check('Phone 390 Type filter: sheet divider lines are inset 16 px on both sides', Boolean(sheetRules.ok), JSON.stringify(sheetRules))
    await auditPage(phonePage, 'Phone 390 Type filter bottom sheet open', { phone: true })

    await phonePage.locator('.type-filter-sheet .type-filter-done').click()
    await phonePage.locator('.type-filter-sheet').waitFor({ state: 'detached' })
    const afterDone = await phonePage.evaluate(() => {
      const pill = document.querySelector('.type-filter-pill')
      const trigger = document.querySelector('.type-filter-trigger')
      const clearBtn = document.querySelector('.type-filter-clear')
      const toggle = document.querySelector('.layout-toggle')
      const pr = pill?.getBoundingClientRect()
      const tr = trigger?.getBoundingClientRect()
      const cr = clearBtn?.getBoundingClientRect()
      const to = toggle?.getBoundingClientRect()
      return {
        label: document.querySelector('.type-filter-label')?.textContent?.trim(),
        rows: document.querySelectorAll('.file-table tbody tr').length,
        focusedTrigger: document.activeElement?.classList.contains('type-filter-trigger') ?? false,
        scroll: document.documentElement.scrollWidth - window.innerWidth,
        pillVisualH: pr ? Math.round(pr.height) : 0,
        toggleVisualH: to ? Math.round(to.height) : 0,
        triggerHitH: tr ? Math.round(tr.height) : 0,
        clearHitH: cr ? Math.round(cr.height) : 0,
        clearHitW: cr ? Math.round(cr.width) : 0,
        aligned: Boolean(
          pr &&
            tr &&
            cr &&
            to &&
            Math.abs(pr.height - to.height) <= 0.5 &&
            Math.abs(pr.height - 44) <= 0.5 &&
            tr.height >= 43.5 &&
            cr.height >= 43.5 &&
            cr.width >= 43.5
        ),
      }
    })
    check(
      'Phone 390 Type filter: Done closes sheet, active pill aligns at 44 px with 44 px targets, 0 overflow',
      afterDone.label === 'Images' && afterDone.rows === 1 && afterDone.focusedTrigger && afterDone.scroll <= 0 && afterDone.aligned,
      JSON.stringify(afterDone)
    )
    await auditPage(phonePage, 'Phone 390 Type filter active Images pill', { phone: true })

    // Reopen and tap Clear
    await phonePage.locator('.type-filter-trigger').click()
    await phonePage.locator('.type-filter-sheet').waitFor()
    await phonePage.locator('.type-filter-sheet .type-filter-foot').getByRole('button', { name: 'Clear' }).click()
    await phonePage.locator('.type-filter-sheet').waitFor({ state: 'detached' })
    const afterPhoneClear = await phonePage.evaluate(() => ({
      label: document.querySelector('.type-filter-label')?.textContent?.trim(),
      rows: document.querySelectorAll('.file-table tbody tr').length,
    }))
    check(
      'Phone 390 Type filter: Clear in sheet restores all files and quiet Type button',
      afterPhoneClear.label === 'Type' && afterPhoneClear.rows === 4,
      JSON.stringify(afterPhoneClear)
    )

    await phoneCtx.close()
  }
}
