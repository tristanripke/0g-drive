// Core Drive workspace layout checks: top-bar parity, list/grid views, upload drawer,
// New menu, preview/share dialogs, Trash, Activity, Settings (desktop/phone, dark/light),
// Places drawer, shared visitor, read-only drive, and empty-folder touch copy.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { dismissToasts, measureTopBar } from './layout-audit-helpers.mjs'

export async function runWorkspaceLayoutChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
  checkFundsAmountPill,
  checkMenuKeys,
  shot,
  setupTopBar,
}) {
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true, password: 'correct horse battery staple' })

    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await context.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(context, page, wallet, state)
    await page.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await page.goto(server.url)
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    {
      const deltaMax = (a, b) =>
        Math.max(
          Math.abs(a.headerTop - b.headerTop),
          Math.abs(a.headerBottom - b.headerBottom),
          Math.abs(a.headerLeft - b.headerLeft),
          Math.abs(a.headerRightGap - b.headerRightGap),
          Math.abs(a.logoLeft - b.logoLeft),
          Math.abs(a.logoTop - b.logoTop),
          Math.abs(a.brandLeft - b.brandLeft),
          Math.abs(a.pillsRightGap - b.pillsRightGap)
        )
      await page.setViewportSize({ width: 1280, height: 800 })
      const drive1280 = await measureTopBar(page)
      const d1280 = setupTopBar['1280x800'] && drive1280 ? deltaMax(setupTopBar['1280x800'], drive1280) : 999
      check(
        'Top-bar 0.0 px delta between .standalone-view and .workspace-panes at 1280x800',
        d1280 <= 0.1,
        JSON.stringify({ delta: Number(d1280.toFixed(2)), setup: setupTopBar['1280x800'], drive: drive1280 })
      )
      await page.setViewportSize({ width: 1024, height: 768 })
      const drive1024 = await measureTopBar(page)
      const d1024 = setupTopBar['1024x768'] && drive1024 ? deltaMax(setupTopBar['1024x768'], drive1024) : 999
      check(
        'Top-bar 0.0 px delta between .standalone-view and .workspace-panes at 1024x768',
        d1024 <= 0.1,
        JSON.stringify({ delta: Number(d1024.toFixed(2)), setup: setupTopBar['1024x768'], drive: drive1024 })
      )
      check(
        'Drive .workspace-panes 1024px keeps 24 px side margins',
        Boolean(drive1024 && Math.abs(drive1024.headerLeft - 24) <= 0.5 && Math.abs(drive1024.headerRightGap - 24) <= 0.5),
        JSON.stringify(drive1024)
      )
      await page.setViewportSize({ width: 800, height: 800 })
      const drive800 = await measureTopBar(page)
      check(
        'Drive .workspace-panes 800px keeps 24 px side margins',
        Boolean(drive800 && Math.abs(drive800.headerLeft - 24) <= 0.5 && Math.abs(drive800.headerRightGap - 24) <= 0.5),
        JSON.stringify(drive800)
      )
      await page.setViewportSize({ width: 1280, height: 900 })
    }

    const foldersAndGroupCheck = await page.evaluate(() => {
      const heading = document.querySelector('.folders-section .list-section-label')
      const list = document.querySelector('.folders-section .folder-list')
      const table = document.querySelector('.file-table')
      const groupToggle = document.querySelector('.group-toggle')
      if (!heading || !list || !table) return { ok: false, missing: true }
      const hr = heading.getBoundingClientRect()
      const lr = list.getBoundingClientRect()
      const tr = table.getBoundingClientRect()
      const fCols = ['th-check', 'col-name', 'col-size', 'col-date', 'col-acts'].map((c) =>
        list.querySelector(`th.${c}`)?.getBoundingClientRect()
      )
      const tCols = ['th-check', 'col-name', 'col-size', 'col-date', 'col-acts'].map((c) =>
        table.querySelector(`th.${c}`)?.getBoundingClientRect()
      )
      const aligned =
        fCols.every(Boolean) &&
        tCols.every(Boolean) &&
        fCols.every((fr, idx) => Math.abs(fr.left - tCols[idx].left) <= 1 && Math.abs(fr.width - tCols[idx].width) <= 1)
      return {
        ok:
          list.tagName === 'TABLE' &&
          list.getAttribute('aria-label') === 'Folders' &&
          heading.textContent?.trim() === 'Folders' &&
          hr.bottom <= lr.top + 1 &&
          lr.bottom <= tr.top + 1 &&
          aligned &&
          groupToggle === null &&
          !document.body.textContent.includes('Group by tag'),
        headingText: heading.textContent?.trim(),
        aligned,
      }
    })
    check('Workspace shows Folders table aligned with Files table and removes Group by tag', Boolean(foldersAndGroupCheck.ok), JSON.stringify(foldersAndGroupCheck))

    const railAndGutterCheck = await page.evaluate(() => {
      const sb = document.querySelector('.sidebar')?.getBoundingClientRect()
      const content = document.querySelector('.content')?.getBoundingClientRect()
      const crumb = document.querySelector('.action-bar .crumb')
      const foldersLabel = document.querySelector('.folders-section .list-section-label')
      const filesLabel = document.querySelector('.file-list-head .list-section-label')
      if (!sb || !content || !crumb || !foldersLabel || !filesLabel) return { ok: false, missing: true }
      const gutter = Math.round(content.left - sb.right)
      const crumbTextLeft = crumb.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(crumb).paddingLeft)
      const foldersTextLeft = foldersLabel.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(foldersLabel).paddingLeft)
      const filesTextLeft = filesLabel.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(filesLabel).paddingLeft)
      return {
        ok:
          gutter === 24 &&
          Math.abs(crumbTextLeft - foldersTextLeft) <= 1 &&
          Math.abs(crumbTextLeft - filesTextLeft) <= 1 &&
          filesLabel.textContent?.trim() === 'Files',
        gutter,
        crumbTextLeft: Math.round(crumbTextLeft),
        foldersTextLeft: Math.round(foldersTextLeft),
        filesTextLeft: Math.round(filesTextLeft),
      }
    })
    check('Desktop 1280 sidebar gutter is 24 px and My drive, Folders, Files align on 8 px left rail', Boolean(railAndGutterCheck.ok), JSON.stringify(railAndGutterCheck))

    const getOrder = () =>
      page.evaluate(() => ({
        folders: [...document.querySelectorAll('.folder-list .folder-name')].map((el) => el.textContent?.trim()),
        folderNameSort: document.querySelector('.folder-list th.col-name')?.getAttribute('aria-sort'),
        folderDateSort: document.querySelector('.folder-list th.col-date')?.getAttribute('aria-sort'),
        files: [...document.querySelectorAll('.file-table tbody tr .fname-btn')].map((el) => el.textContent?.trim()),
        nameSort: document.querySelector('.file-table th.col-name')?.getAttribute('aria-sort'),
        sizeSort: document.querySelector('.file-table th.col-size')?.getAttribute('aria-sort'),
        dateSort: document.querySelector('.file-table th.col-date')?.getAttribute('aria-sort'),
      }))

    const initialFolderOrder = await getOrder()
    await page.locator('.folder-list th.col-name .sort-btn').click()
    const folderDesc = await getOrder()
    await page.locator('.folder-list th.col-name .sort-btn').click()
    const folderAscAgain = await getOrder()
    await page.locator('.folder-list th.col-date .sort-btn').click()
    const folderModDesc = await getOrder()
    await page.locator('.folder-list th.col-date .sort-btn').click()
    const folderModAsc = await getOrder()
    await page.locator('.folder-list th.col-name .sort-btn').click()
    check(
      'Folders table defaults to Name ascending and sorts Name and Modified independently',
      initialFolderOrder.folderNameSort === 'ascending' &&
        JSON.stringify(initialFolderOrder.folders) === JSON.stringify(['Contracts', 'Photos']) &&
        folderDesc.folderNameSort === 'descending' &&
        JSON.stringify(folderDesc.folders) === JSON.stringify(['Photos', 'Contracts']) &&
        folderAscAgain.folderNameSort === 'ascending' &&
        JSON.stringify(folderAscAgain.folders) === JSON.stringify(['Contracts', 'Photos']) &&
        folderModDesc.folderDateSort === 'descending' &&
        folderModAsc.folderDateSort === 'ascending',
      JSON.stringify({ initialFolderOrder, folderDesc, folderAscAgain, folderModDesc, folderModAsc })
    )

    await page.locator('.file-table th.col-name .sort-btn').click()
    const sortNameAsc = await getOrder()
    await page.locator('.file-table th.col-name .sort-btn').click()
    const sortNameDesc = await getOrder()
    await page.locator('.file-table th.col-size .sort-btn').click()
    const sortSizeDesc = await getOrder()
    await page.locator('.file-table th.col-size .sort-btn').click()
    const sortSizeAsc = await getOrder()
    await page.locator('.file-table th.col-date .sort-btn').click()
    const sortDateDesc = await getOrder()
    await page.locator('.file-table th.col-date .sort-btn').click()
    const sortDateAsc = await getOrder()
    const foldersStayAbove = await page.evaluate(() => {
      const f = document.querySelector('.folder-list')?.getBoundingClientRect()
      const t = document.querySelector('.file-table')?.getBoundingClientRect()
      return Boolean(f && t && f.bottom <= t.top + 1)
    })
    check(
      'Column headers sort Files NAME, SIZE, and UPLOADED with aria-sort and keep folders above files',
      sortNameAsc.nameSort === 'ascending' &&
        JSON.stringify(sortNameAsc.folders) === JSON.stringify(['Contracts', 'Photos']) &&
        JSON.stringify(sortNameAsc.files) === JSON.stringify(['harbour-at-dusk.png', 'notes.md', 'quarterly-report-q3.pdf']) &&
        sortNameDesc.nameSort === 'descending' &&
        JSON.stringify(sortNameDesc.folders) === JSON.stringify(['Contracts', 'Photos']) &&
        JSON.stringify(sortNameDesc.files) === JSON.stringify(['quarterly-report-q3.pdf', 'notes.md', 'harbour-at-dusk.png']) &&
        sortSizeDesc.sizeSort === 'descending' &&
        sortSizeDesc.files[0] === 'harbour-at-dusk.png' &&
        sortSizeAsc.sizeSort === 'ascending' &&
        sortSizeAsc.files[0] === 'quarterly-report-q3.pdf' &&
        sortDateDesc.dateSort === 'descending' &&
        sortDateDesc.files[0] === 'quarterly-report-q3.pdf' &&
        sortDateAsc.dateSort === 'ascending' &&
        sortDateAsc.files[0] === 'notes.md' &&
        foldersStayAbove,
      JSON.stringify({ sortNameAsc, sortNameDesc, sortSizeDesc, sortSizeAsc, sortDateDesc, sortDateAsc, foldersStayAbove })
    )
    check('No Root column in list table', (await page.locator('.file-table thead th', { hasText: 'Root' }).count()) === 0)
    check(
      'Sidebar drops Security summary block (Security lives in Settings)',
      (await page.locator('.sidebar .sidebar-sec, .sidebar [data-guide="security"]').count()) === 0
    )
    check(
      'Search input placeholder is exactly "Search your drive"',
      (await page.locator('.searchbox input').getAttribute('placeholder')) === 'Search your drive'
    )
    await page.locator('.searchbox input').focus()
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const searchFocus = await page.evaluate(() => {
      const box = document.querySelector('.searchbox')
      const input = box?.querySelector('input')
      if (!box || !input) return { ok: false, missing: true }
      const bcs = getComputedStyle(box)
      const ics = getComputedStyle(input)
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      return {
        ok:
          bcs.outlineStyle === 'none' &&
          bcs.borderTopColor === accent &&
          bcs.boxShadow !== 'none' &&
          ics.outlineStyle === 'none' &&
          ics.boxShadow === 'none',
        outlineStyle: bcs.outlineStyle,
        borderTopColor: bcs.borderTopColor,
        accent,
        boxShadow: bcs.boxShadow,
      }
    })
    check('Single-border focus on header search box', Boolean(searchFocus.ok), JSON.stringify(searchFocus))
    await page.locator('.searchbox input').blur()
    await auditPage(page, 'Files list 1280 dark')
    const listToggleDark = await page.evaluate(() => {
      const btn = document.querySelector('.layout-toggle button.active')
      if (!btn) return { ok: false, missing: true }
      const cs = getComputedStyle(btn)
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--accent-soft)'
      probe.style.color = 'var(--accent)'
      probe.style.boxShadow = 'inset 0 0 0 var(--hairline) var(--seg-line-on)'
      document.body.append(probe)
      const accentSoft = getComputedStyle(probe).backgroundColor
      const accent = getComputedStyle(probe).color
      const expectedShadow = getComputedStyle(probe).boxShadow
      probe.remove()
      return {
        ok:
          cs.boxShadow === expectedShadow &&
          !cs.boxShadow.includes(accent) &&
          cs.backgroundColor === accentSoft &&
          cs.color === accent,
        boxShadow: cs.boxShadow,
        expectedShadow,
        bg: cs.backgroundColor,
        accentSoft,
        color: cs.color,
        accent,
      }
    })
    check('View switch active button has no selection ring (dark)', Boolean(listToggleDark.ok), JSON.stringify(listToggleDark))
    await shot(page, '06-list-1280-dark')

    await page.locator('.file-table tbody tr').first().locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').waitFor()
    await auditPage(page, 'Selection bar 1280 dark')
    await shot(page, '07-selection-1280-dark')
    await page.getByRole('button', { name: 'Clear selection' }).click()

    check('Removed hidden .dropzone shim', (await page.locator('.dropzone').count()) === 0)
    await page.locator('input.file-picker').setInputFiles([
      { name: 'nightly-compat.txt', mimeType: 'text/plain', buffer: Buffer.from('Direct file picker upload\n') },
    ])
    await page.locator('.upload-drawer .queue-item .q-state.s-done').waitFor({ timeout: 20_000 })
    await page.locator('table tbody tr', { hasText: 'nightly-compat.txt' }).waitFor({ timeout: 20_000 })
    check(
      'input.file-picker uploads immediately with .queue-item state',
      (await page.locator('table tbody tr', { hasText: 'nightly-compat.txt' }).count()) === 1 &&
        (await page.locator('.upload-drawer .queue-item .q-state.s-done').textContent())?.trim() === 'Uploaded'
    )
    await page.getByRole('button', { name: 'Clear upload list' }).click()
    await page.locator('.upload-drawer').waitFor({ state: 'detached' })

    await page.locator('.file-picker').setInputFiles([
      { name: 'design-notes.txt', mimeType: 'text/plain', buffer: Buffer.from('Hello 0G Drive!\n') },
    ])
    check(
      'Picking files from Upload starts immediately without a ready-to-upload confirmation step',
      (await page.locator('.upload-drawer-reviewing').count()) === 0
    )
    await page.locator('.upload-drawer .q-state.s-done').waitFor({ timeout: 20_000 })
    check(
      'Upload drawer completed row says Uploaded',
      (await page.locator('.upload-drawer .q-state.s-done').first().textContent())?.trim() === 'Uploaded'
    )
    const drawerToggleBtn = page.locator('.upload-drawer-toggle')
    if ((await drawerToggleBtn.getAttribute('aria-expanded')) !== 'true') {
      await drawerToggleBtn.click()
    }
    const drawerInsetCheck = await page.evaluate(() => {
      const dr = document.querySelector('.upload-drawer.open')
      const head = dr?.querySelector('.upload-drawer-head')
      const row = dr?.querySelector('.upload-drawer-row')
      if (!dr || !head || !row) return { ok: false, missing: true }
      const dR = dr.getBoundingClientRect()
      const hR = head.getBoundingClientRect()
      const rR = row.getBoundingClientRect()
      return {
        ok:
          hR.left - dR.left >= 15 &&
          dR.right - hR.right >= 15 &&
          rR.left - dR.left >= 15 &&
          dR.right - rR.right >= 15,
        headInset: [Math.round(hR.left - dR.left), Math.round(dR.right - hR.right)],
        rowInset: [Math.round(rR.left - dR.left), Math.round(dR.right - rR.right)],
      }
    })
    check('Upload drawer dividers inset cleanly from outer card borders', Boolean(drawerInsetCheck.ok), JSON.stringify(drawerInsetCheck))
    const drawerRowBorderCheck = await page.evaluate(() => {
      const row = document.querySelector('.upload-drawer.open .upload-drawer-row')
      if (!row) return { ok: false, missing: true }
      const cs = getComputedStyle(row)
      const radii = [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomRightRadius,
        cs.borderBottomLeftRadius,
      ]
      const noOuterBox =
        cs.borderTopWidth === '0px' &&
        cs.borderLeftWidth === '0px' &&
        cs.borderRightWidth === '0px' &&
        cs.boxShadow === 'none' &&
        cs.backgroundColor === 'rgba(0, 0, 0, 0)'
      return {
        ok: radii.every((r) => r === '0px') && noOuterBox,
        radii,
        borders: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth],
        boxShadow: cs.boxShadow,
        bg: cs.backgroundColor,
      }
    })
    check('Upload drawer .upload-drawer-row has 0px borderRadius and no outer border box', Boolean(drawerRowBorderCheck.ok), JSON.stringify(drawerRowBorderCheck))
    await auditPage(page, 'Upload drawer done 1280 dark')
    await shot(page, '08-upload-done-1280-dark')
    await page.getByRole('button', { name: 'Clear upload list' }).click()

    {
      const waitTransitions = () =>
        page.evaluate(() =>
          Promise.all(
            document
              .getAnimations({ subtree: true })
              .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
              .map((a) => a.finished.catch(() => undefined))
          )
        )
      const readRows = (sel = '.file-table') =>
        page.evaluate((tableSel) => {
          const table = document.querySelector(tableSel)
          if (!table) return { missing: true }
          const probe = document.createElement('span')
          probe.style.borderTopColor = 'var(--row-head-line)'
          probe.style.borderBottomColor = 'var(--row-line)'
          probe.style.color = 'var(--check-line)'
          probe.style.backgroundColor = 'var(--accent)'
          document.body.append(probe)
          const pcs = getComputedStyle(probe)
          const rowHeadLine = pcs.borderTopColor
          const rowLine = pcs.borderBottomColor
          const checkLine = pcs.color
          const accent = pcs.backgroundColor
          probe.remove()
          const thBorderWidths = [...table.querySelectorAll('thead th')].map((th) => getComputedStyle(th).borderBottomWidth)
          const rows = [...table.querySelectorAll('tbody tr')].map((tr) => {
            const first = tr.querySelector('td:first-child')
            const mid = tr.querySelector('td.fname')
            const last = tr.querySelector('td:last-child')
            const fcs = getComputedStyle(first)
            const mcs = getComputedStyle(mid)
            const lcs = getComputedStyle(last)
            const cb = tr.querySelector('input[type="checkbox"]')
            const cbCs = cb ? getComputedStyle(cb) : null
            return {
              selected: tr.classList.contains('row-selected'),
              firstDisplay: fcs.display,
              lastDisplay: lcs.display,
              tl: fcs.borderTopLeftRadius,
              bl: fcs.borderBottomLeftRadius,
              tr: lcs.borderTopRightRadius,
              br: lcs.borderBottomRightRadius,
              firstBg: fcs.backgroundColor,
              trBg: getComputedStyle(tr).backgroundColor,
              topBorder: mcs.borderTopColor,
              bottomBorder: mcs.borderBottomColor,
              cbRadius: cbCs?.borderTopLeftRadius ?? null,
              cbBorderColor: cbCs?.borderTopColor ?? null,
              cbBg: cbCs?.backgroundColor ?? null,
              cbAppearance: cbCs?.appearance ?? null,
            }
          })
          return { rowHeadLine, rowLine, checkLine, accent, thBorderWidths, rows }
        }, sel)

      const rowBoxes = page.locator('.file-table tbody tr input[type="checkbox"]')
      const baseSnap = await readRows()
      check(
        'Custom checkboxes use rounded 5px hollow border in --check-line when unchecked',
        Boolean(
          baseSnap.rows?.length >= 4 &&
            baseSnap.thBorderWidths.every((w) => w === '0px') &&
            baseSnap.rows[0].topBorder === baseSnap.rowHeadLine &&
            baseSnap.rows[1].topBorder === baseSnap.rowLine &&
            baseSnap.rows.at(-1).bottomBorder === baseSnap.rowLine &&
            baseSnap.rows.every(
              (r) =>
                r.cbAppearance === 'none' &&
                r.cbRadius === '5px' &&
                r.cbBorderColor === baseSnap.checkLine &&
                r.cbBg === 'rgba(0, 0, 0, 0)'
            )
        ),
        JSON.stringify(baseSnap.rows?.[0])
      )

      await page.locator('.file-table tbody tr').nth(1).locator('td.fname').hover()
      await waitTransitions()
      const hoverRow2 = await readRows()
      const r1 = hoverRow2.rows[1]
      const r2 = hoverRow2.rows[2]
      check(
        'Single hovered row rounds all 4 outer corners (16px) and hides border above and below',
        r1.tl === '16px' &&
          r1.bl === '16px' &&
          r1.tr === '16px' &&
          r1.br === '16px' &&
          r1.trBg === 'rgba(0, 0, 0, 0)' &&
          r1.topBorder === 'rgba(0, 0, 0, 0)' &&
          r2.topBorder === 'rgba(0, 0, 0, 0)',
        JSON.stringify({ r1, r2 })
      )

      await page.locator('.folder-list tbody tr').first().locator('td.fname').hover()
      await waitTransitions()
      const hoverFolder = await readRows('.folder-list')
      const fr0 = hoverFolder.rows[0]
      const frNext = hoverFolder.rows[1]
      check(
        'Folder table row hover rounds all 4 outer corners (16px) and hides thead divider',
        fr0.tl === '16px' &&
          fr0.bl === '16px' &&
          fr0.tr === '16px' &&
          fr0.br === '16px' &&
          fr0.trBg === 'rgba(0, 0, 0, 0)' &&
          fr0.topBorder === 'rgba(0, 0, 0, 0)' &&
          (frNext ? frNext.topBorder : fr0.bottomBorder) === 'rgba(0, 0, 0, 0)' &&
          hoverFolder.thBorderWidths.every((w) => w === '0px'),
        JSON.stringify({ fr0, frNext, thBorderWidths: hoverFolder.thBorderWidths })
      )

      await page.mouse.move(0, 0)
      await rowBoxes.nth(0).check()
      await waitTransitions()
      const selFirst = await readRows()
      const sFirst0 = selFirst.rows[0]
      const sFirst1 = selFirst.rows[1]
      check(
        'Selecting row 1 rounds all 4 corners (16px), hides thead divider, and fills checkbox with --accent',
        sFirst0.tl === '16px' &&
          sFirst0.bl === '16px' &&
          sFirst0.tr === '16px' &&
          sFirst0.br === '16px' &&
          sFirst0.topBorder === 'rgba(0, 0, 0, 0)' &&
          sFirst1.topBorder === 'rgba(0, 0, 0, 0)' &&
          sFirst0.cbBg === selFirst.accent &&
          sFirst0.cbBorderColor === selFirst.accent &&
          selFirst.thBorderWidths.every((w) => w === '0px'),
        JSON.stringify({ sFirst0, sFirst1, thBorderWidths: selFirst.thBorderWidths })
      )
      await rowBoxes.nth(0).uncheck()

      await rowBoxes.nth(1).check()
      await waitTransitions()
      const selSingle = await readRows()
      check(
        'Single selected row 2 has 16px on all 4 outer corners and hides borders above and below',
        selSingle.rows[1].tl === '16px' &&
          selSingle.rows[1].bl === '16px' &&
          selSingle.rows[1].tr === '16px' &&
          selSingle.rows[1].br === '16px' &&
          selSingle.rows[1].topBorder === 'rgba(0, 0, 0, 0)' &&
          selSingle.rows[2].topBorder === 'rgba(0, 0, 0, 0)',
        JSON.stringify({ r1: selSingle.rows[1], r2: selSingle.rows[2] })
      )

      await rowBoxes.nth(2).check()
      await waitTransitions()
      const selPair = await readRows()
      check(
        'Two adjacent selected rows merge into one outer-rounded block with inner divider and transparent borders above/below',
        selPair.rows[1].topBorder === 'rgba(0, 0, 0, 0)' &&
          selPair.rows[1].tl === '16px' &&
          selPair.rows[1].tr === '16px' &&
          selPair.rows[1].bl === '0px' &&
          selPair.rows[1].br === '0px' &&
          selPair.rows[2].topBorder === selPair.rowLine &&
          selPair.rows[2].tl === '0px' &&
          selPair.rows[2].tr === '0px' &&
          selPair.rows[2].bl === '16px' &&
          selPair.rows[2].br === '16px' &&
          (selPair.rows[3] ? selPair.rows[3].topBorder : selPair.rows[2].bottomBorder) === 'rgba(0, 0, 0, 0)',
        JSON.stringify({ r1: selPair.rows[1], r2: selPair.rows[2], r3: selPair.rows[3], rowLine: selPair.rowLine })
      )

      await page.locator('.file-table tbody tr').nth(1).locator('td.fname').hover()
      await waitTransitions()
      const hoverInsidePair = await readRows()
      check(
        'Hovering inside adjacent selected block keeps inner corners 0px and preserves inner divider',
        hoverInsidePair.rows[1].tl === '16px' &&
          hoverInsidePair.rows[1].tr === '16px' &&
          hoverInsidePair.rows[1].bl === '0px' &&
          hoverInsidePair.rows[1].br === '0px' &&
          hoverInsidePair.rows[2].topBorder === hoverInsidePair.rowLine,
        JSON.stringify({ r1: hoverInsidePair.rows[1], r2: hoverInsidePair.rows[2], rowLine: hoverInsidePair.rowLine })
      )

      await rowBoxes.nth(3).check()
      await waitTransitions()
      const selTriple = await readRows()
      check(
        'Three adjacent selected rows keep middle row at 0px on all 4 corners with inner divider',
        selTriple.rows[1].tl === '16px' &&
          selTriple.rows[1].bl === '0px' &&
          selTriple.rows[1].topBorder === 'rgba(0, 0, 0, 0)' &&
          selTriple.rows[2].tl === '0px' &&
          selTriple.rows[2].tr === '0px' &&
          selTriple.rows[2].bl === '0px' &&
          selTriple.rows[2].br === '0px' &&
          selTriple.rows[2].topBorder === selTriple.rowLine &&
          selTriple.rows[3].tl === '0px' &&
          selTriple.rows[3].bl === '16px' &&
          selTriple.rows[3].topBorder === selTriple.rowLine &&
          (selTriple.rows[4] ? selTriple.rows[4].topBorder : selTriple.rows[3].bottomBorder) === 'rgba(0, 0, 0, 0)',
        JSON.stringify({ r1: selTriple.rows[1], r2: selTriple.rows[2], r3: selTriple.rows[3] })
      )

      await page.getByRole('button', { name: 'Clear selection' }).click()
      await rowBoxes.nth(0).check()
      await rowBoxes.nth(2).check()
      await waitTransitions()
      const selNonAdj = await readRows()
      check(
        'Non-adjacent selected rows round all 4 corners independently and hide borders around both',
        selNonAdj.rows[0].tl === '16px' &&
          selNonAdj.rows[0].bl === '16px' &&
          selNonAdj.rows[0].tr === '16px' &&
          selNonAdj.rows[0].br === '16px' &&
          selNonAdj.rows[0].topBorder === 'rgba(0, 0, 0, 0)' &&
          selNonAdj.rows[1].topBorder === 'rgba(0, 0, 0, 0)' &&
          selNonAdj.rows[2].tl === '16px' &&
          selNonAdj.rows[2].bl === '16px' &&
          selNonAdj.rows[2].tr === '16px' &&
          selNonAdj.rows[2].br === '16px' &&
          selNonAdj.rows[2].topBorder === 'rgba(0, 0, 0, 0)' &&
          (selNonAdj.rows[3] ? selNonAdj.rows[3].topBorder : selNonAdj.rows[2].bottomBorder) === 'rgba(0, 0, 0, 0)',
        JSON.stringify({ r0: selNonAdj.rows[0], r1: selNonAdj.rows[1], r2: selNonAdj.rows[2], r3: selNonAdj.rows[3] })
      )
      await page.mouse.move(0, 0)
      await page.getByRole('button', { name: 'Clear selection' }).click()
    }

    const testnetInfo = await page.evaluate(() => {
      const badge = [...document.querySelectorAll('.status-pills > *')].find((el) => el.textContent?.trim() === 'Testnet')
      if (!badge) return { ok: false, missing: true }
      const cs = getComputedStyle(badge)
      return {
        ok: badge.tagName === 'SPAN' && !badge.closest('button') && badge.getAttribute('role') !== 'button' && cs.cursor !== 'pointer',
        tagName: badge.tagName,
        role: badge.getAttribute('role'),
        cursor: cs.cursor,
      }
    })
    check('Top-bar Testnet badge is non-interactive span', Boolean(testnetInfo.ok), JSON.stringify(testnetInfo))
    await page.locator('.status-pills', { hasText: 'Testnet' }).getByText('Testnet').click()
    check('Clicking Testnet badge stays on drive list', (await page.locator('#account').count()) === 0)
    const driveHeaderThemeOrder = await page.evaluate(() => {
      const pills = document.querySelector('.header .status-pills')
      const testnet = [...(pills?.children ?? [])].find((el) => el.textContent?.trim() === 'Testnet')
      const themeBtn = pills?.querySelector('.theme-switch')
      const askBtn = pills?.querySelector('.ask-btn')
      if (!testnet || !themeBtn || !askBtn) return { ok: false, missing: true }
      const tr = testnet.getBoundingClientRect()
      const br = themeBtn.getBoundingClientRect()
      const ar = askBtn.getBoundingClientRect()
      return {
        ok: getComputedStyle(themeBtn).display !== 'none' && tr.right < br.left && br.right < ar.left,
        testnetRight: Math.round(tr.right),
        themeLeft: Math.round(br.left),
        themeRight: Math.round(br.right),
        askLeft: Math.round(ar.left),
      }
    })
    check('Desktop 1280 drive header places theme toggle between Testnet and Ask', Boolean(driveHeaderThemeOrder.ok), JSON.stringify(driveHeaderThemeOrder))
    await page.locator('.header .theme-switch').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await page.locator('.header .theme-switch').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    check('Desktop 1280 drive header theme toggle switches dark/light theme', true)

    const readNewLook = async () => {
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations({ subtree: true })
            .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined))
        )
      )
      return page.evaluate(() => {
        const side = document.querySelector('.sidebar')
        const btn = side?.querySelector('.new-btn')
        const rule = side?.querySelector('.nav-rule')
        const myDrive = side?.querySelector('.drive-nav-row')
        if (!side || !btn || !rule || !myDrive) return { ok: false, missing: true }
        const scs = getComputedStyle(side)
        const inner = side.clientWidth - Number.parseFloat(scs.paddingLeft) - Number.parseFloat(scs.paddingRight)
        const b = btn.getBoundingClientRect()
        const r = rule.getBoundingClientRect()
        const d = myDrive.getBoundingClientRect()
        const cs = getComputedStyle(btn)
        const glyph = btn.querySelector('svg')?.getBoundingClientRect()
        const label = btn.querySelector('span')
        const lr = label?.getBoundingClientRect()
        const centered = Boolean(glyph && lr) && Math.abs(glyph.left - b.left - (b.right - lr.right)) <= 2
        return {
          ok: true,
          first: side.querySelector('.nav-new') === [...side.children].find((el) => getComputedStyle(el).display !== 'none'),
          text: btn.textContent?.trim(),
          haspopup: btn.getAttribute('aria-haspopup'),
          expanded: btn.getAttribute('aria-expanded'),
          h: Math.round(b.height),
          fullWidth: Math.abs(b.width - inner) <= 1,
          centered,
          chevron: btn.querySelectorAll('svg').length,
          above: Math.round(r.top - b.bottom),
          below: Math.round(d.top - r.bottom),
          inset: Math.round(r.left - b.left),
          bg: cs.backgroundColor,
          color: cs.color,
        }
      })
    }
    const newDark = await readNewLook()
    await page.locator('.header .theme-switch').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    const newLight = await readNewLook()
    await page.locator('.header .theme-switch').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    check(
      'Desktop 1280 sidebar starts with a full-width 40 px New pill (white on dark, black on light), then an inset rule 16 px above and below',
      newDark.ok &&
        newDark.first &&
        newDark.text === 'New' &&
        newDark.haspopup === 'menu' &&
        newDark.expanded === 'false' &&
        newDark.h === 40 &&
        newDark.fullWidth &&
        newDark.centered &&
        newDark.chevron === 1 &&
        newDark.above === 16 &&
        newDark.below === 16 &&
        newDark.inset === 8 &&
        newDark.bg === 'rgb(255, 255, 255)' &&
        newDark.color === 'rgb(10, 10, 12)' &&
        newLight.bg === 'rgb(0, 0, 0)' &&
        newLight.color === 'rgb(255, 255, 255)',
      JSON.stringify({ newDark, newLight: { bg: newLight.bg, color: newLight.color } })
    )

    const desktopToolbar = await page.evaluate(() => {
      const bar = document.querySelector('.action-bar')
      const type = bar?.querySelector('.type-filter-trigger')?.getBoundingClientRect()
      const toggle = bar?.querySelector('.layout-toggle')?.getBoundingClientRect()
      const br = bar?.getBoundingClientRect()
      return {
        stray: document.querySelectorAll('.drive-actions, .upload-target, [data-guide="new-folder"]').length,
        buttons: [...(bar?.querySelectorAll('button') ?? [])].map((b) => b.textContent?.trim()).filter((s) => /upload|new folder/i.test(s ?? '')),
        right: Boolean(type && toggle && br) && type.right <= toggle.left + 2 && Math.abs(br.right - toggle.right) <= 2,
      }
    })
    const newRuleA11y = await page.evaluate(() => ({
      ariaHidden: document.querySelector('.sidebar .nav-rule')?.getAttribute('aria-hidden') ?? null,
      separators: document.querySelectorAll('.sidebar hr:not([aria-hidden="true"]), .sidebar [role="separator"]').length,
    }))
    check(
      'Desktop 1280 the rule under New is decorative: hidden from screen readers, no separator in the sidebar',
      newRuleA11y.ariaHidden === 'true' && newRuleA11y.separators === 0,
      JSON.stringify(newRuleA11y)
    )

    check(
      'Desktop 1280 toolbar has no Upload or New folder, Type and List/Grid stay on the right',
      desktopToolbar.stray === 0 && desktopToolbar.buttons.length === 0 && desktopToolbar.right,
      JSON.stringify(desktopToolbar)
    )

    const newBtn = page.locator('.sidebar .new-btn')
    const newMenu = page.locator('.new-menu')
    const focusedText = () => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
    await newBtn.click()
    await newMenu.waitFor()
    const menuOpen = await page.evaluate(() => {
      const btn = document.querySelector('.sidebar .new-btn')
      const menu = document.querySelector('.new-menu')
      const b = btn.getBoundingClientRect()
      const m = menu.getBoundingClientRect()
      const cs = getComputedStyle(menu)
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--menu-bg)'
      document.body.append(probe)
      const menuBg = getComputedStyle(probe).backgroundColor
      probe.remove()
      return {
        role: menu.getAttribute('role'),
        label: menu.getAttribute('aria-label'),
        items: [...menu.querySelectorAll('[role="menuitem"]')].map((i) => i.textContent?.trim()),
        expanded: btn.getAttribute('aria-expanded'),
        controls: btn.getAttribute('aria-controls') === menu.id,
        gap: Math.round(m.top - b.bottom),
        sameWidth: Math.abs(m.width - b.width) <= 1 && Math.abs(m.left - b.left) <= 1,
        menuBg: cs.backgroundColor === menuBg,
        radius: cs.borderTopLeftRadius,
        hairline: cs.borderTopWidth,
        shadow: cs.boxShadow !== 'none',
        firstFocused: document.activeElement === menu.querySelector('[role="menuitem"]'),
      }
    })
    check(
      'Desktop 1280 New opens a menu 6 px below it, as wide as the sidebar, with New folder and Upload files only',
      menuOpen.role === 'menu' &&
        menuOpen.label === 'New' &&
        menuOpen.items.join('|') === 'New folder|Upload files' &&
        menuOpen.expanded === 'true' &&
        menuOpen.controls &&
        menuOpen.gap === 6 &&
        menuOpen.sameWidth &&
        menuOpen.menuBg &&
        menuOpen.radius === '16px' &&
        menuOpen.hairline === '1px' &&
        menuOpen.shadow &&
        menuOpen.firstFocused,
      JSON.stringify(menuOpen)
    )
    await page.locator('.action-bar .breadcrumb').click({ position: { x: 2, y: 2 } })
    await newMenu.waitFor({ state: 'detached' })
    check('Desktop 1280 New menu closes on an outside click', (await newBtn.getAttribute('aria-expanded')) === 'false')

    await newBtn.focus()
    await page.keyboard.press('Enter')
    await newMenu.waitFor()
    const kbOrder = [await focusedText()]
    for (const key of ['ArrowDown', 'ArrowDown', 'End', 'Home', 'ArrowUp']) {
      await page.keyboard.press(key)
      kbOrder.push(await focusedText())
    }
    await page.keyboard.press('Escape')
    await newMenu.waitFor({ state: 'detached' })
    const escBack = await page.evaluate(() => document.activeElement?.classList.contains('new-btn') ?? false)
    await page.keyboard.press('ArrowDown')
    await newMenu.waitFor()
    const arrowOpens = await focusedText()
    await page.keyboard.press('Escape')
    await newMenu.waitFor({ state: 'detached' })
    await page.keyboard.press('Space')
    await newMenu.waitFor()
    const spaceOpens = await focusedText()
    await page.keyboard.press('Tab')
    await newMenu.waitFor({ state: 'detached' })
    const tabTarget = await page.evaluate(() => Boolean(document.activeElement?.closest('.drive-nav-row')))
    check(
      'Desktop 1280 New menu keyboard: Enter, Space and ArrowDown open on New folder, arrows, Home and End move, Escape returns to New, Tab closes',
      kbOrder.join('|') === 'New folder|Upload files|New folder|Upload files|New folder|Upload files' &&
        escBack &&
        arrowOpens === 'New folder' &&
        spaceOpens === 'New folder' &&
        tabTarget,
      JSON.stringify({ kbOrder, escBack, arrowOpens, spaceOpens, tabTarget })
    )

    await newBtn.click()
    await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
    await page.locator('.new-folder-modal').waitFor()
    const menuGoneForModal = (await newMenu.count()) === 0
    await page.keyboard.press('Escape')
    await page.locator('.new-folder-modal').waitFor({ state: 'detached' })
    const modalBack = await page.evaluate(() => document.activeElement?.classList.contains('new-btn') ?? false)
    check('Desktop 1280 New > New folder opens the New folder dialog, and closing it returns focus to New', menuGoneForModal && modalBack)

    await newBtn.click()
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('menuitem', { name: 'Upload files', exact: true }).click(),
    ])
    check(
      'Desktop 1280 New > Upload files opens the file chooser for several files and closes the menu',
      chooser.isMultiple() && (await newMenu.count()) === 0
    )

    // hold every request to another origin, so Check now keeps the drive busy while the menu is read
    let releaseHeld
    const heldGate = new Promise((r) => (releaseHeld = r))
    const notLocal = (url) => !url.href.startsWith(server.url)
    const holdRequest = async (route) => {
      await heldGate
      await route.fallback()
    }
    await page.locator('.sidebar').getByRole('button', { name: /Activity/ }).click()
    const checkNow = page.locator('[data-guide="sync"]')
    await checkNow.waitFor()
    await page.route(notLocal, holdRequest)
    await checkNow.click()
    await page.waitForFunction(() => document.querySelector('[data-guide="sync"]')?.getAttribute('aria-disabled') === 'true')
    await newBtn.focus()
    await page.keyboard.press('Enter')
    await newMenu.waitFor()
    const busyNewFolder = await page.getByRole('menuitem', { name: 'New folder', exact: true }).evaluate((el) => ({
      ariaDisabled: el.getAttribute('aria-disabled'),
      disabled: el.disabled,
      focused: document.activeElement === el,
    }))
    const busyOrder = [await focusedText()]
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'n']) {
      await page.keyboard.press(key)
      busyOrder.push(await focusedText())
    }
    // Playwright treats an aria-disabled item as not clickable, so the click is forced as a user's would be
    await page.getByRole('menuitem', { name: 'New folder', exact: true }).click({ force: true })
    const busyPress = {
      menuOpen: (await newMenu.count()) === 1,
      dialog: await page.locator('.new-folder-modal').count(),
      stillActivity: (await checkNow.count()) === 1,
    }
    await page.getByRole('menuitem', { name: 'Upload files', exact: true }).focus()
    await page.keyboard.press('Escape')
    await newMenu.waitFor({ state: 'detached' })
    // released, the handler passes every request straight on; removing it now would race the held ones
    releaseHeld()
    await page.waitForFunction(() => !document.querySelector('[data-guide="sync"]')?.hasAttribute('aria-disabled'), null, { timeout: 20_000 })
    await page.locator('.toast-stack .toast').first().waitFor()
    await dismissToasts(page)
    check(
      'Desktop 1280 a disabled New folder (while the drive is busy) is skipped by the menu keys and a click does nothing',
      busyNewFolder.ariaDisabled === 'true' &&
        !busyNewFolder.disabled &&
        !busyNewFolder.focused &&
        busyOrder.every((name) => name === 'Upload files') &&
        busyOrder.length === 7 &&
        busyPress.menuOpen &&
        busyPress.dialog === 0 &&
        busyPress.stillActivity,
      JSON.stringify({ busyNewFolder, busyOrder, busyPress })
    )
    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('table tbody tr').first().waitFor()

    const caret = page.locator('.sidebar .drive-caret')
    const readCaret = () =>
      page.evaluate(() => {
        const c = document.querySelector('.sidebar .drive-caret')
        const item = document.querySelector('.sidebar .drive-nav-row .nav-item')
        const tree = document.getElementById(c?.getAttribute('aria-controls') ?? '')
        if (!c || !item || !tree) return { ok: false, missing: true }
        const cr = c.getBoundingClientRect()
        const ir = item.getBoundingClientRect()
        return {
          ok: true,
          expanded: c.getAttribute('aria-expanded'),
          label: c.getAttribute('aria-label'),
          treeShown: getComputedStyle(tree).display !== 'none' && tree.getBoundingClientRect().height > 0,
          turned: c.querySelector('.tree-chevron')?.classList.contains('open') ?? false,
          onRow: cr.left >= ir.left && cr.right <= ir.right && cr.top >= ir.top && cr.bottom <= ir.bottom,
          size: Math.round(cr.width),
        }
      })
    const caretOpen = await readCaret()
    await caret.click()
    const caretClosed = await readCaret()
    await caret.click()
    const caretReopened = await readCaret()
    check(
      'Desktop 1280 My drive chevron collapses and expands the folder tree with aria-expanded, aria-controls and labels',
      caretOpen.ok &&
        caretOpen.expanded === 'true' &&
        caretOpen.label === 'Collapse My drive folders' &&
        caretOpen.treeShown &&
        caretOpen.turned &&
        caretOpen.onRow &&
        caretOpen.size >= 24 &&
        caretClosed.expanded === 'false' &&
        caretClosed.label === 'Expand My drive folders' &&
        !caretClosed.treeShown &&
        !caretClosed.turned &&
        caretReopened.expanded === 'true' &&
        caretReopened.treeShown,
      JSON.stringify({ caretOpen, caretClosed, caretReopened })
    )

    await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).locator('.fname-btn').dblclick()
    await page.locator('.preview-modal').waitFor()
    const previewMeta = await page.locator('.preview-meta').textContent()
    check('Preview header shows root hash', Boolean(previewMeta && previewMeta.includes('root 0x')), String(previewMeta))
    check('Preview header has Share button', (await page.locator('.preview-modal').getByRole('button', { name: 'Share' }).count()) === 1)
    const desktopPreviewIcons = await page.evaluate(() => {
      const acts = document.querySelector('.preview-modal .preview-actions')
      const dl = acts?.querySelector('button[aria-label="Download"]')
      const sh = acts?.querySelector('button[aria-label="Share"]')
      if (!dl || !sh) return { ok: false, missing: true }
      const dlLabel = dl.querySelector('.label')
      const shLabel = sh.querySelector('.label')
      const dlIco = dl.querySelector('svg')
      const shIco = sh.querySelector('svg')
      return {
        ok:
          Boolean(dlIco && shIco && dlLabel && shLabel) &&
          getComputedStyle(dlLabel).display !== 'none' &&
          getComputedStyle(shLabel).display !== 'none',
      }
    })
    check('Preview header shows Download & Share icons + labels on Desktop 1280', Boolean(desktopPreviewIcons.ok))
    await auditPage(page, 'Preview 1280 dark')
    await shot(page, '09-preview-1280-dark')
    await page.setViewportSize({ width: 390, height: 844 })
    const phonePreviewIcons = await page.evaluate(() => {
      const head = document.querySelector('.preview-modal .preview-head')
      const title = head?.querySelector('.preview-title')
      const acts = head?.querySelector('.preview-actions')
      const dl = acts?.querySelector('button[aria-label="Download"]')
      const sh = acts?.querySelector('button[aria-label="Share"]')
      if (!head || !title || !acts || !dl || !sh) return { ok: false, missing: true }
      const dlLabel = dl.querySelector('.label')
      const shLabel = sh.querySelector('.label')
      const dlIco = dl.querySelector('svg')
      const shIco = sh.querySelector('svg')
      const titleR = title.getBoundingClientRect()
      const actsR = acts.getBoundingClientRect()
      const dlR = dl.getBoundingClientRect()
      const shR = sh.getBoundingClientRect()
      const iconsAboveTitle = actsR.bottom <= titleR.top + 1
      return {
        ok:
          Boolean(dlIco && shIco && dlLabel && shLabel) &&
          getComputedStyle(dlLabel).display === 'none' &&
          getComputedStyle(shLabel).display === 'none' &&
          iconsAboveTitle &&
          dlR.width >= 43.5 &&
          dlR.height >= 43.5 &&
          Math.abs(dlR.width - dlR.height) <= 2 &&
          shR.width >= 43.5 &&
          shR.height >= 43.5 &&
          Math.abs(shR.width - shR.height) <= 2,
        iconsAboveTitle,
        actsBottom: Math.round(actsR.bottom),
        titleTop: Math.round(titleR.top),
      }
    })
    check('Preview header puts circular icon-only actions above title on Phone 390', Boolean(phonePreviewIcons.ok), JSON.stringify(phonePreviewIcons))
    await auditPage(page, 'Preview 390 dark', { phone: true })
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.getByRole('button', { name: 'Close preview' }).click()

    const q3Row = page.locator('table tbody tr', { hasText: 'quarterly-report-q3.pdf' })
    await q3Row.hover()
    await q3Row.getByRole('button', { name: 'Share' }).click()
    await page.locator('.share-view').waitFor()
    check(
      'Share Step 1 has approved warning text',
      (await page.locator('.share-view').getByText('Anyone with this link can download the file.').count()) === 1
    )
    await auditPage(page, 'Share dialog Step 1 1280 dark')
    await shot(page, '10-share-step1-1280-dark')
    await page.locator('.share-view').getByRole('button', { name: 'Create link' }).click()
    await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).waitFor()
    await auditPage(page, 'Share dialog Step 2 1280 dark')
    await shot(page, '11-share-step2-1280-dark')
    await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).click()
    await page.locator('.toast-stack').getByText('Link copied').waitFor()
    const toastBorder = await page.evaluate(() => {
      const toast = document.querySelector('.toast-stack .toast')
      if (!toast) return { ok: false, missing: true }
      const cs = getComputedStyle(toast)
      const probe = document.createElement('span')
      probe.style.color = 'var(--toast-line-accent)'
      document.body.append(probe)
      const want = getComputedStyle(probe).color
      probe.remove()
      return { ok: cs.borderTopColor === want, borderTopColor: cs.borderTopColor, want }
    })
    check('Toast uses --toast-line-accent border (dark)', Boolean(toastBorder.ok), JSON.stringify(toastBorder))
    await dismissToasts(page)

    await page.getByRole('button', { name: 'Grid view' }).click()
    await page.locator('.tile.v1').first().waitFor()
    const gridRailCheck = await page.evaluate(() => {
      const crumb = document.querySelector('.action-bar .crumb')
      const foldersLabel = document.querySelector('.folders-section .list-section-label')
      const gridHead = document.querySelector('.file-grid-head')
      if (!crumb || !foldersLabel || !gridHead) return { ok: false, missing: true }
      const crumbTextLeft = crumb.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(crumb).paddingLeft)
      const foldersTextLeft = foldersLabel.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(foldersLabel).paddingLeft)
      const gridHeadContentLeft = gridHead.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(gridHead).paddingLeft)
      return {
        ok: Math.abs(crumbTextLeft - foldersTextLeft) <= 1 && Math.abs(crumbTextLeft - gridHeadContentLeft) <= 1,
        crumbTextLeft: Math.round(crumbTextLeft),
        foldersTextLeft: Math.round(foldersTextLeft),
        gridHeadContentLeft: Math.round(gridHeadContentLeft),
      }
    })
    check('Grid view aligns My drive, Folders, and Select all on 8 px left rail', Boolean(gridRailCheck.ok), JSON.stringify(gridRailCheck))
    await checkMenuKeys(page, page, 'Grid tile ⋯', '.tile.v1 .more-btn', '.tile.v1 .action-menu')
    await page.locator('.tile.v1').first().locator('.more-btn').click()
    await page.locator('.tile.v1 .action-menu').waitFor()
    const gridMenuGeom = await page.evaluate(() => {
      const tile = document.querySelector('.tile.v1:has(.action-menu)')
      const btn = tile?.querySelector('.more-btn')
      const menu = tile?.querySelector('.action-menu')
      if (!tile || !btn || !menu) return { ok: false, missing: true }
      const br = btn.getBoundingClientRect()
      const mr = menu.getBoundingClientRect()
      const gapY = mr.top - br.bottom
      const rightDiff = Math.abs(mr.right - br.right)
      const inViewport = mr.left >= 0 && mr.right <= window.innerWidth && mr.top >= 0 && mr.bottom <= window.innerHeight
      return {
        ok: gapY >= 2 && gapY <= 12 && rightDiff <= 2 && inViewport,
        gapY: Math.round(gapY),
        rightDiff: Math.round(rightDiff),
        btnRight: Math.round(br.right),
        menuRight: Math.round(mr.right),
        inViewport,
      }
    })
    check('Desktop 1280 grid card ... menu opens directly below and right-aligned to trigger', Boolean(gridMenuGeom.ok), JSON.stringify(gridMenuGeom))
    await page.keyboard.press('Escape')
    await page.locator('.tile.v1 .action-menu').waitFor({ state: 'detached' })
    await auditPage(page, 'Files grid 1280 dark')
    await shot(page, '12-grid-1280-dark')
    await page.getByRole('button', { name: 'List view' }).click()

    await page.getByPlaceholder('Search your drive', { exact: true }).fill('harbour')
    await page.getByText('1 file matches').waitFor({ timeout: 10_000 })
    check('Search results row carries upstream .result class', (await page.locator('table tbody tr.result').count()) === 1)
    const searchSorts = await page.locator('table:has(tr.result) th[aria-sort]').evaluateAll((ths) => ths.map((th) => th.getAttribute('aria-sort')))
    check('Search results keep their ranked order: no column is sorted until the user picks one', searchSorts.length > 0 && searchSorts.every((s) => s === 'none'), JSON.stringify(searchSorts))
    await page.locator('table:has(tr.result) th.col-name .sort-btn').click()
    const pickedSort = await page.locator('table:has(tr.result) th.col-name').getAttribute('aria-sort')
    await page.getByPlaceholder('Search your drive', { exact: true }).fill('quarterly')
    await page.locator('table tbody tr.result', { hasText: 'quarterly-report-q3.pdf' }).waitFor({ timeout: 10_000 })
    const nextQuerySorts = await page.locator('table:has(tr.result) th[aria-sort]').evaluateAll((ths) => ths.map((th) => th.getAttribute('aria-sort')))
    check(
      'Search: a column sort chosen for one query does not carry over to the next query',
      pickedSort === 'ascending' && nextQuerySorts.length > 0 && nextQuerySorts.every((s) => s === 'none'),
      JSON.stringify({ pickedSort, nextQuerySorts })
    )
    await page.getByPlaceholder('Search your drive', { exact: true }).fill('harbour')
    await page.getByText('1 file matches').waitFor({ timeout: 10_000 })
    const resultFolderGeom = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('table tbody tr.result .result-folder')]
      if (btns.length === 0) return { ok: false, missing: true }
      const heights = btns.map((b) => Math.round(b.getBoundingClientRect().height))
      return { ok: heights.every((h) => h >= 24), heights }
    })
    check('Search .result-folder button has height >= 24 px', Boolean(resultFolderGeom.ok), JSON.stringify(resultFolderGeom))
    await auditPage(page, 'Search results 1280 dark')
    await page.getByPlaceholder('Search your drive', { exact: true }).fill('')

    await page.locator('.sidebar').getByRole('button', { name: 'Tags' }).click()
    await page.locator('.categories').waitFor()
    const tagsGroupedCheck = await page.evaluate(() => {
      const groups = [...document.querySelectorAll('.categories tbody.tag-group')]
      const headings = groups.map((g) => g.querySelector('h2')?.textContent?.trim() ?? '')
      const newTagBtn = [...document.querySelectorAll('.action-bar .view-actions button')].find((b) =>
        b.textContent?.includes('New tag')
      )
      return {
        ok:
          groups.length >= 1 &&
          headings.includes('No tag') &&
          Boolean(newTagBtn) &&
          document.querySelectorAll('.group-toggle').length === 0 &&
          !document.body.textContent.includes('Group by tag'),
        headings,
        hasNewTag: Boolean(newTagBtn),
      }
    })
    check('Tags view renders grouped .tag-group table with No tag, toolbar New tag, and no Group by tag', Boolean(tagsGroupedCheck.ok), JSON.stringify(tagsGroupedCheck))
    await auditPage(page, 'Tags 1280 dark')

    await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await page.locator('table tbody tr', { hasText: 'budget-2027.txt' }).waitFor()
    check('Trash shows .trash-note and a single Empty trash button', (await page.locator('.trash-note').count()) === 1 && (await page.getByRole('button', { name: 'Empty trash' }).count()) === 1)
    await auditPage(page, 'Trash 1280 dark')
    await shot(page, '13-trash-1280-dark')
    await page.setViewportSize({ width: 390, height: 844 })
    const phoneEmptyTrash = await page.evaluate(() => {
      const wrap = document.querySelector('.trash-actions')
      const btn = wrap?.querySelector('button')
      if (!wrap || !btn) return { ok: false, missing: true }
      const wcs = getComputedStyle(wrap)
      const bcs = getComputedStyle(btn)
      const br = btn.getBoundingClientRect()
      return {
        ok:
          wrap.children.length === 1 &&
          Number.parseFloat(wcs.borderTopWidth) === 0 &&
          wcs.backgroundColor === 'rgba(0, 0, 0, 0)' &&
          wcs.boxShadow === 'none' &&
          Number.parseFloat(bcs.borderTopWidth) >= 1 &&
          br.height >= 43.5 &&
          btn.textContent?.trim() === 'Empty trash',
        wrapBorder: wcs.borderTopWidth,
        wrapBg: wcs.backgroundColor,
        wrapShadow: wcs.boxShadow,
        btnBorder: bcs.borderTopWidth,
        btnH: Math.round(br.height),
      }
    })
    check('Mobile 390 Trash renders single Empty trash button without double border', Boolean(phoneEmptyTrash.ok), JSON.stringify(phoneEmptyTrash))
    await auditPage(page, 'Trash 390 dark', { phone: true })
    await page.setViewportSize({ width: 1280, height: 900 })

    await page.locator('.sidebar').getByRole('button', { name: 'Activity' }).click()
    await page.getByRole('button', { name: 'Check now' }).waitFor()
    check('Activity view renders day sections with headings', (await page.locator('.activity-view .activity-day h2.activity-head').count()) >= 1)
    const activityPlace = (await page.locator('.action-bar .nav-place').textContent().catch(() => null))?.trim() ?? ''
    check('Activity bar shows the time of the last check', /^Checked at \S/.test(activityPlace), activityPlace)
    await auditPage(page, 'Activity 1280 dark')
    await shot(page, '14-activity-1280-dark')

    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#account').waitFor()
    for (const id of ['account', 'security', 'search', 'appearance', 'network']) {
      check(`Settings has #${id} section`, (await page.locator(`#${id}`).count()) === 1)
    }
    const accountCopy = await page.locator('#account').textContent()
    const copyIdName = await page.locator('#account').getByRole('button', { name: 'Copy Account ID', exact: true }).count()
    check(
      'Settings #account has no account description, and Copy Account ID is named by its visible text',
      Boolean(accountCopy && !accountCopy.includes('stores your files and covers storage costs') && copyIdName === 1),
      String(accountCopy)
    )
    const settingsAlign = await page.evaluate(() => {
      const settingsCard = document.querySelector('#account')?.getBoundingClientRect()
      const breadcrumb = document.querySelector('.action-bar .breadcrumb')?.getBoundingClientRect()
      if (!settingsCard || !breadcrumb) return { ok: false, missing: true }
      return {
        ok: Math.abs(settingsCard.left - breadcrumb.left) <= 2,
        cardLeft: Math.round(settingsCard.left),
        crumbLeft: Math.round(breadcrumb.left),
      }
    })
    check('Settings cards align flush left with Settings breadcrumb on Desktop 1280', Boolean(settingsAlign.ok), JSON.stringify(settingsAlign))
    const inlineWalletCopy = await page.evaluate(() => {
      const val = document.querySelector('#account .wallet-value')
      const copyBtn = val?.querySelector('button.more-btn.tooltip-trigger[aria-label="Copy wallet address"]')
      const code = val?.querySelector('code')
      const actButtons = [...document.querySelectorAll('#account .file-row-item:has(.wallet-value) .row-icon-btn button')].map((b) =>
        b.getAttribute('aria-label')
      )
      if (!val || !copyBtn || !code) return { ok: false, missing: true }
      const cr = code.getBoundingClientRect()
      const br = copyBtn.getBoundingClientRect()
      return {
        ok:
          copyBtn.getAttribute('data-tip') === 'Copy wallet address' &&
          br.left >= cr.right - 1 &&
          Math.abs((br.top + br.bottom) / 2 - (cr.top + cr.bottom) / 2) <= 4 &&
          actButtons.length === 1 &&
          actButtons[0] === 'Switch wallet or account',
        actButtons,
      }
    })
    check('Settings Wallet uses inline Copy tooltip button next to address and Switch wallet or account button on right', Boolean(inlineWalletCopy.ok), JSON.stringify(inlineWalletCopy))
    const langTrigger = page.locator('#appearance .lang-select .ui-select-trigger')
    await langTrigger.waitFor()
    check('Settings Appearance shows Language dropdown set to English', (await langTrigger.textContent())?.trim() === 'English')
    const langWidth = await page.evaluate(() => {
      const box = document.querySelector('#appearance .lang-select')?.getBoundingClientRect()
      const trigger = document.querySelector('#appearance .lang-select .ui-select-trigger')?.getBoundingClientRect()
      return box && trigger ? { width: Math.round(box.width), triggerWidth: Math.round(trigger.width) } : null
    })
    check(
      'Settings Appearance Language dropdown stays compact on desktop (< 240 px)',
      Boolean(langWidth && langWidth.width > 0 && langWidth.width < 240 && langWidth.triggerWidth < 240),
      JSON.stringify(langWidth)
    )
    const desktopControlHeights = await page.evaluate(() => {
      const seg = document.querySelector('#appearance .segmented')?.getBoundingClientRect()
      const lang = document.querySelector('#appearance .lang-select .ui-select-trigger')?.getBoundingClientRect()
      const btns = [...document.querySelectorAll('.settings-view .row-icon-btn .btn')].map((b) => Math.round(b.getBoundingClientRect().height))
      const rows = [...document.querySelectorAll('.settings-view .file-row-item')].map((r) => Math.round(r.getBoundingClientRect().height))
      if (!seg || !lang || btns.length === 0 || rows.length === 0) return { ok: false, missing: true }
      const segH = Math.round(seg.height)
      const langH = Math.round(lang.height)
      return {
        ok: segH === 36 && langH === 36 && btns.every((h) => h === 36) && rows.every((h) => h >= 36),
        segH,
        langH,
        btns,
        rows,
      }
    })
    check('Desktop 1280 Settings Theme switcher, Language dropdown, and action buttons are all 36 px tall (rows >= 36 px)', Boolean(desktopControlHeights.ok), JSON.stringify(desktopControlHeights))
    await langTrigger.click()
    await page.locator('#appearance .ui-select-menu').waitFor()
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const quietLang = await page.evaluate(() => {
      const trigger = document.querySelector('#appearance .lang-select .ui-select-trigger')
      const menu = document.querySelector('#appearance .ui-select-menu')
      const opt = menu?.querySelector('[role="option"][aria-selected="true"]')
      const chk = opt?.querySelector('.ui-select-check')
      const lbl = opt?.querySelector('.ui-select-option-label')
      const segActive = document.querySelector('#appearance .segmented button[aria-checked="true"]')
      if (!trigger || !menu || !opt || !chk || !lbl || !segActive) return { ok: false, missing: true }
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--panel)'
      probe.style.color = 'var(--accent)'
      probe.style.borderTopColor = 'var(--dd-line)'
      probe.style.boxShadow = 'inset 0 0 0 var(--hairline) var(--seg-line-on)'
      document.body.append(probe)
      const panelBg = getComputedStyle(probe).backgroundColor
      const accent = getComputedStyle(probe).color
      const ddLine = getComputedStyle(probe).borderTopColor
      const expectedSegShadow = getComputedStyle(probe).boxShadow
      probe.style.backgroundColor = 'var(--dd-bg-hover)'
      const ddBgHover = getComputedStyle(probe).backgroundColor
      probe.style.backgroundColor = 'var(--seg-bg-on)'
      probe.style.color = 'var(--seg-text-on)'
      const segBgOn = getComputedStyle(probe).backgroundColor
      const segTextOn = getComputedStyle(probe).color
      probe.remove()
      const tcs = getComputedStyle(trigger)
      const mcs = getComputedStyle(menu)
      const ocs = getComputedStyle(opt)
      const ccs = getComputedStyle(chk)
      const scs = getComputedStyle(segActive)
      const cr = chk.getBoundingClientRect()
      const lr = lbl.getBoundingClientRect()
      return {
        ok:
          tcs.borderTopColor === ddLine &&
          tcs.borderTopColor !== accent &&
          tcs.backgroundColor === ddBgHover &&
          Number.parseFloat(tcs.borderTopWidth) === 1 &&
          tcs.boxShadow === 'none' &&
          tcs.outlineStyle === 'none' &&
          scs.boxShadow === expectedSegShadow &&
          !scs.boxShadow.includes(accent) &&
          scs.backgroundColor === segBgOn &&
          scs.color === segTextOn &&
          Number(scs.fontWeight) === 600 &&
          mcs.backgroundColor === panelBg &&
          Number.parseFloat(mcs.borderTopLeftRadius) === 16 &&
          ocs.backgroundColor === 'rgba(0, 0, 0, 0)' &&
          Number(ocs.fontWeight) === 600 &&
          ccs.visibility === 'visible' &&
          ccs.color === accent &&
          cr.right <= lr.left + 1,
        triggerBorder: tcs.borderTopColor,
        ddLine,
        triggerBg: tcs.backgroundColor,
        ddBgHover,
        triggerShadow: tcs.boxShadow,
        segShadow: scs.boxShadow,
        expectedSegShadow,
        segBg: scs.backgroundColor,
        segBgOn,
        segColor: scs.color,
        segTextOn,
        menuBg: mcs.backgroundColor,
        panelBg,
        optBg: ocs.backgroundColor,
        optWeight: ocs.fontWeight,
        chkColor: ccs.color,
        accent,
      }
    })
    check('Language dropdown uses Quiet list style with calm open fill and no purple border, and active segment has no ring (dark)', Boolean(quietLang.ok), JSON.stringify(quietLang))
    await page.locator('#appearance .ui-select-menu [role="option"]', { hasText: 'English' }).click()
    await page.locator('#appearance .ui-select-menu').waitFor({ state: 'detached' })
    check(
      'Language selection persists in localStorage',
      (await page.evaluate(() => localStorage.getItem('0gdrive:lang'))) === 'en'
    )
    await auditPage(page, 'Settings 1280 dark')
    await shot(page, '15-settings-1280-dark')

    await page.locator('#account').getByRole('button', { name: 'Add funds' }).click()
    await page.locator('.funds-modal').waitFor()
    await page.locator('.funds-modal').getByLabel('Email address').fill('ana@example.com')
    await page.locator('.funds-modal').getByRole('button', { name: 'Send code' }).click()
    await page.locator('.funds-modal').getByLabel('Verification code').fill('123456')
    await page.locator('.funds-modal').getByRole('button', { name: 'Sign in' }).click()
    await page.locator('.funds-modal .funds-amount').waitFor()
    await checkFundsAmountPill(page, 'In-app Add funds modal 1280 dark')
    await page.setViewportSize({ width: 390, height: 844 })
    await checkFundsAmountPill(page, 'In-app Add funds modal 390 dark', { expectAlignedButton: true })
    await auditPage(page, 'In-app Add funds modal 390 dark', { phone: true })
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.locator('.funds-modal').getByRole('button', { name: 'Close' }).click()
    await page.locator('.funds-modal').waitFor({ state: 'detached' })

    await page.getByRole('radio', { name: 'Light' }).click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await langTrigger.click()
    await page.locator('#appearance .ui-select-menu').waitFor()
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const lightControlsRing = await page.evaluate(() => {
      const trigger = document.querySelector('#appearance .lang-select .ui-select-trigger')
      const segActive = document.querySelector('#appearance .segmented button[aria-checked="true"]')
      if (!trigger || !segActive) return { ok: false, missing: true }
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent)'
      probe.style.borderTopColor = 'var(--dd-line)'
      probe.style.backgroundColor = 'var(--dd-bg-hover)'
      probe.style.boxShadow = 'inset 0 0 0 var(--hairline) var(--seg-line-on)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      const ddLine = getComputedStyle(probe).borderTopColor
      const ddBgHover = getComputedStyle(probe).backgroundColor
      const expectedSegShadow = getComputedStyle(probe).boxShadow
      probe.style.backgroundColor = 'var(--seg-bg-on)'
      probe.style.color = 'var(--seg-text-on)'
      const segBgOn = getComputedStyle(probe).backgroundColor
      const segTextOn = getComputedStyle(probe).color
      probe.remove()
      const tcs = getComputedStyle(trigger)
      const scs = getComputedStyle(segActive)
      return {
        ok:
          tcs.borderTopColor === ddLine &&
          tcs.borderTopColor !== accent &&
          tcs.backgroundColor === ddBgHover &&
          tcs.boxShadow === 'none' &&
          tcs.outlineStyle === 'none' &&
          scs.boxShadow === expectedSegShadow &&
          scs.boxShadow.includes(accent) &&
          scs.backgroundColor === segBgOn &&
          scs.color === segTextOn &&
          Number(scs.fontWeight) === 600,
        triggerBorder: tcs.borderTopColor,
        ddLine,
        triggerBg: tcs.backgroundColor,
        ddBgHover,
        triggerShadow: tcs.boxShadow,
        segShadow: scs.boxShadow,
        expectedSegShadow,
        accent,
        segBg: scs.backgroundColor,
        segBgOn,
        segColor: scs.color,
        segTextOn,
      }
    })
    check('Light mode active segment restores purple ring and open Language dropdown has no purple border', Boolean(lightControlsRing.ok), JSON.stringify(lightControlsRing))
    await page.keyboard.press('Escape')
    await page.locator('#appearance .ui-select-menu').waitFor({ state: 'detached' })
    await auditPage(page, 'Settings 1280 light')
    await shot(page, '15-settings-1280-light')

    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('table tbody tr').first().waitFor()
    await auditPage(page, 'Files list 1280 light')
    const listToggleLight = await page.evaluate(() => {
      const btn = document.querySelector('.layout-toggle button.active')
      if (!btn) return { ok: false, missing: true }
      const cs = getComputedStyle(btn)
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--accent-soft)'
      probe.style.color = 'var(--accent)'
      probe.style.boxShadow = 'inset 0 0 0 var(--hairline) var(--seg-line-on)'
      document.body.append(probe)
      const accentSoft = getComputedStyle(probe).backgroundColor
      const accent = getComputedStyle(probe).color
      const expectedShadow = getComputedStyle(probe).boxShadow
      probe.remove()
      return {
        ok:
          cs.boxShadow === expectedShadow &&
          cs.boxShadow.includes(accent) &&
          cs.backgroundColor === accentSoft &&
          cs.color === accent,
        boxShadow: cs.boxShadow,
        expectedShadow,
        bg: cs.backgroundColor,
        accentSoft,
        color: cs.color,
        accent,
      }
    })
    check('View switch active button restores purple selection ring (light)', Boolean(listToggleLight.ok), JSON.stringify(listToggleLight))
    await shot(page, '06-list-1280-light')

    await page.setViewportSize({ width: 390, height: 844 })
    await auditPage(page, 'Files list 390 light', { phone: true })
    await page.locator('.file-table tbody tr').first().locator('input[type="checkbox"]').check()
    const phoneTableCheck = await page.evaluate(() => {
      const tr = document.querySelector('.file-table tbody tr')
      if (!tr) return { ok: false, missing: true }
      const first = getComputedStyle(tr.querySelector('td:first-child'))
      const last = getComputedStyle(tr.querySelector('td:last-child'))
      return {
        ok:
          first.display === 'table-cell' &&
          last.display === 'table-cell' &&
          first.borderTopLeftRadius === '16px' &&
          first.borderBottomLeftRadius === '16px' &&
          last.borderTopRightRadius === '16px' &&
          last.borderBottomRightRadius === '16px',
        firstDisplay: first.display,
        lastDisplay: last.display,
        radii: [first.borderTopLeftRadius, first.borderBottomLeftRadius, last.borderTopRightRadius, last.borderBottomRightRadius],
      }
    })
    check('Mobile 390 table keeps first/last cells visible with 16px outer selection corners', Boolean(phoneTableCheck.ok), JSON.stringify(phoneTableCheck))
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await shot(page, '06-list-390-light')

    await page.getByRole('button', { name: 'Grid view' }).click()
    await auditPage(page, 'Files grid 390 light', { phone: true })
    await shot(page, '12-grid-390-light')
    await page.getByRole('button', { name: 'List view' }).click()

    const sidebarSlideMotion = await page.evaluate(() => {
      const sb = document.querySelector('.sidebar')
      if (!sb) return { ok: false, missing: true }
      const cs = getComputedStyle(sb)
      const m = /matrix\(([^)]+)\)/.exec(cs.transform)
      const tx = m ? Number.parseFloat(m[1].split(',')[4]) : 0
      const dur = cs.transitionDuration
        .split(',')
        .map((d) => Number.parseFloat(d))
        .find((n) => n > 0)
      // at rest the drawer has no transition: a change of window width must not slide it
      return {
        ok: !dur && tx < -100,
        transitionProperty: cs.transitionProperty,
        transitionDuration: cs.transitionDuration,
        tx: Math.round(tx),
      }
    })
    check('Mobile 390 Places drawer rests offscreen with no transition', Boolean(sidebarSlideMotion.ok), JSON.stringify(sidebarSlideMotion))
    const phoneDriveThemeHidden = await page.evaluate(() => {
      const btn = document.querySelector('.header .theme-switch')
      return Boolean(btn && getComputedStyle(btn).display === 'none')
    })
    check('Mobile 390 drive header hides theme toggle', phoneDriveThemeHidden)
    await page.getByRole('button', { name: 'Navigation', exact: true }).click()
    await page.locator('.sidebar.open').waitFor()
    const backdropFade = await page.evaluate(() => {
      const bd = document.querySelector('.nav-backdrop')
      const sb = document.querySelector('.sidebar')
      if (!bd || !sb) return { ok: false, missing: true }
      const cs = getComputedStyle(bd)
      const slides = sb.getAnimations().some((a) => a.transitionProperty === 'transform')
      return { ok: cs.animationName === 'fade-in' && slides, animationName: cs.animationName, slides }
    })
    check('Mobile 390 Places drawer slides in and its backdrop fades in when the user opens it', Boolean(backdropFade.ok), JSON.stringify(backdropFade))
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const drawerGeom = await page.evaluate(() => {
      const sb = document.querySelector('.sidebar.open')
      const bd = document.querySelector('.nav-backdrop')
      const fab = document.querySelector('.drive-actions')
      if (!sb || !bd) return { ok: false, missing: true }
      const r = sb.getBoundingClientRect()
      const bdR = bd.getBoundingClientRect()
      const cs = getComputedStyle(sb)
      const tl = Number.parseFloat(cs.borderTopLeftRadius)
      const bl = Number.parseFloat(cs.borderBottomLeftRadius)
      const tr = Number.parseFloat(cs.borderTopRightRadius)
      const br = Number.parseFloat(cs.borderBottomRightRadius)
      const bdZ = Number.parseInt(getComputedStyle(bd).zIndex, 10)
      const fabZ = fab ? Number.parseInt(getComputedStyle(fab).zIndex, 10) : 0
      const ok =
        r.top <= 1 &&
        r.bottom >= window.innerHeight - 1 &&
        r.left >= -1 &&
        r.left <= 1 &&
        r.width > 200 &&
        r.width < document.body.clientWidth - 40 &&
        tl === 0 &&
        bl === 0 &&
        tr > 0 &&
        br > 0 &&
        bdR.top <= 1 &&
        bdR.bottom >= window.innerHeight - 1 &&
        bdZ > fabZ
      return {
        ok,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        left: Math.round(r.left),
        width: Math.round(r.width),
        right: Math.round(r.right),
        tl,
        bl,
        tr,
        br,
        bdZ,
        fabZ,
      }
    })
    check('Mobile 390 Places drawer spans full height with right rounded corners', Boolean(drawerGeom.ok), JSON.stringify(drawerGeom))
    await page.mouse.click(drawerGeom.right + 30, 300)
    await page.waitForFunction(() => {
      const sb = document.querySelector('.sidebar')
      return Boolean(sb && !sb.classList.contains('open') && getComputedStyle(sb).visibility === 'hidden')
    })
    check('Mobile 390 clicking to the right of Places drawer closes it', true)
    await page.getByRole('button', { name: 'Navigation', exact: true }).click()
    await page.locator('.sidebar.open').waitFor()
    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#appearance').waitFor()
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.sidebar')).visibility === 'hidden')
    const phoneSettingsOpt3 = await page.evaluate(() => {
      const issues = []
      let dividerRows = 0
      let actionRows = 0
      for (const sec of document.querySelectorAll('.list-section')) {
        const cardR = sec.getBoundingClientRect()
        const rows = [...sec.querySelectorAll('.file-rows > .file-row-item')]
        rows.forEach((row, idx) => {
          const rcs = getComputedStyle(row)
          const bw = Number.parseFloat(rcs.borderBottomWidth)
          if (idx < rows.length - 1) {
            if (bw >= 1) dividerRows++
            else issues.push(`${sec.id} row ${idx} missing hairline divider`)
          } else if (bw > 0) {
            issues.push(`${sec.id} last row has unexpected borderBottom`)
          }
          const dt = row.querySelector('dt')
          const val = row.querySelector('dd:not(.row-icon-btn)')
          const actBtn = row.querySelector('.row-icon-btn button, .row-icon-btn a')
          if (actBtn && dt) {
            actionRows++
            const dtR = dt.getBoundingClientRect()
            const btnR = actBtn.getBoundingClientRect()
            if (btnR.left < dtR.right - 2) {
              issues.push(`${sec.id} row ${idx} button not right of label (${Math.round(btnR.left)} < ${Math.round(dtR.right)})`)
            }
            if (btnR.right > cardR.right + 1) {
              issues.push(`${sec.id} row ${idx} button overflows card`)
            }
            if (btnR.height < 43.5) {
              issues.push(`${sec.id} row ${idx} button height ${Math.round(btnR.height)} < 44`)
            }
            if (val) {
              const valR = val.getBoundingClientRect()
              if (btnR.left < valR.right - 2) {
                issues.push(`${sec.id} row ${idx} button collides with value`)
              }
            }
          }
        })
      }
      return {
        ok: issues.length === 0 && dividerRows >= 4 && actionRows >= 5 && document.documentElement.scrollWidth <= window.innerWidth,
        dividerRows,
        actionRows,
        scroll: document.documentElement.scrollWidth - window.innerWidth,
        issues,
      }
    })
    check('Mobile 390 Settings Option 3: text left, buttons right (>= 44 px), hairline dividers, zero overflow', Boolean(phoneSettingsOpt3.ok), JSON.stringify(phoneSettingsOpt3))
    const phoneSettingsPolish = await page.evaluate(() => {
      const h2Fs = [...document.querySelectorAll('.list-section h2')].map((el) => Math.round(Number.parseFloat(getComputedStyle(el).fontSize)))
      const mutedFs = [...document.querySelectorAll('.file-rows dd .muted, .file-rows dd.muted')].map((el) =>
        Math.round(Number.parseFloat(getComputedStyle(el).fontSize))
      )
      const dtWeights = [
        ...document.querySelectorAll('#appearance .file-row-item.row-control > dt, #search .file-row-item.row-toggle > dt'),
      ].map((el) => Number(getComputedStyle(el).fontWeight))
      const sessionDd = [...document.querySelectorAll('#account .file-row-item')].find((r) => r.textContent?.includes('This browser'))?.querySelector('dd:not(.row-icon-btn)')
      const passwordDd = [...document.querySelectorAll('#security .file-row-item')].find((r) => r.querySelector('dt')?.textContent?.trim() === 'Password')?.querySelector('dd:not(.row-icon-btn)')
      const probe = document.createElement('span')
      probe.style.color = 'var(--text)'
      document.body.append(probe)
      const primaryColor = getComputedStyle(probe).color
      probe.remove()
      const seg = document.querySelector('#appearance .segmented')?.getBoundingClientRect()
      const segBtns = [...document.querySelectorAll('#appearance .segmented button')].map((b) => Math.round(b.getBoundingClientRect().height))
      const lang = document.querySelector('#appearance .lang-select .ui-select-trigger')?.getBoundingClientRect()
      const actBtns = [...document.querySelectorAll('.settings-view .row-icon-btn .btn')].map((b) => Math.round(b.getBoundingClientRect().height))
      const sessionPrimary = Boolean(
        sessionDd &&
          !sessionDd.querySelector('.muted, .sec-off') &&
          getComputedStyle(sessionDd).color === primaryColor &&
          Math.round(Number.parseFloat(getComputedStyle(sessionDd).fontSize)) === 16
      )
      const passwordRowOk = Boolean(
        passwordDd &&
          !passwordDd.querySelector('.sec-off') &&
          Math.round(Number.parseFloat(getComputedStyle(passwordDd).fontSize)) === 16
      )
      const segH = seg ? Math.round(seg.height) : 0
      const langH = lang ? Math.round(lang.height) : 0
      return {
        ok:
          h2Fs.length === 5 &&
          h2Fs.every((fs) => fs === 20) &&
          mutedFs.length > 0 &&
          mutedFs.every((fs) => fs === 14) &&
          dtWeights.length === 3 &&
          dtWeights.every((w) => w === 400) &&
          sessionPrimary &&
          passwordRowOk &&
          segH === 44 &&
          langH === 44 &&
          segBtns.length === 2 &&
          segBtns.every((h) => h === 44) &&
          actBtns.length > 0 &&
          actBtns.every((h) => h === 44),
        h2Fs,
        mutedFs,
        dtWeights,
        sessionPrimary,
        passwordRowOk,
        segH,
        langH,
        segBtns,
        actBtns,
      }
    })
    check('Mobile 390 Settings typography (20 px h2, 16 px primary values, 14 px notes, weight 400) and 44 px control heights', Boolean(phoneSettingsPolish.ok), JSON.stringify(phoneSettingsPolish))
    await page.locator('#appearance .lang-select .ui-select-trigger').click()
    await page.locator('.ui-select-sheet').waitFor()
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const phoneSheetCheck = await page.evaluate(() => {
      const bd = document.querySelector('.sheet-backdrop')
      const sheet = document.querySelector('.ui-select-sheet')
      const title = sheet?.querySelector('.sheet-title')
      const opt = sheet?.querySelector('[role="option"][aria-selected="true"]')
      if (!bd || !sheet || !title || !opt) return { ok: false, missing: true }
      const sr = sheet.getBoundingClientRect()
      const or = opt.getBoundingClientRect()
      const scs = getComputedStyle(sheet)
      const ocs = getComputedStyle(opt)
      const vw = document.body.clientWidth
      const headBtns = [...sheet.querySelectorAll('.sheet-head button')]
      const closeBtnHidden =
        headBtns.length === 1 &&
        headBtns[0].matches('.tray-close') &&
        headBtns[0].getBoundingClientRect().width <= 1.5 &&
        headBtns[0].getBoundingClientRect().height <= 1.5
      return {
        ok:
          sr.bottom >= window.innerHeight - 2 &&
          sr.left <= 1 &&
          sr.right >= vw - 1 &&
          title.textContent?.trim() === 'Language' &&
          closeBtnHidden &&
          or.height >= 43.5 &&
          ocs.backgroundColor === 'rgba(0, 0, 0, 0)' &&
          Number(ocs.fontWeight) === 600 &&
          scs.animationName === 'sheet-up',
        sheetBottom: Math.round(sr.bottom),
        sheetRight: Math.round(sr.right),
        vw,
        optBg: ocs.backgroundColor,
        optH: Math.round(or.height),
        animationName: scs.animationName,
      }
    })
    check('Mobile 390 Language dropdown opens Option B bottom sheet with slide-up animation', Boolean(phoneSheetCheck.ok), JSON.stringify(phoneSheetCheck))
    const sheetTrapSteps = []
    for (const key of ['Shift+Tab', 'Shift+Tab', 'Tab', 'Tab']) {
      await page.keyboard.press(key)
      sheetTrapSteps.push(
        await page.evaluate(() => ({
          inside: Boolean(document.activeElement?.closest('.ui-select-sheet')),
          tag: document.activeElement?.tagName ?? '',
          cls: document.activeElement?.className ?? '',
        }))
      )
    }
    check(
      'Mobile 390 DropdownPicker sheet traps Tab and Shift+Tab inside the sheet',
      sheetTrapSteps.every((s) => s.inside && s.tag !== 'BODY'),
      JSON.stringify(sheetTrapSteps)
    )
    await auditPage(page, 'Mobile 390 Language sheet light', { phone: true })
    await page.keyboard.press('Escape')
    await page.locator('.ui-select-sheet').waitFor({ state: 'detached' })
    await page.locator('#appearance .lang-select .ui-select-trigger').click()
    await page.locator('.ui-select-sheet').waitFor()
    // Tap the backdrop where the Navigation button lies below: only the sheet may react
    await page.mouse.click(34, 34)
    await page.locator('.ui-select-sheet').waitFor({ state: 'detached' })
    const backdropClose = await page.evaluate(() => ({
      focusOnTrigger: document.activeElement?.classList.contains('ui-select-trigger') ?? false,
      drawerOpen: Boolean(document.querySelector('.sidebar.open')),
    }))
    check(
      'Mobile 390 Language bottom sheet closes on Escape and backdrop click, focus returns, page below does not react',
      backdropClose.focusOnTrigger && !backdropClose.drawerOpen,
      JSON.stringify(backdropClose)
    )
    await auditPage(page, 'Settings 390 light', { phone: true })
    await shot(page, '15-settings-390-light')

    await page.getByRole('radio', { name: 'Dark' }).click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await page.getByRole('button', { name: 'Navigation', exact: true }).click()
    await page.locator('.sidebar.open').waitFor()
    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('table tbody tr').first().waitFor()
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.sidebar')).visibility === 'hidden')
    await auditPage(page, 'Files list 390 dark', { phone: true })
    await shot(page, '06-list-390-dark')

    await page.locator('table tbody tr', { hasText: 'quarterly-report-q3.pdf' }).getByRole('button', { name: /More actions/ }).click()
    await page.locator('.action-menu').getByRole('menuitem', { name: 'Rename' }).click()
    await page.locator('.rename-modal').waitFor()
    const mobileRenameGeom = await page.evaluate(() => {
      const modal = document.querySelector('.rename-modal')
      if (!modal) return { ok: false, missing: true }
      const r = modal.getBoundingClientRect()
      return {
        ok: r.height > 120 && r.height < window.innerHeight * 0.65 && r.bottom <= window.innerHeight + 1,
        height: Math.round(r.height),
        viewportH: window.innerHeight,
        bottom: Math.round(r.bottom),
      }
    })
    check('Mobile 390 Rename sheet stays compact instead of full height', Boolean(mobileRenameGeom.ok), JSON.stringify(mobileRenameGeom))
    await auditPage(page, 'Mobile 390 Rename sheet dark', { phone: true })
    await page.locator('.rename-modal').getByRole('button', { name: 'Cancel' }).click()
    await page.locator('.rename-modal').waitFor({ state: 'detached' })

    state.verdict = 'stop'
    state.stopReason = 'no_funds'
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.reload()
    await page.locator('.status-pill', { hasText: 'Uploads paused' }).waitFor({ timeout: 20_000 })
    await page.locator('.standing-notice').waitFor()
    await page.locator('.sidebar .new-btn').click()
    const pausedUpload = page.getByRole('menuitem', { name: 'Upload files', exact: true })
    const pausedUploadState = await pausedUpload.evaluate((el) => {
      const id = el.getAttribute('aria-describedby')
      return { disabled: el.getAttribute('aria-disabled'), described: Boolean(id && document.getElementById(id)?.textContent?.trim()) }
    })
    await page.keyboard.press('ArrowDown')
    const pausedFocused = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
    // Playwright treats an aria-disabled item as not clickable, so the click is forced as a user's would be
    await pausedUpload.click({ force: true })
    const pausedMenuStays = await page.locator('.new-menu').isVisible()
    check(
      'Uploads paused sets aria-disabled on Upload files in the New menu, says why, the menu keys skip it, and a click keeps the menu open',
      pausedUploadState.disabled === 'true' && pausedUploadState.described && pausedFocused === 'New folder' && pausedMenuStays,
      JSON.stringify({ pausedUploadState, pausedFocused, pausedMenuStays })
    )
    await page.keyboard.press('Escape')
    await page.locator('.new-menu').waitFor({ state: 'detached' })
    await auditPage(page, 'Uploads paused 1280 dark')
    await shot(page, '16-paused-1280-dark')

    const pausedReason = (await page.locator('#state-notice').textContent())?.trim() ?? ''
    await page.locator('.standing-notice').getByRole('button', { name: 'Hide this notice' }).click()
    await page.locator('.standing-notice').waitFor({ state: 'detached' })
    const readPausedUpload = async () => {
      await page.locator('.sidebar .new-btn').click()
      await page.locator('.new-menu').waitFor()
      const item = await page.getByRole('menuitem', { name: 'Upload files', exact: true }).evaluate((el) => {
        const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)
        return {
          disabled: el.getAttribute('aria-disabled'),
          description: ids.map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' '),
        }
      })
      return { ...item, notice: await page.locator('.standing-notice').count() }
    }
    const pausedViews = {}
    const searchBox = page.getByPlaceholder('Search your drive', { exact: true })
    await searchBox.fill('quarterly')
    await page.locator('table tbody tr.result').first().waitFor({ timeout: 10_000 })
    pausedViews.search = await readPausedUpload()
    await page.keyboard.press('Escape')
    await page.locator('.new-menu').waitFor({ state: 'detached' })
    await searchBox.fill('')
    for (const [name, place] of [
      ['trash', /Trash/],
      ['activity', /Activity/],
      ['settings', /^Settings$/],
    ]) {
      await page.locator('.sidebar').getByRole('button', { name: place }).click()
      await page.locator('.sidebar .nav-item[aria-current="page"]', { hasText: place }).waitFor()
      pausedViews[name] = await readPausedUpload()
      if (name !== 'settings') {
        await page.keyboard.press('Escape')
        await page.locator('.new-menu').waitFor({ state: 'detached' })
      }
    }
    let pausedChooser = false
    const onPausedChooser = () => (pausedChooser = true)
    page.on('filechooser', onPausedChooser)
    await page.getByRole('menuitem', { name: 'Upload files', exact: true }).click({ force: true })
    await page.locator('.standing-notice').waitFor()
    const pausedPress = {
      notice: (await page.locator('#state-notice').textContent())?.trim() ?? '',
      focused: await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ''),
      menuOpen: await page.locator('.new-menu').isVisible(),
      stillSettings: (await page.locator('#account').count()) === 1,
    }
    page.off('filechooser', onPausedChooser)
    await page.keyboard.press('Escape')
    await page.locator('.new-menu').waitFor({ state: 'detached' })
    check(
      'Uploads paused, notice closed: Upload files gives the reason in search, Trash, Activity and Settings, and a press brings back the notice',
      Boolean(pausedReason) &&
        Object.values(pausedViews).every((v) => v.disabled === 'true' && v.description === pausedReason && v.notice === 0) &&
        pausedPress.notice === pausedReason &&
        pausedPress.focused === 'Upload files' &&
        pausedPress.menuOpen &&
        pausedPress.stillSettings &&
        !pausedChooser,
      JSON.stringify({ pausedReason, pausedViews, pausedPress, pausedChooser })
    )

    await page.goto(`${server.url}/${seeded.sharedActiveHash}`)
    await page.getByRole('heading', { name: 'quarterly-report-q3.pdf' }).waitFor()
    check('Shared visitor active has enabled Download file', !(await page.getByRole('button', { name: 'Download file' }).isDisabled()))
    await auditPage(page, 'Shared visitor active 1280 dark')
    await shot(page, '17-shared-active-1280-dark')

    await page.goto(`${server.url}/${seeded.sharedExpiredHash}`)
    await page.getByText('Ask the sender for a new link.').waitFor()
    check('Shared visitor expired disables button before click', await page.getByRole('button', { name: 'Download file' }).isDisabled())
    await auditPage(page, 'Shared visitor expired 1280 dark')

    await page.goto(`${server.url}/${seeded.sharedOldHash}`)
    await page.getByText('This link no longer works.').waitFor()
    await page.getByText('Ask the sender for a new link.').waitFor()
    check(
      'Shared visitor missing grant disables Download file upfront and shows ask-sender guidance',
      await page.getByRole('button', { name: 'Download file' }).isDisabled()
    )

    await page.evaluate((h) => {
      window.location.hash = h
    }, seeded.sharedActiveHash)
    await page.getByRole('button', { name: 'Download file' }).waitFor()
    check(
      'Shared visitor resets error state on in-tab hashchange',
      (await page.locator('#shared-message').count()) === 0 &&
        (await page.getByRole('button', { name: 'Try again' }).count()) === 0
    )

    state.verdict = 'serve'
    state.stopReason = undefined
    const roContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const roPage = await roContext.newPage()
    roPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    roPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(roContext, roPage, wallet, state)
    await roPage.addInitScript(() => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', 'dark')
    })
    await roPage.goto(server.url)
    await roPage.getByRole('button', { name: 'Lost access to your wallet?' }).click()
    await roPage.locator('.lost-wallet').waitFor()
    await roPage.getByLabel('Email address').fill('ana@example.com')
    await roPage.getByRole('button', { name: 'Send code' }).click()
    await roPage.getByLabel('Verification code').fill('123456')
    await roPage.getByRole('button', { name: 'Continue' }).click()
    await roPage.getByLabel('Wallet address', { exact: true }).fill(wallet.address)
    await roPage.getByLabel('Recovery password', { exact: true }).fill('correct horse battery staple')
    await roPage.getByRole('button', { name: 'Open drive' }).click()
    await roPage.locator('.status-pill', { hasText: 'Read and delete' }).waitFor({ timeout: 20_000 })
    await roPage.locator('.standing-notice').waitFor()
    const roNoticeText = (await roPage.locator('.standing-notice').textContent())?.trim() ?? ''
    check(
      'Read-only notice shows updated recovery-password copy and single Connect wallet action',
      roNoticeText.includes('Opened with a recovery password. Connect your wallet to upload or edit files.') &&
        (await roPage.locator('.standing-notice .standing-notice-action button').count()) === 1 &&
        (await roPage.locator('.standing-notice .standing-notice-action').getByRole('button', { name: 'Connect wallet' }).count()) === 1,
      roNoticeText
    )
    await auditPage(roPage, 'Read-only drive 1280 dark')
    await shot(roPage, '18-readonly-1280-dark')
    const roSidebarEnds = await roPage.evaluate(() => {
      const side = document.querySelector('.sidebar')
      const first = side?.querySelector('.drive-nav-row')
      const settings = side?.querySelector('.nav-end .nav-item')
      if (!side || !first || !settings) return { ok: false, missing: true }
      const s = side.getBoundingClientRect()
      return {
        ok: true,
        newMenu: side.querySelectorAll('.nav-new').length,
        top: Math.round(first.getBoundingClientRect().top - s.top),
        bottom: Math.round(s.bottom - settings.getBoundingClientRect().bottom),
      }
    })
    check(
      'Read-only 1280 sidebar has no New, and My drive starts as far below the card top as Settings ends above its bottom',
      roSidebarEnds.ok && roSidebarEnds.newMenu === 0 && Math.abs(roSidebarEnds.top - roSidebarEnds.bottom) <= 1,
      JSON.stringify(roSidebarEnds)
    )

    await roPage.locator('.folder-open[data-folder-path="Contracts"]').dblclick()
    await roPage.locator('.action-bar .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 10_000 })
    await roPage.locator('.empty-state').waitFor({ timeout: 10_000 })
    const roEmpty = await roPage.evaluate(() => {
      const empty = document.querySelector('.empty-state p')
      return { text: empty?.textContent?.trim() ?? '', parts: empty?.querySelectorAll('span').length ?? -1 }
    })
    check(
      'Read-only empty folder says "This folder is empty." and offers no upload, drop or tap text',
      roEmpty.text === 'This folder is empty.' && roEmpty.parts === 0,
      JSON.stringify(roEmpty)
    )

    await roPage.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await roPage.locator('#account').waitFor()
    const roAccountText = await roPage.locator('#account').textContent()
    check(
      'Read-only Settings hides Balance row and offers Close this drive',
      Boolean(
        roAccountText &&
          !roAccountText.includes('Select Add funds and sign in') &&
          !roAccountText.includes('Add funds') &&
          roAccountText.includes('Close this drive')
      ),
      String(roAccountText)
    )
    await roPage.locator('#account').getByRole('button', { name: 'Delete everything…' }).click()
    await roPage.locator('.ask-modal').waitFor({ timeout: 10_000 })
    const wipeSubmit = roPage.locator('.ask-modal button[type="submit"]')
    const wipeInput = roPage.locator('.ask-modal input')
    const wipeDisabledEmpty = await wipeSubmit.isDisabled()
    await wipeInput.fill('delete')
    const wipeDisabledLower = await wipeSubmit.isDisabled()
    await wipeInput.fill('DELETE')
    const wipeEnabledExact = !(await wipeSubmit.isDisabled())
    check(
      'AskDialog DELETE wipe confirmation keeps Delete everything disabled until exact DELETE is typed',
      wipeDisabledEmpty && wipeDisabledLower && wipeEnabledExact,
      JSON.stringify({ wipeDisabledEmpty, wipeDisabledLower, wipeEnabledExact })
    )
    await roPage.locator('.ask-modal').getByRole('button', { name: 'Cancel' }).click()
    await roPage.locator('.ask-modal').waitFor({ state: 'detached' })

    await roContext.close()
    await context.close()
  }

  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: false })
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
    const page = await context.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(context, page, wallet, state)
    await page.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await page.goto(server.url)
    await page.getByRole('button', { name: 'Navigation', exact: true }).click()
    await page.locator('.sidebar.open').waitFor()
    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#security').waitFor()
    const notSetCheck = await page.evaluate(() => {
      const dd = [...document.querySelectorAll('#security .file-row-item')].find((r) => r.querySelector('dt')?.textContent?.trim() === 'Password')?.querySelector('dd:not(.row-icon-btn)')
      const muted = dd?.querySelector('.muted')
      const probe = document.createElement('span')
      probe.style.color = 'var(--text)'
      document.body.append(probe)
      const primaryColor = getComputedStyle(probe).color
      probe.remove()
      return {
        ok:
          Boolean(dd && muted) &&
          !dd.querySelector('.sec-off') &&
          dd.textContent?.includes('Not set') &&
          getComputedStyle(dd).color === primaryColor &&
          Math.round(Number.parseFloat(getComputedStyle(dd).fontSize)) === 16 &&
          Math.round(Number.parseFloat(getComputedStyle(muted).fontSize)) === 14,
        text: dd?.textContent?.trim(),
        color: dd ? getComputedStyle(dd).color : null,
        primaryColor,
        ddFs: dd ? Math.round(Number.parseFloat(getComputedStyle(dd).fontSize)) : null,
        mutedFs: muted ? Math.round(Number.parseFloat(getComputedStyle(muted).fontSize)) : null,
      }
    })
    check('Mobile 390 Settings renders Not set password value as 16 px primary text before 14 px muted detail', Boolean(notSetCheck.ok), JSON.stringify(notSetCheck))
    await context.close()
  }

  {
    // an empty folder on a touch screen names the control that exists at that width
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: false })
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
    const page = await context.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(context, page, wallet, state)
    await page.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await page.goto(server.url)
    await page.locator('.empty-state').waitFor({ timeout: 20_000 })
    const readEmpty = () =>
      page.evaluate(() => {
        const shown = (el) => Boolean(el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0)
        const p = document.querySelector('.empty-state p')
        return {
          touch: matchMedia('(hover: none)').matches,
          text: [...(p?.children ?? [])].filter(shown).map((el) => el.textContent?.trim()).join(' '),
          newShown: shown(document.querySelector('.sidebar .new-btn')),
          uploadShown: shown(document.querySelector('.upload-target')),
        }
      })
    const wideTouch = await readEmpty()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.locator('.upload-target').waitFor()
    const phoneTouch = await readEmpty()
    check(
      'Empty folder on a touch screen names New above 760 px and the floating Upload on a phone',
      wideTouch.touch &&
        wideTouch.newShown &&
        !wideTouch.uploadShown &&
        wideTouch.text === 'Tap New, then Upload files, to add files.' &&
        phoneTouch.uploadShown &&
        phoneTouch.text === 'Tap Upload to add files.',
      JSON.stringify({ wideTouch, phoneTouch })
    )
    await context.close()
  }
}
