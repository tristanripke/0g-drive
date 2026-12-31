// Search CRUD and sorting, bottom chrome non-overlap, pseudo-localization (?lang=pseudo),
// and Assistant / Ask rail, iframe bridge, focus handoff, and phone bottom sheet checks.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { dismissToasts, readMenuShape } from './layout-audit-helpers.mjs'

export async function runSearchAndAssistantChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
  attachAssistantRoutes,
  checkMenuKeys,
  shot,
  menuShapes,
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

    const uploadFilesHere = async (files) => {
      await page.locator('.file-picker').setInputFiles(files)
      await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).waitFor({ timeout: 20_000 })
      await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).click()
      await page.locator('.upload-drawer').waitFor({ state: 'detached' })
    }

    await page.goto(server.url)
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    const foldersAndGroupCheck = await page.evaluate(() => {
      const heading = document.querySelector('.folders-section .list-section-label')
      const list = document.querySelector('.folders-section .folder-list')
      const table = document.querySelector('.file-table')
      const groupToggle = document.querySelector('.group-toggle')
      if (!heading || !list || !table) return { ok: false, missing: true }
      const hr = heading.getBoundingClientRect()
      const lr = list.getBoundingClientRect()
      const tr = table.getBoundingClientRect()
      return {
        ok:
          list.tagName === 'TABLE' &&
          heading.textContent?.trim() === 'Folders' &&
          hr.bottom <= lr.top + 1 &&
          lr.bottom <= tr.top + 1 &&
          groupToggle === null &&
          !document.body.textContent.includes('Group by tag'),
        headingText: heading.textContent?.trim(),
      }
    })
    check('Workspace shows Folders heading above subfolders and removes Group by tag', Boolean(foldersAndGroupCheck.ok), JSON.stringify(foldersAndGroupCheck))

    const getOrder = () =>
      page.evaluate(() => ({
        folders: [...document.querySelectorAll('.folder-list .folder-name')].map((el) => el.textContent?.trim()),
        files: [...document.querySelectorAll('.file-table tbody tr .fname-btn')].map((el) => el.textContent?.trim()),
        nameSort: document.querySelector('.file-table th.col-name')?.getAttribute('aria-sort'),
        sizeSort: document.querySelector('.file-table th.col-size')?.getAttribute('aria-sort'),
        dateSort: document.querySelector('.file-table th.col-date')?.getAttribute('aria-sort'),
      }))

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

    await uploadFilesHere([
      { name: 'root-alpha.txt', mimeType: 'text/plain', buffer: Buffer.from('root alpha\n') },
    ])
    await page.locator('.folder-row', { hasText: 'Contracts' }).locator('.folder-open').dblclick()
    await page.locator('.breadcrumb').getByText('Contracts').waitFor()
    await uploadFilesHere([
      { name: 'contracts-alpha.txt', mimeType: 'text/plain', buffer: Buffer.from('contracts alpha\n') },
      { name: 'contracts-secret.txt', mimeType: 'text/plain', buffer: Buffer.from('contracts secret\n') },
    ])
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).waitFor()

    const searchInput = page.getByPlaceholder('Search your drive', { exact: true })

    await searchInput.fill('alpha')
    await page.getByText('2 files match').waitFor({ timeout: 10_000 })
    const alphaRow = page.locator('table tbody tr', { hasText: 'contracts-alpha.txt' })
    await alphaRow.hover()
    await alphaRow.getByRole('button', { name: 'Rename' }).click()
    await page.locator('.rename-modal').waitFor()
    const renameInput = page.locator('#rename-name')
    const renameSubmit = page.locator('.rename-modal button[type="submit"]')
    await renameInput.fill('root-alpha.txt')
    check(
      'M4: Rename from search allows name present only in another folder',
      !(await renameSubmit.isDisabled()) && (await page.locator('#rename-error').count()) === 0
    )
    await renameInput.fill('contracts-secret.txt')
    const renameErr = await page.locator('#rename-error').textContent()
    check(
      'M4: Rename from search blocks clash in file own folder even when not in search results',
      (await renameSubmit.isDisabled()) && Boolean(renameErr && renameErr.includes('contracts-secret.txt')),
      String(renameErr)
    )
    await page.locator('.rename-modal').getByRole('button', { name: 'Cancel' }).click()
    await page.locator('.rename-modal').waitFor({ state: 'detached' })

    await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').waitFor()
    await searchInput.fill('')
    await page.locator('table tbody tr', { hasText: 'notes.md' }).waitFor()
    check(
      'm2: Clearing search clears active file selection',
      (await page.locator('.selection-bar').count()) === 0
    )
    check(
      'M4: Opening rename from search does not mutate currentPath',
      (await page.locator('.breadcrumb').getByText('Contracts').count()) === 0
    )

    await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await page.locator('table tbody tr', { hasText: 'budget-2027.txt' }).waitFor()
    await searchInput.fill('notes')
    await page.locator('table tbody tr', { hasText: 'notes.md' }).waitFor({ timeout: 10_000 })
    await page.locator('table tbody tr', { hasText: 'notes.md' }).locator('.row-more-btn .more-btn').click()
    await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
    await page.locator('.toast-stack').getByText('Moved notes.md to trash').waitFor({ timeout: 10_000 })
    check(
      'M1: Move to trash from search while view is trash does not prompt delete forever',
      (await page.getByText(/Delete notes\.md forever\?/).count()) === 0
    )
    await searchInput.fill('')
    await page.locator('table tbody tr', { hasText: 'notes.md' }).waitFor({ timeout: 10_000 })
    check(
      'M1: Trashed search result appears in Trash',
      (await page.locator('table tbody tr', { hasText: 'notes.md' }).count()) === 1
    )

    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).waitFor()
    await searchInput.fill('alpha')
    await page.getByText('2 files match').waitFor({ timeout: 10_000 })
    await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).locator('input[type="checkbox"]').check()
    await page.locator('table tbody tr', { hasText: 'contracts-alpha.txt' }).locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').getByRole('button', { name: 'Move to…' }).click()
    await page.locator('.move-modal').waitFor()
    await page.locator('.move-modal [role="option"]', { hasText: 'Photos' }).click()
    await page.locator('.move-modal button[type="submit"]').click()
    await page.locator('.toast-stack').getByText('Moved 2 files to Photos').waitFor({ timeout: 10_000 })
    await searchInput.fill('')
    await page.locator('.folder-row', { hasText: 'Photos' }).locator('.folder-open').dblclick()
    await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).waitFor({ timeout: 10_000 })
    await page.locator('table tbody tr', { hasText: 'contracts-alpha.txt' }).waitFor({ timeout: 10_000 })
    check(
      'M2: Multi-select Move in search moves files from all source folders',
      (await page.locator('table tbody tr', { hasText: 'root-alpha.txt' }).count()) === 1 &&
        (await page.locator('table tbody tr', { hasText: 'contracts-alpha.txt' }).count()) === 1
    )
    // the move saves Contracts and Photos together, in either order: a later change to Photos alone
    // makes it the newer folder whichever of the two saves landed last
    await uploadFilesHere([{ name: 'photos-later.txt', mimeType: 'text/plain', buffer: Buffer.from('photos later\n') }])
    await page.locator('table tbody tr', { hasText: 'photos-later.txt' }).waitFor({ timeout: 10_000 })

    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await page.locator('.folder-list tbody tr').first().waitFor()
    const folderDatesBeforeSort = await page.evaluate(() =>
      [...document.querySelectorAll('.folder-list tbody tr')].map((tr) => ({
        name: tr.querySelector('.folder-name')?.textContent?.trim(),
        date: tr.querySelector('.col-date')?.textContent?.trim(),
      }))
    )
    await page.locator('.folder-list th.col-date .sort-btn').click()
    const folderDateSortDesc = await page.evaluate(() => ({
      ariaSort: document.querySelector('.folder-list th.col-date')?.getAttribute('aria-sort'),
      order: [...document.querySelectorAll('.folder-list .folder-name')].map((el) => el.textContent?.trim()),
    }))
    await page.locator('.folder-list th.col-date .sort-btn').click()
    const folderDateSortAsc = await page.evaluate(() => ({
      ariaSort: document.querySelector('.folder-list th.col-date')?.getAttribute('aria-sort'),
      order: [...document.querySelectorAll('.folder-list .folder-name')].map((el) => el.textContent?.trim()),
    }))
    check(
      'Folders table displays Modified dates and sorts by Modified descending/ascending',
      folderDatesBeforeSort.every((r) => Boolean(r.date)) &&
        folderDateSortDesc.ariaSort === 'descending' &&
        JSON.stringify(folderDateSortDesc.order) === JSON.stringify(['Photos', 'Contracts']) &&
        folderDateSortAsc.ariaSort === 'ascending' &&
        JSON.stringify(folderDateSortAsc.order) === JSON.stringify(['Contracts', 'Photos']),
      JSON.stringify({ folderDatesBeforeSort, folderDateSortDesc, folderDateSortAsc })
    )
    await page.setViewportSize({ width: 390, height: 844 })
    const phoneFolderMetaCheck = await page.evaluate(() => {
      const metas = [...document.querySelectorAll('.folder-list .folder-meta-phone')].map((el) => ({
        text: el.textContent?.trim() ?? '',
        shown: getComputedStyle(el).display !== 'none',
      }))
      const colDateHidden = getComputedStyle(document.querySelector('.folder-list th.col-date')).display === 'none'
      const nameSortBtn = document.querySelector('.folder-list th.col-name .sort-btn')
      const r = nameSortBtn?.getBoundingClientRect()
      return {
        ok:
          colDateHidden &&
          metas.length === 2 &&
          metas.every((m) => m.shown && m.text.includes('·')) &&
          Boolean(r && r.width >= 43.5 && r.height >= 43.5),
        colDateHidden,
        metas,
        sortBtn: r ? `${Math.round(r.width)}x${Math.round(r.height)}` : null,
      }
    })
    check('Phone 390 Folders table shows date in meta and keeps Name sortable', Boolean(phoneFolderMetaCheck.ok), JSON.stringify(phoneFolderMetaCheck))
    await page.setViewportSize({ width: 1280, height: 900 })
    await page.locator('.folder-row', { hasText: 'Photos' }).locator('.folder-open').dblclick()
    await page.locator('.file-table tbody tr', { hasText: 'root-alpha.txt' }).waitFor({ timeout: 10_000 })

    const rootAlphaRow = page.locator('table tbody tr', { hasText: 'root-alpha.txt' })
    await rootAlphaRow.hover()
    await rootAlphaRow.getByRole('button', { name: 'Share' }).click()
    await page.locator('.share-view').waitFor()
    const shareSegGroup = page.locator('.share-view .segmented[role="radiogroup"]')
    await shareSegGroup.waitFor()
    const shareRadios = shareSegGroup.locator('[role="radio"]')
    const radioLabels = await shareRadios.allTextContents()
    await shareSegGroup.locator('[role="radio"][aria-checked="true"]').focus()
    await page.keyboard.press('ArrowRight')
    const shareStep1 = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
    }))
    await page.keyboard.press('End')
    const shareStepEnd = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
    }))
    await page.keyboard.press('Home')
    const shareStepHome = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
    }))
    check(
      'Share expiry uses .segmented radiogroup (1 day, 3 days, 7 days) with Arrow/Home/End keyboard navigation',
      JSON.stringify(radioLabels.map((s) => s.trim())) === JSON.stringify(['1 day', '3 days', '7 days']) &&
        shareStep1.text === '3 days' &&
        shareStep1.checked === 'true' &&
        shareStepEnd.text === '7 days' &&
        shareStepEnd.checked === 'true' &&
        shareStepHome.text === '1 day' &&
        shareStepHome.checked === 'true',
      JSON.stringify({ radioLabels, shareStep1, shareStepEnd, shareStepHome })
    )
    await page.locator('.share-view').getByRole('button', { name: 'Create link' }).click()
    await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).waitFor()
    const shareDoneBtn = page.locator('.share-view').getByRole('button', { name: 'Done' })
    check('Share created-link step uses Done as secondary button', (await shareDoneBtn.count()) === 1)
    await shareDoneBtn.click()
    await page.locator('.share-view').waitFor({ state: 'detached' })

    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#appearance').waitFor()
    await page.locator('#appearance [role="radio"][aria-checked="true"]').focus()
    await page.keyboard.press('ArrowRight')
    const themeFocus1 = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
      theme: document.documentElement.dataset.theme,
    }))
    await page.keyboard.press('ArrowLeft')
    const themeFocus2 = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
      theme: document.documentElement.dataset.theme,
    }))
    check(
      'm1: Settings theme radiogroup ArrowRight/ArrowLeft moves DOM focus',
      themeFocus1.text === 'Light' &&
        themeFocus1.checked === 'true' &&
        themeFocus1.theme === 'light' &&
        themeFocus2.text === 'Dark' &&
        themeFocus2.checked === 'true' &&
        themeFocus2.theme === 'dark',
      JSON.stringify({ themeFocus1, themeFocus2 })
    )

    const verifyFloatingStack = async (themeLabel, widths) => {
      await page.setViewportSize({ width: 1280, height: 900 })
      await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
      await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).waitFor()
      await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).locator('input[type="checkbox"]').check()
      await page.locator('.selection-bar').waitFor()

      await page.locator('.file-picker').setInputFiles([
        { name: `stack-${themeLabel}.txt`, mimeType: 'text/plain', buffer: Buffer.from(`stack ${themeLabel}\n`) },
      ])
      await page.locator('.upload-drawer .q-state.s-done').waitFor({ timeout: 20_000 })
      const toggle = page.locator('.upload-drawer-toggle')
      // Manually toggling a finished list holds it open for inspection across widths (SPEC rule).
      await toggle.click()
      await toggle.click()
      await page.locator('.upload-drawer.open').waitFor()

      const showFreshToast = async () => {
        await page.setViewportSize({ width: 1280, height: 900 })
        const existingClose = page.locator('.toast-stack .toast-close')
        if ((await existingClose.count()) > 0) {
          await existingClose.first().click()
          await page.locator('.toast-stack .toast').waitFor({ state: 'detached' })
        }
        const clearBtn = page.getByRole('button', { name: 'Clear selection' })
        if ((await clearBtn.count()) > 0) {
          await clearBtn.click()
          await page.locator('.selection-bar').waitFor({ state: 'detached' })
        }
        const q3Row = page.locator('table tbody tr', { hasText: 'quarterly-report-q3.pdf' })
        await q3Row.hover()
        await q3Row.getByRole('button', { name: 'Share' }).click()
        await page.locator('.share-view').waitFor()
        await page.locator('.share-view').getByRole('button', { name: 'Create link' }).click()
        await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).click()
        await page.locator('.toast-stack .toast').waitFor()
        await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).locator('input[type="checkbox"]').check()
        await page.locator('.selection-bar').waitFor()
      }

      const checkChromeAtWidths = async (stageLabel, drawerSelector) => {
        await showFreshToast()
        for (const { w, h, phone, saveShot } of widths) {
          await page.setViewportSize({ width: w, height: h })
          await page.evaluate(() =>
            Promise.all(
              document
                .getAnimations({ subtree: true })
                .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
                .map((a) => a.finished.catch(() => undefined))
            )
          )
          const geom = await page.evaluate((drSel) => {
            const box = (sel) => {
              const el = document.querySelector(sel)
              if (!el) return null
              const r = el.getBoundingClientRect()
              return r.width > 0 && r.height > 0 ? r : null
            }
            const t = box('.toast-stack')
            const s = box('.selection-bar')
            const d = box(drSel)
            const fab = box('.drive-actions')
            const header = box('.header')
            const bar = box('.action-bar')
            const toastItem = document.querySelector('.toast-stack .toast')
            const toastItemR = toastItem?.getBoundingClientRect() ?? null
            if (!t || !s || !d || !toastItem || !toastItemR) {
              return { ok: false, missing: { toast: !t, selbar: !s, drawer: !d } }
            }
            const hits = []
            const pairs = [
              ['.toast-stack', t, '.selection-bar', s],
              ['.toast-stack', t, drSel, d],
              ['.selection-bar', s, drSel, d],
              ...(header ? [['.toast-stack', t, '.header', header]] : []),
              ...(bar ? [['.toast-stack', t, '.action-bar', bar]] : []),
            ]
            for (const [na, a, nb, b] of pairs) {
              if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) {
                hits.push(`${na} overlaps ${nb}`)
              }
            }
            const toastInViewport =
              t.top >= 0 &&
              t.left >= 0 &&
              t.bottom <= window.innerHeight &&
              t.right <= window.innerWidth &&
              toastItem.scrollWidth <= toastItem.clientWidth + 1 &&
              toastItem.scrollHeight <= toastItem.clientHeight + 1
            const clearOfHeader = !header || t.top >= header.bottom + 4
            const clearOfBar = !bar || t.top >= bar.bottom + 4
            const sameEdges =
              Math.abs(toastItemR.left - s.left) <= 1 &&
              Math.abs(toastItemR.right - s.right) <= 1 &&
              Math.abs(toastItemR.width - s.width) <= 1 &&
              Math.abs(s.left - d.left) <= 1 &&
              Math.abs(s.right - d.right) <= 1 &&
              Math.abs(s.width - d.width) <= 1
            return {
              ok: hits.length === 0,
              hits,
              fabHidden: fab === null,
              toastInViewport,
              clearOfHeader,
              clearOfBar,
              sameEdges,
              toastRect: { left: Math.round(toastItemR.left), right: Math.round(toastItemR.right), width: Math.round(toastItemR.width) },
              selRect: { left: Math.round(s.left), right: Math.round(s.right), width: Math.round(s.width) },
              drawerRect: { left: Math.round(d.left), right: Math.round(d.right), width: Math.round(d.width) },
              toastTop: Math.round(t.top),
              toastBottom: Math.round(t.bottom),
              headerBottom: header ? Math.round(header.bottom) : null,
              barBottom: bar ? Math.round(bar.bottom) : null,
              toastToSelGap: Math.round(s.top - t.bottom),
              selToDrawerGap: Math.round(d.top - s.bottom),
              toastToDrawerXGap: Math.round(d.left - t.right),
              selToDrawerXGap: Math.round(d.left - s.right),
              toastToSelGapExact: Math.round((s.top - toastItemR.bottom) * 10) / 10,
              selToDrawerGapExact: Math.round((d.top - s.bottom) * 10) / 10,
            }
          }, drawerSelector)
          // the room at the end of the list: on a window short enough that the list scrolls under the
          // stack, the last row, scrolled to the end, stays 16 px clear of the top of the whole stack
          if (w <= 760) {
            await page.setViewportSize({ width: w, height: 560 })
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
            geom.endRoom = await page.evaluate((drSel) => {
              const scroller = [document.querySelector('.workspace-pane'), document.scrollingElement].find(
                (el) => el && el.scrollHeight > el.clientHeight + 1
              )
              if (!scroller) return null
              scroller.scrollTop = scroller.scrollHeight
              const lastRow = { bottom: Math.max(...[...document.querySelectorAll('tbody tr')].map((tr) => tr.getBoundingClientRect().bottom)) }
              const stackTop = Math.min(...['.toast-stack', '.selection-bar', drSel].map((sel) => document.querySelector(sel).getBoundingClientRect().top))
              return Math.round((stackTop - lastRow.bottom) * 10) / 10
            }, drawerSelector)
            await page.setViewportSize({ width: w, height: h })
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
          }
          // On phones (<= 760 px) and narrow desktop lanes (< 560 px) all parts stack 8 px apart;
          // on wider desktop lanes (>= 560 px) the selection bar and open upload drawer sit side-by-side
          // 16 px apart with the toast directly above the selection bar.
          const mobileBottomStack = w <= 760
          const stacked = w <= 760 || geom.selToDrawerXGap < 8
          const clearanceOk = mobileBottomStack
            ? geom.fabHidden &&
              geom.toastInViewport &&
              geom.clearOfHeader &&
              geom.clearOfBar &&
              geom.sameEdges &&
              geom.toastBottom > h / 2 &&
              geom.toastToSelGapExact === 8 &&
              geom.selToDrawerGapExact === 8 &&
              geom.endRoom !== null &&
              Math.abs(geom.endRoom - 16) <= 1
            : stacked
              ? geom.toastBottom > h / 2 && geom.toastToSelGap >= 8 && geom.selToDrawerGap >= 8
              : geom.toastBottom > h / 2 && geom.toastToSelGap >= 8 && geom.toastToDrawerXGap >= 15 && geom.selToDrawerXGap >= 15
          check(
            `R2-M1/M3: Bottom chrome non-overlapping (${stageLabel}) at ${w}px (${themeLabel})${w <= 760 ? ': message, selection bar and upload list 8 px apart, the list ends 16 px above the stack' : ''}`,
            Boolean(geom.ok && clearanceOk),
            JSON.stringify(geom)
          )
          await auditPage(page, `Bottom chrome ${stageLabel} ${w}px ${themeLabel}`, { phone })
          if (stageLabel === 'review' && w === 1280) {
            const upPrimary = await page.evaluate((theme) => {
              const btn = document.querySelector('.upload-target')
              if (!btn) return { ok: false, missing: true }
              const bg = getComputedStyle(btn).backgroundColor
              const want = theme === 'dark' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'
              return { ok: btn.classList.contains('primary') && bg === want, bg, want }
            }, themeLabel)
            check(`Upload button stays primary while reviewing uploads at 1280px (${themeLabel})`, Boolean(upPrimary.ok), JSON.stringify(upPrimary))
          }
          if (saveShot) await shot(page, `m3-${stageLabel}-${w}-${themeLabel}`)
        }
      }

      await checkChromeAtWidths('open', '.upload-drawer.open')

      await page.getByRole('button', { name: 'Clear upload list' }).click()
      await page.locator('.upload-drawer').waitFor({ state: 'detached' })
      await page.getByRole('button', { name: 'Clear selection' }).click()
      await page.locator('.selection-bar').waitFor({ state: 'detached' })
      await dismissToasts(page)
    }

    const verifyMobileUx = async (themeLabel) => {
      await dismissToasts(page)
      await page.setViewportSize({ width: 390, height: 844 })
      await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).waitFor()
      const baseGeom = await page.evaluate(() => {
        const vw = document.body.clientWidth
        const bar = document.querySelector('.action-bar')
        const crumb = document.querySelector('.action-bar .breadcrumb')
        const toggle = document.querySelector('.action-bar .layout-toggle')
        const fab = document.querySelector('.drive-actions')
        const uploadBtn = fab?.querySelector('.upload-target')
        const folderBtn = fab?.querySelector('[data-guide="new-folder"]')
        const pane = document.querySelector('.workspace-pane')
        if (!bar || !crumb || !toggle || !fab || !uploadBtn || !folderBtn || !pane) return { ok: false, missing: true }
        const barR = bar.getBoundingClientRect()
        const crumbR = crumb.getBoundingClientRect()
        const toggleR = toggle.getBoundingClientRect()
        const fabR = fab.getBoundingClientRect()
        const upR = uploadBtn.getBoundingClientRect()
        const flR = folderBtn.getBoundingClientRect()
        const upLabel = uploadBtn.querySelector('.label')
        const flLabel = folderBtn.querySelector('.label')
        const padBottom = Number.parseFloat(getComputedStyle(pane).paddingBottom)
        const pageEnd = Number.parseFloat(getComputedStyle(document.querySelector('.app')).paddingBottom)
        const fabRoom = window.innerHeight - fab.getBoundingClientRect().top + 8 - pageEnd
        const oneRow = Math.abs((crumbR.top + crumbR.bottom) / 2 - (toggleR.top + toggleR.bottom) / 2) <= 8 && crumbR.right <= toggleR.left + 1 && barR.height <= 56
        const bottomRight = vw - fabR.right >= 12 && vw - fabR.right <= 24 && window.innerHeight - fabR.bottom >= 12 && window.innerHeight - fabR.bottom <= 24
        const targetsOk = upR.width >= 43.5 && upR.height >= 43.5 && flR.width >= 43.5 && flR.height >= 43.5
        const orderOk = flR.right < upR.left
        const labelsOk = Boolean(upLabel && getComputedStyle(upLabel).display !== 'none' && flLabel && getComputedStyle(flLabel).display === 'none')
        return {
          ok: oneRow && bottomRight && targetsOk && orderOk && labelsOk && Math.abs(padBottom - fabRoom) <= 0.5,
          oneRow,
          bottomRight,
          targetsOk,
          orderOk,
          labelsOk,
          padBottom,
          fabRoom,
          barH: Math.round(barR.height),
          fabRightGap: Math.round(vw - fabR.right),
          fabBottomGap: Math.round(window.innerHeight - fabR.bottom),
        }
      })
      check(`Mobile 390 (${themeLabel}): one-row bar and bottom-right upload cluster`, Boolean(baseGeom.ok), JSON.stringify(baseGeom))
      await auditPage(page, `Mobile 390 default list (${themeLabel})`, { phone: true })
      await shot(page, `mobile-list-390-${themeLabel}`)

      await page.locator('table tbody tr', { hasText: 'quarterly-report-q3.pdf' }).getByRole('button', { name: /More actions/ }).click()
      await page.locator('.action-menu').getByRole('menuitem', { name: 'Share' }).click()
      await page.locator('.share-view').waitFor()
      await page.locator('.share-view').getByRole('button', { name: 'Create link' }).click()
      await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).click()
      await page.locator('.toast-stack .toast').waitFor()
      const toastGeom = await page.evaluate(() => {
        const vw = document.body.clientWidth
        const chrome = document.querySelector('.bottom-dock')
        const t = document.querySelector('.toast-stack')?.getBoundingClientRect()
        const toastItem = document.querySelector('.toast-stack .toast')
        const toastItemR = toastItem?.getBoundingClientRect() ?? null
        const header = document.querySelector('.header')?.getBoundingClientRect()
        const bar = document.querySelector('.action-bar')?.getBoundingClientRect()
        const fab = document.querySelector('.drive-actions')
        if (!chrome || !t || !toastItem || !toastItemR || !header || !bar || !fab) return { ok: false, missing: true }
        const toastCs = getComputedStyle(toastItem)
        const probe = document.createElement('span')
        probe.style.color = 'var(--toast-line-accent)'
        document.body.append(probe)
        const wantBorder = getComputedStyle(probe).color
        probe.remove()
        const leftGap = toastItemR.left
        const rightGap = vw - toastItemR.right
        const centerDx = Math.abs((toastItemR.left + toastItemR.right) / 2 - vw / 2)
        const inViewport =
          toastItemR.top >= 0 &&
          toastItemR.left >= 0 &&
          toastItemR.bottom <= window.innerHeight &&
          toastItemR.right <= vw &&
          toastItemR.width > 0 &&
          toastItemR.height > 0 &&
          toastItem.scrollWidth <= toastItem.clientWidth + 1 &&
          toastItem.scrollHeight <= toastItem.clientHeight + 1
        const clearOfHeader = toastItemR.top >= header.bottom + 4
        const clearOfBar = toastItemR.top >= bar.bottom + 4
        const nearBottom = toastItemR.top > window.innerHeight * 0.6 && toastItemR.bottom <= window.innerHeight
        const borderOk = toastCs.borderTopColor === wantBorder && Number.parseFloat(toastCs.borderTopWidth) === 1
        const fabHidden = getComputedStyle(fab).display === 'none'
        const fabTabbable = [...fab.querySelectorAll('button')].some((b) => {
          const r = b.getBoundingClientRect()
          return r.width > 0 || r.height > 0
        })
        return {
          ok:
            inViewport &&
            clearOfHeader &&
            clearOfBar &&
            nearBottom &&
            borderOk &&
            fabHidden &&
            !fabTabbable &&
            Math.abs(leftGap - rightGap) <= 2 &&
            centerDx <= 2,
          top: Math.round(toastItemR.top),
          bottom: Math.round(toastItemR.bottom),
          viewportH: window.innerHeight,
          leftGap: Math.round(leftGap),
          rightGap: Math.round(rightGap),
          centerDx: Math.round(centerDx),
          borderTopColor: toastCs.borderTopColor,
          wantBorder,
          inViewport,
          clearOfHeader,
          clearOfBar,
          nearBottom,
          borderOk,
          fabHidden,
          fabTabbable,
        }
      })
      check(
        `Mobile 390 (${themeLabel}): bottom toast centered with hairline border and hides FAB from view and keyboard`,
        Boolean(toastGeom.ok),
        JSON.stringify(toastGeom)
      )
      await auditPage(page, `Mobile 390 bottom toast (${themeLabel})`, { phone: true })
      await shot(page, `mobile-toast-390-${themeLabel}`)
      await page.locator('.toast-stack .toast-close').first().click()
      await page.locator('.toast-stack .toast').waitFor({ state: 'detached' })

      await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).locator('input[type="checkbox"]').check()
      await page.locator('.selection-bar').waitFor()
      const selGeom = await page.evaluate(() => {
        const vw = document.body.clientWidth
        const fab = document.querySelector('.drive-actions')
        const sel = document.querySelector('.selection-bar')
        if (!sel) return { ok: false, missing: true }
        const r = sel.getBoundingClientRect()
        const leftGap = r.left
        const rightGap = vw - r.right
        return {
          ok: Boolean(fab && getComputedStyle(fab).display === 'none') && Math.abs(leftGap - rightGap) <= 2 && leftGap >= 16,
          leftGap: Math.round(leftGap),
          rightGap: Math.round(rightGap),
        }
      })
      check(`Mobile 390 (${themeLabel}): selection bar symmetrically centered and hides bottom-right cluster`, Boolean(selGeom.ok), JSON.stringify(selGeom))
      await auditPage(page, `Mobile 390 selection bar (${themeLabel})`, { phone: true })
      await shot(page, `mobile-selbar-390-${themeLabel}`)
      await page.getByRole('button', { name: 'Clear selection' }).click()
      await page.locator('.selection-bar').waitFor({ state: 'detached' })

      await page.locator('.file-picker').setInputFiles([
        { name: `mobile-${themeLabel}.txt`, mimeType: 'text/plain', buffer: Buffer.from(`mobile ${themeLabel}\n`) },
      ])
      await page.locator('.upload-drawer .q-state.s-done').waitFor({ timeout: 20_000 })
      const drawerGeom = await page.evaluate(() => {
        const vw = document.body.clientWidth
        const fab = document.querySelector('.drive-actions')
        const dr = document.querySelector('.upload-drawer')
        if (!dr) return { ok: false, missing: true }
        const r = dr.getBoundingClientRect()
        const leftGap = r.left
        const rightGap = vw - r.right
        return {
          ok: Boolean(fab && getComputedStyle(fab).display === 'none') && Math.abs(leftGap - rightGap) <= 2 && Math.abs(leftGap - 16) <= 2,
          leftGap: Math.round(leftGap),
          rightGap: Math.round(rightGap),
        }
      })
      check(`Mobile 390 (${themeLabel}): upload drawer symmetrically centered and hides bottom-right cluster`, Boolean(drawerGeom.ok), JSON.stringify(drawerGeom))
      await auditPage(page, `Mobile 390 upload drawer (${themeLabel})`, { phone: true })
      await shot(page, `mobile-drawer-390-${themeLabel}`)
      await page.getByRole('button', { name: 'Clear upload list' }).click()
      await page.locator('.upload-drawer').waitFor({ state: 'detached' })
      const restoredVisible = await page.evaluate(() => {
        const fab = document.querySelector('.drive-actions')
        return Boolean(fab && getComputedStyle(fab).display !== 'none')
      })
      check(`Mobile 390 (${themeLabel}): bottom-right cluster returns when drawer clears`, restoredVisible)

      await page.getByRole('button', { name: 'Search your drive' }).click()
      const mobileSearchInput = page.locator('.header .searchbox input')
      await mobileSearchInput.fill('harbour')
      await page.getByText('1 file matches').waitFor({ timeout: 10_000 })
      const mobileSearchVisible = await page.evaluate(() => {
        const header = document.querySelector('.header')
        const input = header?.querySelector('.searchbox input')
        if (!header || !input) return { ok: false, missing: true }
        const hr = header.getBoundingClientRect()
        const ir = input.getBoundingClientRect()
        return {
          ok: header.classList.contains('is-searching') && ir.width > 120 && ir.height >= 36 && ir.top >= 0 && ir.bottom <= hr.bottom + 2,
          width: Math.round(ir.width),
          height: Math.round(ir.height),
        }
      })
      check(`Mobile 390 (${themeLabel}): search bar stays visible in header during search results`, Boolean(mobileSearchVisible.ok), JSON.stringify(mobileSearchVisible))
      await mobileSearchInput.fill('')
      await page.locator('table tbody tr', { hasText: 'harbour-at-dusk.png' }).waitFor()
      const stillFocusedAfterClear = await page.evaluate(() => {
        const input = document.querySelector('.header .searchbox input')
        return Boolean(input && document.activeElement === input && input.getBoundingClientRect().width > 120)
      })
      check(`Mobile 390 (${themeLabel}): clearing search query keeps input open and focused`, stillFocusedAfterClear)
      await page.getByRole('button', { name: 'Close search' }).click()
      await page.waitForFunction(() => !document.querySelector('.header')?.classList.contains('is-searching'))
      await page.setViewportSize({ width: 1280, height: 900 })
    }

    const stackWidths = [
      { w: 1280, h: 900, phone: false, saveShot: true },
      { w: 1248, h: 800, phone: false, saveShot: false },
      { w: 1240, h: 800, phone: false, saveShot: false },
      { w: 1200, h: 800, phone: false, saveShot: false },
      { w: 1120, h: 800, phone: false, saveShot: true },
      { w: 1000, h: 800, phone: false, saveShot: false },
      { w: 800, h: 800, phone: false, saveShot: false },
      { w: 390, h: 844, phone: true, saveShot: true },
    ]
    await verifyFloatingStack('dark', stackWidths)
    await verifyMobileUx('dark')

    await page.setViewportSize({ width: 1280, height: 900 })
    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#appearance').waitFor()
    await page.getByRole('radio', { name: 'Light' }).click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await verifyFloatingStack('light', stackWidths)
    await verifyMobileUx('light')

    await context.close()
  }

  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true, password: 'correct horse battery staple' })

    const startCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const startPage = await startCtx.newPage()
    startPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    startPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(startCtx, startPage, wallet, state)
    await startPage.addInitScript(() => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', 'dark')
    })
    await startPage.goto(`${server.url}/?lang=pseudo`)
    await startPage.locator('.start-card.welcome h1').waitFor()
    const pseudoStart = await startPage.evaluate(() => {
      const h1 = document.querySelector('.start-card.welcome h1')?.textContent?.trim() ?? ''
      const cta = document.querySelector('.welcome-cta')?.textContent?.trim() ?? ''
      return {
        ok: h1.startsWith('⟦') && h1.endsWith('⟧') && cta.startsWith('⟦') && cta.endsWith('⟧'),
        h1,
        cta,
      }
    })
    check('i18n ?lang=pseudo wraps Start screen strings in ⟦…⟧', Boolean(pseudoStart.ok), JSON.stringify(pseudoStart))
    await startCtx.close()

    const pseudoCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const pseudoPage = await pseudoCtx.newPage()
    pseudoPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    pseudoPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(pseudoCtx, pseudoPage, wallet, state)
    await attachAssistantRoutes(pseudoCtx, new URL(server.url).origin)
    await pseudoPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await pseudoPage.goto(`${server.url}/?lang=pseudo`)
    await pseudoPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    const pseudoList = await pseudoPage.evaluate(() => {
      const wrap = (s) => Boolean(s && s.startsWith('⟦') && s.endsWith('⟧'))
      const navs = [...document.querySelectorAll('.sidebar .nav-item > span:not(.nav-count):not(.item-mark)')].map((e) => e.textContent?.trim() ?? '')
      const folderCols = [...document.querySelectorAll('.folder-list thead th .sort-btn > span')].map((e) => e.textContent?.trim() ?? '')
      const cols = [...document.querySelectorAll('.file-table thead th .sort-btn > span')].map((e) => e.textContent?.trim() ?? '')
      const folderHeading = document.querySelector('.folders-section .list-section-label')?.textContent?.trim() ?? ''
      const newText = document.querySelector('.new-btn span')?.textContent?.trim() ?? ''
      return {
        ok:
          navs.length >= 4 &&
          navs.every(wrap) &&
          folderCols.length === 2 &&
          folderCols.every(wrap) &&
          cols.length === 3 &&
          cols.every(wrap) &&
          wrap(folderHeading) &&
          wrap(newText),
        navs,
        folderCols,
        cols,
        folderHeading,
        newText,
      }
    })
    check('i18n ?lang=pseudo wraps File list, sidebar, Folders heading, and column headers', Boolean(pseudoList.ok), JSON.stringify(pseudoList))

    await pseudoPage.locator('.file-picker').setInputFiles([
      { name: 'pseudo-check.txt', mimeType: 'text/plain', buffer: Buffer.from('hello\n') },
    ])
    await pseudoPage.locator('.upload-drawer .q-state.s-done').waitFor({ timeout: 20_000 })
    await pseudoPage.locator('.upload-drawer-head button.icon-only:not(.upload-drawer-toggle)').waitFor({ timeout: 20_000 })
    const pseudoDrawer = await pseudoPage.evaluate(() => {
      const wrap = (s) => Boolean(s && s.startsWith('⟦') && s.endsWith('⟧'))
      const head = document.querySelector('.upload-drawer-state')?.textContent?.trim() ?? ''
      const rowState = document.querySelector('.upload-drawer .q-state.s-done')?.textContent?.trim() ?? ''
      return { ok: wrap(head) && wrap(rowState), head, rowState }
    })
    check('i18n ?lang=pseudo wraps Upload drawer strings', Boolean(pseudoDrawer.ok), JSON.stringify(pseudoDrawer))
    await pseudoPage.locator('.upload-drawer-head button.icon-only:not(.upload-drawer-toggle)').click()
    await pseudoPage.locator('.upload-drawer').waitFor({ state: 'detached' })

    const firstPseudoRow = pseudoPage.locator('.file-table tbody tr').first()
    await firstPseudoRow.hover()
    await firstPseudoRow.locator('.row-act-icons button').nth(1).click()
    await pseudoPage.locator('.share-view').waitFor()
    const pseudoShare = await pseudoPage.evaluate(() => {
      const wrap = (s) => Boolean(s && s.startsWith('⟦') && s.endsWith('⟧'))
      const h2 = document.querySelector('.share-view h2')?.textContent?.trim() ?? ''
      const banner = document.querySelector('.share-view .banner span')?.textContent?.trim() ?? ''
      const createBtn = document.querySelector('.share-view .btn.primary')?.textContent?.trim() ?? ''
      return { ok: wrap(h2) && wrap(banner) && wrap(createBtn), h2, banner, createBtn }
    })
    check('i18n ?lang=pseudo wraps Share modal strings', Boolean(pseudoShare.ok), JSON.stringify(pseudoShare))
    await pseudoPage.locator('.share-view .btn:not(.primary)').click()
    await pseudoPage.locator('.share-view').waitFor({ state: 'detached' })

    await pseudoPage.locator('.sidebar .nav-item[data-guide="settings"]').click()
    await pseudoPage.locator('#appearance').waitFor()
    const pseudoSettings = await pseudoPage.evaluate(() => {
      const wrap = (s) => Boolean(s && s.startsWith('⟦') && s.endsWith('⟧'))
      const headings = [...document.querySelectorAll('.list-section h2')].map((e) => e.textContent?.trim() ?? '')
      const langLabel = document.querySelector('#s-language-label')?.textContent?.trim() ?? ''
      return { ok: headings.length === 5 && headings.every(wrap) && wrap(langLabel), headings, langLabel }
    })
    check('i18n ?lang=pseudo wraps Settings headings and Language label', Boolean(pseudoSettings.ok), JSON.stringify(pseudoSettings))

    await pseudoPage.locator('.header .ask-btn').click()
    await pseudoPage.locator('#assist-panel.open').waitFor()
    const pseudoAssistFrame = pseudoPage.frameLocator('#assist-panel iframe')
    await pseudoAssistFrame.locator('.setup h1').waitFor({ timeout: 15_000 })
    const pseudoAssistLang = {
      srcLang: await pseudoPage.evaluate(() => new URL(document.querySelector('#assist-panel iframe')?.getAttribute('src') ?? 'http://localhost:3000').searchParams.get('lang')),
      h1: (await pseudoAssistFrame.locator('.setup h1').textContent())?.trim() ?? '',
    }
    check(
      'Assistant receives ?lang=pseudo query param and renders pseudo-localized strings',
      pseudoAssistLang.srcLang === 'pseudo' && pseudoAssistLang.h1.startsWith('⟦') && pseudoAssistLang.h1.endsWith('⟧'),
      JSON.stringify(pseudoAssistLang)
    )
    await pseudoPage.locator('.header .ask-btn').click()
    await pseudoPage.waitForFunction(() => !document.querySelector('#assist-panel')?.classList.contains('open'))

    await pseudoCtx.close()
  }

  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true, password: 'correct horse battery staple' })

    const askCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const askPage = await askCtx.newPage()
    const askPolicyMessages = []
    askPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    askPage.on('console', (m) => /permissions policy/i.test(m.text()) && askPolicyMessages.push(consoleEntry(m)))
    askPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(askCtx, askPage, wallet, state)
    const assistantRoutes = await attachAssistantRoutes(askCtx, new URL(server.url).origin)
    await askCtx.addInitScript(() => {
      if (location.origin !== 'http://localhost:3000') return
      window.__focusWithoutFocus = []
      const focus = HTMLElement.prototype.focus
      HTMLElement.prototype.focus = function (...args) {
        if (!document.hasFocus() && !navigator.userActivation.isActive) {
          window.__focusWithoutFocus.push(this.getAttribute('aria-label') || this.className || this.tagName)
        }
        return focus.apply(this, args)
      }
    })
    const askFrame = () => askPage.frames().find((f) => f.url().startsWith('http://localhost:3000'))
    await askPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await askPage.goto(server.url)
    await askPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    const brandLeft1280Before = await askPage.evaluate(() => document.querySelector('.header .brand')?.getBoundingClientRect().left ?? -1)
    const askBtn = askPage.locator('.header .ask-btn')
    await askBtn.click()
    await askPage.locator('#assist-panel.open').waitFor()
    const brandLeft1280After = await askPage.evaluate(() => document.querySelector('.header .brand')?.getBoundingClientRect().left ?? -1)
    check(
      'Centred Ask rail: opening Ask does not shift .brand left at 1280px',
      brandLeft1280Before >= 0 && Math.abs(brandLeft1280After - brandLeft1280Before) <= 0.5,
      JSON.stringify({ before: brandLeft1280Before, after: brandLeft1280After })
    )
    const assistFrame = askPage.frameLocator('#assist-panel iframe')
    await assistFrame.getByLabel('0G Private Computer API key').waitFor({ timeout: 15_000 })
    const firstOpenFocus = await askFrame()
      ?.waitForFunction(() => document.hasFocus() && document.activeElement?.getAttribute('aria-label') === '0G Private Computer API key', null, { timeout: 5_000 })
      .then(() => true, () => false)
    const firstOpenState = {
      drive: await askPage.evaluate(() => ({ active: document.activeElement?.tagName, hasFocus: document.hasFocus() })),
      frame: await askFrame()?.evaluate(() => ({
        active: document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName,
        hasFocus: document.hasFocus(),
      })),
    }
    check(
      'Desktop 1280 first Ask open hands the focus to the frame and its key field',
      Boolean(firstOpenFocus) && firstOpenState.drive.active === 'IFRAME',
      JSON.stringify(firstOpenState)
    )
    const assistLangInitial = {
      srcLang: await askPage.evaluate(() => new URL(document.querySelector('#assist-panel iframe')?.getAttribute('src') ?? 'http://localhost:3000').searchParams.get('lang')),
      frameLang: await assistFrame.locator('html').getAttribute('lang'),
    }
    await askPage.evaluate(() => {
      document.querySelector('#assist-panel iframe')?.contentWindow?.postMessage({ type: '0ga:lang', lang: 'pseudo' }, 'http://localhost:3000')
    })
    await assistFrame.locator('.title', { hasText: '⟦' }).waitFor({ timeout: 5_000 })
    const pseudoForwarded = await assistFrame.locator('.title').evaluate((el) => el.textContent?.trim() ?? '')
    await askPage.evaluate(() => {
      document.querySelector('#assist-panel iframe')?.contentWindow?.postMessage({ type: '0ga:lang', lang: 'en' }, 'http://localhost:3000')
    })
    await assistFrame.locator('.title', { hasText: 'Assistant' }).waitFor({ timeout: 5_000 })
    const restoredLangTitle = await assistFrame.locator('.title').evaluate((el) => el.textContent?.trim() ?? '')
    check(
      'Assistant forwards lang query param and handles 0ga:lang bridge messages',
      assistLangInitial.srcLang === 'en' &&
        assistLangInitial.frameLang === 'en' &&
        pseudoForwarded.startsWith('⟦') &&
        pseudoForwarded.endsWith('⟧') &&
        restoredLangTitle === 'Assistant',
      JSON.stringify({ assistLangInitial, pseudoForwarded, restoredLangTitle })
    )

    // the panel stands at the right and bottom edges of the window, square there, from the top of the
    // card. Its top-left corner is round, with a hairline on the left and along the top. Below 1966 px
    // the margin cannot hold it: it floats over the right part of the card with the floating shadow.
    const deskDockGeom = await askPage.evaluate(() => {
      const panel = document.querySelector('#assist-panel')
      const card = document.querySelector('.content')
      const btn = document.querySelector('.header .ask-btn')
      if (!panel || !card || !btn) return { ok: false, missing: true }
      const pr = panel.getBoundingClientRect()
      const cr = card.getBoundingClientRect()
      const pcs = getComputedStyle(panel)
      const edges = ['Top', 'Right', 'Bottom', 'Left'].map((e) => Number.parseFloat(pcs[`border${e}Width`]))
      const radii = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((c) => Number.parseFloat(pcs[`border${c}Radius`]))
      const z = (sel) => Number(getComputedStyle(document.querySelector(sel) ?? document.body).zIndex) || 0
      const sidebarZ = Number(getComputedStyle(document.querySelector('.app')).getPropertyValue('--z-sidebar'))
      return {
        ok:
          Math.abs(pr.width - 400) <= 0.5 &&
          Math.abs(pr.top - cr.top) <= 0.5 &&
          Math.abs(pr.right - innerWidth) <= 0.5 &&
          Math.abs(pr.bottom - innerHeight) <= 0.5 &&
          edges.join() === '1,0,0,1' &&
          radii.join() === '16,0,0,0' &&
          z('#assist-panel') > z('.bottom-chrome') &&
          z('#assist-panel') < sidebarZ &&
          pcs.boxShadow !== 'none' &&
          btn.getAttribute('aria-expanded') === 'true' &&
          panel.getAttribute('role') === 'region',
        panel: [pr.left, pr.top, pr.right, pr.bottom].map(Math.round),
        card: [cr.left, cr.top, cr.right, cr.bottom].map(Math.round),
        edges,
        radii,
        z: { panel: z('#assist-panel'), bottom: z('.bottom-chrome'), sidebar: sidebarZ },
        shadow: pcs.boxShadow !== 'none',
      }
    })
    check(
      'Desktop 1280 Ask panel is 400 px at the right and bottom edges of the window, square there, with a 16 px top-left corner, a hairline on the left and top, the floating shadow, and above the selection bar, messages and upload list',
      Boolean(deskDockGeom.ok),
      JSON.stringify(deskDockGeom)
    )

    const setupCopy = await assistFrame.locator('.setup').evaluate((el) => ({
      h1: el.querySelector('h1')?.textContent?.trim(),
      cta: el.querySelector('.setup-steps a.btn')?.textContent?.trim(),
      privacy: el.querySelector('.privacy')?.textContent?.trim(),
    }))
    check(
      'Ask setup screen uses approved copy',
      setupCopy.h1 === 'Connect your 0G API key' &&
        setupCopy.cta === 'Create key at pc.0g.ai' &&
        Boolean(setupCopy.privacy?.includes('Your API key stays isolated from the drive page')),
      JSON.stringify(setupCopy)
    )

    await askPage.setViewportSize({ width: 390, height: 844 })
    await assistFrame.locator('html[data-layout="phone"]').waitFor({ timeout: 10_000 })
    const phoneKeyInputHeight = await assistFrame.locator('.key-form input').evaluate((el) => Math.round(el.getBoundingClientRect().height))
    check('Phone 390 Assistant .key-form input height >= 36 px', phoneKeyInputHeight >= 36, String(phoneKeyInputHeight))
    await askPage.setViewportSize({ width: 1280, height: 900 })
    await assistFrame.locator('html[data-layout="desk"]').waitFor({ timeout: 10_000 })

    await assistFrame.getByLabel('0G Private Computer API key').fill('sk-test12345678')
    await assistFrame.getByRole('button', { name: 'Save key' }).click()
    await assistFrame.locator('.suggestion').first().waitFor({ timeout: 15_000 })
    const chatCopy = await assistFrame.locator('.shell').evaluate((el) => ({
      intro: el.querySelector('.empty p')?.textContent?.trim(),
      placeholder: el.querySelector('.as-field textarea')?.getAttribute('placeholder'),
      s3: el.querySelectorAll('.suggestion')[2]?.textContent?.trim(),
      menuAria: el.querySelector('.menu-wrap button')?.getAttribute('aria-label'),
      inputAria: el.querySelector('.as-field textarea')?.getAttribute('aria-label'),
      foot: el.querySelector('.foot')?.textContent?.trim(),
    }))
    check(
      'Ask chat chrome uses approved copy',
      chatCopy.intro === undefined &&
        chatCopy.placeholder === 'Ask about 0G Drive or 0G' &&
        chatCopy.s3 === 'How do I add funds to my 0G Storage account?' &&
        chatCopy.menuAria === 'Assistant menu' &&
        chatCopy.inputAria === 'Question' &&
        chatCopy.foot === 'Answers may be wrong, so check the sources. Never paste keys or passwords here.',
      JSON.stringify(chatCopy)
    )
    const assistMenuBtn = assistFrame.locator('.menu-wrap > button')
    await assistMenuBtn.focus()
    await askPage.keyboard.press('Enter')
    await assistFrame.locator('.menu[role="menu"]').waitFor({ timeout: 5_000 })
    await askPage.keyboard.press('ArrowDown')
    menuShapes['assistant'] = await askFrame()?.evaluate(readMenuShape, { menu: '.menu[role="menu"]', item: '[role="menuitem"]' })
    await assistMenuBtn.click()
    await assistFrame.locator('.menu[role="menu"]').waitFor({ state: 'detached', timeout: 5_000 })
    await checkMenuKeys(askPage, askFrame(), 'Assistant ⋯', '.menu-wrap > button', '.menu[role="menu"]')
    const assistEscape = await askPage.locator('#assist-panel.open').count()
    check('Escape in the assistant ⋯ menu closes only the menu, not the panel', assistEscape === 1, String(assistEscape))
    await askPage.evaluate(() => {
      window.__pulsed = []
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.target instanceof HTMLElement && r.target.classList.contains('guide-pulse')) {
            window.__pulsed.push(r.target.getAttribute('data-guide') ?? r.target.className)
          }
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] })
    })
    await assistFrame.locator('.suggestion').first().click()
    await assistFrame.locator('.cite').first().waitFor({ timeout: 15_000 })
    const pulsed = await askPage.evaluate(() => window.__pulsed)
    check('Desktop 1280 assistant "show upload" points at the sidebar New button', pulsed.includes('new'), JSON.stringify(pulsed))

    const bubbleCheck = await assistFrame.locator('body').evaluate(() => {
      const root = document.documentElement
      const q = document.querySelector('.q')
      const chat = document.querySelector('.chat')
      const steps = document.querySelector('details.steps')
      const cite = document.querySelector('.cite')
      if (!q || !chat || !steps || !cite) return { ok: false, missing: true }
      const qr = q.getBoundingClientRect()
      const cr = chat.getBoundingClientRect()
      const qcs = getComputedStyle(q)
      return {
        ok:
          root.dataset.theme === 'dark' &&
          root.dataset.layout === 'desk' &&
          qr.left > cr.left + 20 &&
          qr.right >= cr.right - 36 &&
          qcs.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
          Number.parseFloat(qcs.borderTopLeftRadius) === 16 &&
          !steps.hasAttribute('open'),
        theme: root.dataset.theme,
        layout: root.dataset.layout,
        qBg: qcs.backgroundColor,
        qRadius: qcs.borderTopLeftRadius,
        stepsOpen: steps.hasAttribute('open'),
      }
    })
    check('Ask dark desktop renders right-aligned lavender user bubble, collapsed steps, and clickable citations', Boolean(bubbleCheck.ok), JSON.stringify(bubbleCheck))
    await auditPage(askPage, 'Ask docked 1280 dark')
    await askBtn.hover()
    await askPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const askHoverDark = await askPage.evaluate(() => {
      const btn = document.querySelector('.header .ask-btn')
      if (!btn) return { ok: false, missing: true }
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent)'
      probe.style.backgroundColor = 'var(--accent-soft)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      const accentSoft = getComputedStyle(probe).backgroundColor
      probe.remove()
      const cs = getComputedStyle(btn)
      return {
        ok:
          btn.getAttribute('aria-expanded') === 'true' &&
          cs.color === accent &&
          cs.backgroundColor === accentSoft &&
          cs.boxShadow.includes(accent),
        color: cs.color,
        accent,
        bg: cs.backgroundColor,
        accentSoft,
        boxShadow: cs.boxShadow,
      }
    })
    check('Dark mode active Ask button keeps --accent color and ring on hover', Boolean(askHoverDark.ok), JSON.stringify(askHoverDark))
    await askPage.mouse.move(0, 0)
    await shot(askPage, 'ask-1280-dark')

    await assistFrame.locator('.cite').first().click()
    await assistFrame.locator('.viewer').waitFor()
    const assistSharpFocus = await assistFrame.locator('body').evaluate(() => {
      const bad = []
      for (const el of document.querySelectorAll(
        'a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="option"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="switch"]'
      )) {
        if (el.matches('.as-field textarea')) continue
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
        const r = el.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) continue
        const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
        if (radii.some((x) => Number.parseFloat(x) <= 0)) {
          bad.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${radii.join(' ')}]`)
        }
      }
      return bad
    })
    check('Ask source viewer has zero sharp 0px focusable elements', assistSharpFocus.length === 0, JSON.stringify(assistSharpFocus))
    await assistFrame.locator('.viewer .icon-btn').click()
    await assistFrame.locator('.viewer').waitFor({ state: 'detached' })
    const assistChatSharpFocus = await assistFrame.locator('body').evaluate(() => {
      const bad = []
      for (const el of document.querySelectorAll(
        'a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="option"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="switch"]'
      )) {
        if (el.matches('.as-field textarea')) continue
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue
        const r = el.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) continue
        const radii = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
        if (radii.some((x) => Number.parseFloat(x) <= 0)) {
          bad.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${radii.join(' ')}]`)
        }
      }
      return bad
    })
    check('Ask chat view has zero sharp 0px focusable elements', assistChatSharpFocus.length === 0, JSON.stringify(assistChatSharpFocus))
    check('Ask citation pill opens and closes source viewer', true)

    await askPage.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await askPage.locator('#appearance').waitFor()
    await askPage.getByRole('radio', { name: 'Light' }).click()
    await askPage.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await askPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await askPage.locator('table tbody tr').first().waitFor()

    const lightSync = await assistFrame.locator('body').evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      bg: getComputedStyle(document.body).backgroundColor,
      turns: document.querySelectorAll('.turn').length,
    }))
    check(
      'Ask iframe syncs Light theme live without losing conversation',
      lightSync.theme === 'light' && lightSync.turns === 1 && lightSync.bg !== 'rgb(19, 19, 26)',
      JSON.stringify(lightSync)
    )
    await auditPage(askPage, 'Ask docked 1280 light')
    await askBtn.hover()
    await askPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const askHoverLight = await askPage.evaluate(() => {
      const btn = document.querySelector('.header .ask-btn')
      if (!btn) return { ok: false, missing: true }
      const probe = document.createElement('span')
      probe.style.color = 'var(--btn-text)'
      probe.style.backgroundColor = 'var(--btn-bg)'
      document.body.append(probe)
      const btnText = getComputedStyle(probe).color
      const btnBg = getComputedStyle(probe).backgroundColor
      probe.remove()
      const cs = getComputedStyle(btn)
      return {
        ok: cs.color === btnText && cs.backgroundColor === btnBg,
        color: cs.color,
        btnText,
        bg: cs.backgroundColor,
        btnBg,
      }
    })
    check('Light mode active Ask button keeps normal ghost hover', Boolean(askHoverLight.ok), JSON.stringify(askHoverLight))
    await askPage.mouse.move(0, 0)
    await shot(askPage, 'ask-1280-light')

    await askBtn.click()
    await askPage.waitForFunction(() => !document.querySelector('#assist-panel')?.classList.contains('open'))
    check('Desktop Ask header toggle closes docked panel', true)

    await askPage.setViewportSize({ width: 1920, height: 1080 })
    const brandLeft1920Before = await askPage.evaluate(() => document.querySelector('.header .brand')?.getBoundingClientRect().left ?? -1)
    await askBtn.click()
    await askPage.locator('#assist-panel.open').waitFor()
    const brandLeft1920After = await askPage.evaluate(() => document.querySelector('.header .brand')?.getBoundingClientRect().left ?? -1)
    check(
      'Centred Ask rail: opening Ask does not shift .brand left at 1920px',
      brandLeft1920Before >= 0 && Math.abs(brandLeft1920After - brandLeft1920Before) <= 0.5,
      JSON.stringify({ before: brandLeft1920Before, after: brandLeft1920After })
    )
    await askPage.setViewportSize({ width: 1280, height: 640 })
    const deskComposer = assistFrame.locator('.as-field textarea')
    await deskComposer.fill('scroll-test')
    await deskComposer.press('Enter')
    await assistFrame.locator('.turn').nth(1).locator('.meta').waitFor({ timeout: 15_000 })
    await assistFrame.locator('.chat').evaluate((el) => {
      el.scrollTop = 0
      el.dispatchEvent(new Event('scroll'))
    })
    await assistFrame.locator('.as-latest').waitFor({ timeout: 5_000 })
    const latestShown = await assistFrame.locator('.as-latest').textContent()
    await assistFrame.locator('.as-latest').click()
    await assistFrame.locator('.as-latest').waitFor({ state: 'detached', timeout: 5_000 })
    const scrolledBackDown = await assistFrame.locator('.chat').evaluate(
      (el) => el.scrollHeight - el.scrollTop - el.clientHeight <= 30
    )
    check(
      'Assistant Latest pill appears when scrolled up and scrolls back to bottom on click',
      Boolean(latestShown?.trim() === 'Latest' && scrolledBackDown),
      JSON.stringify({ latestShown: latestShown?.trim(), scrolledBackDown })
    )
    await askPage.setViewportSize({ width: 1280, height: 900 })
    await askBtn.click()
    await askPage.waitForFunction(() => !document.querySelector('#assist-panel')?.classList.contains('open'))

    const headerAskShown = async () =>
      askPage.evaluate(() => {
        const btn = document.querySelector('.header .ask-btn')
        return Boolean(btn) && getComputedStyle(btn).display !== 'none'
      })
    await askPage.setViewportSize({ width: 800, height: 900 })
    const tabletHeaderAsk = await headerAskShown()
    await askPage.setViewportSize({ width: 390, height: 844 })
    const phoneHeaderAsk = await headerAskShown()
    check(
      'Header Ask button shows on Tablet 800 and is hidden on Phone 390',
      tabletHeaderAsk && !phoneHeaderAsk,
      JSON.stringify({ tabletHeaderAsk, phoneHeaderAsk })
    )
    await askPage.locator('.header .nav-toggle').click()
    await askPage.locator('.sidebar.open').waitFor()
    await askPage.locator('.sidebar .nav-item.narrow-only').click()
    await askPage.locator('#assist-panel.open').waitFor()
    await askPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const phoneSheetBefore = await askPage.evaluate(() => {
      const panel = document.querySelector('#assist-panel')
      const scrim = document.querySelector('.assist-scrim')
      const grab = panel?.querySelector(':scope > .sheet-grab')
      if (!panel || !scrim || !grab) return { ok: false, missing: true }
      const pr = panel.getBoundingClientRect()
      const gr = grab.getBoundingClientRect()
      const pcs = getComputedStyle(panel)
      const sheetTopVar = getComputedStyle(document.documentElement).getPropertyValue('--ask-sheet-top').trim()
      return {
        ok:
          panel.getAttribute('role') === 'dialog' &&
          panel.getAttribute('aria-modal') === 'true' &&
          sheetTopVar === '84px' &&
          Math.abs(pr.top - 84) <= 2 &&
          Math.abs(pr.bottom - 844) <= 2 &&
          Number.parseFloat(pcs.borderTopLeftRadius) === 24 &&
          Number.parseFloat(pcs.borderTopRightRadius) === 24 &&
          gr.width >= 36 &&
          gr.height >= 3,
        sheetTopVar,
        top: Math.round(pr.top),
        bottom: Math.round(pr.bottom),
        height: Math.round(pr.height),
        radius: `${pcs.borderTopLeftRadius} ${pcs.borderTopRightRadius}`,
      }
    })
    check('Phone 390 Ask opens as 90% bottom sheet with scrim and grab handle (light)', Boolean(phoneSheetBefore.ok), JSON.stringify(phoneSheetBefore))
    const inertWhileOpen = await askPage.evaluate(() => {
      const panel = document.querySelector('#assist-panel')
      const header = document.querySelector('.app > .header')
      const main = document.querySelector('.app > .main')
      const fab = document.querySelector('.drive-actions')
      if (!panel || !header || !main || !fab) return { ok: false, missing: true }
      return {
        ok:
          !panel.inert &&
          !panel.hasAttribute('inert') &&
          header.inert === true &&
          header.hasAttribute('inert') &&
          main.inert === true &&
          main.hasAttribute('inert') &&
          Boolean(fab.closest('[inert]')),
        panelInert: panel.inert,
        headerInert: header.inert,
        mainInert: main.inert,
        fabInertAncestor: Boolean(fab.closest('[inert]')),
      }
    })
    check('Phone 390 Assistant sheet marks background .app siblings inert while open', Boolean(inertWhileOpen.ok), JSON.stringify(inertWhileOpen))
    const phoneNoAutoTextarea = await assistFrame.locator('body').evaluate(() => ({
      activeTag: document.activeElement?.tagName ?? '',
      activeClass: document.activeElement?.className ?? '',
    }))
    check(
      'Phone 390 opening Ask focuses heading instead of textarea so keyboard stays closed',
      phoneNoAutoTextarea.activeTag !== 'TEXTAREA' && phoneNoAutoTextarea.activeTag !== 'INPUT',
      JSON.stringify(phoneNoAutoTextarea)
    )
    await shot(askPage, 'ask-390-light')

    await askPage.setViewportSize({ width: 390, height: 464 })
    const kbSheetCheck = await askPage.evaluate((origTop) => {
      const panel = document.querySelector('#assist-panel')
      if (!panel) return { ok: false, missing: true }
      const pr = panel.getBoundingClientRect()
      return {
        ok: Math.abs(pr.top - origTop) <= 1 && pr.bottom <= window.innerHeight + 1 && pr.height >= 280,
        origTop,
        top: Math.round(pr.top),
        bottom: Math.round(pr.bottom),
        height: Math.round(pr.height),
        viewportH: window.innerHeight,
      }
    }, phoneSheetBefore.top)
    const composerVisible = await assistFrame.locator('.as-field textarea').evaluate((el) => {
      const r = el.getBoundingClientRect()
      return { ok: r.height >= 32 && r.bottom <= window.innerHeight + 1, top: Math.round(r.top), bottom: Math.round(r.bottom), frameH: window.innerHeight }
    })
    check(
      'Phone 390 Ask sheet top stays fixed within 1 px when virtual keyboard shrinks viewport while composer stays visible',
      Boolean(kbSheetCheck.ok && composerVisible.ok),
      JSON.stringify({ kbSheetCheck, composerVisible })
    )
    await askPage.setViewportSize({ width: 390, height: 844 })

    const releaseReply = assistantRoutes.pauseNextToolReply()
    const phoneComposer = assistFrame.locator('.as-field textarea')
    await phoneComposer.focus()
    await phoneComposer.fill('How do I upload?')
    await phoneComposer.press('Enter')
    const answerFocusedOnPhoneSubmit = await askFrame()
      .waitForFunction(
        () => {
          const turns = document.querySelectorAll('.turn')
          const answer = turns[turns.length - 1]?.querySelector('.a-wrap')
          return Boolean(answer && document.activeElement === answer)
        },
        null,
        { polling: 50, timeout: 5_000 }
      )
      .then(
        () => true,
        () => false
      )
    check('Phone 390 Ask moves the focus from the composer to the new answer on submit', answerFocusedOnPhoneSubmit)

    await askPage.locator('.assist-peek .assist-peek-spin').waitFor({ timeout: 15_000 })
    const peekWorkingCheck = await askPage.evaluate(() => {
      const panel = document.querySelector('#assist-panel')
      const peek = document.querySelector('.assist-peek')
      const fab = document.querySelector('.drive-actions')
      if (!panel || !peek || !fab) return { ok: false, missing: true }
      const r = peek.getBoundingClientRect()
      const fabR = fab.getBoundingClientRect()
      const txt = peek.textContent?.trim() ?? ''
      const aria = peek.getAttribute('aria-label') ?? ''
      return {
        ok:
          !panel.classList.contains('open') &&
          r.height >= 44 &&
          r.left >= 12 &&
          r.left <= 24 &&
          r.bottom <= window.innerHeight &&
          r.right + 8 <= fabR.left &&
          txt === 'Working' &&
          aria === 'Open assistant. Working.' &&
          Boolean(peek.querySelector('.assist-peek-spin')) &&
          !peek.querySelector('.assist-peek-open'),
        peekLeft: Math.round(r.left),
        peekRight: Math.round(r.right),
        fabLeft: Math.round(fabR.left),
        gap: Math.round(fabR.left - r.right),
        peekH: Math.round(r.height),
        peekBottom: Math.round(r.bottom),
        txt,
        aria,
      }
    })
    check(
      'Phone 390 Ask collapses to bottom-left Working peek pill with >= 8 px gap from FAB',
      Boolean(peekWorkingCheck.ok),
      JSON.stringify(peekWorkingCheck)
    )

    releaseReply()
    await askPage.locator('.assist-peek .assist-peek-dot').waitFor({ timeout: 15_000 })
    const peekReadyCheck = await askPage.evaluate(() => {
      const panel = document.querySelector('#assist-panel')
      const peek = document.querySelector('.assist-peek')
      const fab = document.querySelector('.drive-actions')
      const label = peek?.querySelector('.assist-peek-label')
      if (!panel || !peek || !fab || !label) return { ok: false, missing: true }
      const r = peek.getBoundingClientRect()
      const fabR = fab.getBoundingClientRect()
      const txt = peek.textContent?.trim() ?? ''
      const aria = peek.getAttribute('aria-label') ?? ''
      const notTruncated = label.scrollWidth <= label.clientWidth + 1
      return {
        ok:
          !panel.classList.contains('open') &&
          r.height >= 44 &&
          r.left >= 12 &&
          r.left <= 24 &&
          r.bottom <= window.innerHeight &&
          r.right + 8 <= fabR.left &&
          notTruncated &&
          txt === 'Answer ready' &&
          aria === 'Open assistant. Answer ready.' &&
          Boolean(peek.querySelector('.assist-peek-dot')) &&
          !peek.querySelector('.assist-peek-open'),
        peekLeft: Math.round(r.left),
        peekRight: Math.round(r.right),
        fabLeft: Math.round(fabR.left),
        gap: Math.round(fabR.left - r.right),
        notTruncated,
        peekH: Math.round(r.height),
        peekBottom: Math.round(r.bottom),
        txt,
        aria,
      }
    })
    check(
      'Phone 390 Ask Answer ready peek pill has >= 8 px gap from FAB without truncation',
      Boolean(peekReadyCheck.ok),
      JSON.stringify(peekReadyCheck)
    )

    await askPage.locator('.assist-peek').click()
    await askPage.locator('#assist-panel.open').waitFor()
    check('Phone 390 tapping Ask peek bar expands sheet back with conversation intact', (await assistFrame.locator('.turn').count()) === 3)

    await askPage.evaluate(() => {
      localStorage.setItem('0gdrive:theme', 'dark')
    })
    await askPage.locator('.assist-scrim').click({ position: { x: 20, y: 20 } })
    await askPage.waitForFunction(() => !document.querySelector('#assist-panel')?.classList.contains('open'))
    const inertRemovedAfterClose = await askPage.evaluate(() => {
      const app = document.querySelector('.app')
      if (!app) return { ok: false, missing: true }
      const stuck = [...app.children].filter((c) => c instanceof HTMLElement && (c.inert || c.hasAttribute('inert'))).map((c) => c.className || c.id || c.tagName)
      return { ok: stuck.length === 0, stuck }
    })
    check('Phone 390 Assistant sheet removes inert from .app siblings when closed', Boolean(inertRemovedAfterClose.ok), JSON.stringify(inertRemovedAfterClose))
    check('Phone 390 tapping backdrop scrim closes Ask sheet', true)
    await askPage.waitForFunction(() => document.activeElement?.classList.contains('nav-toggle')).catch(() => undefined)
    const focusAfterPhoneClose = await askPage.evaluate(() => document.activeElement?.className ?? document.activeElement?.tagName)
    check(
      'Phone 390 closing Ask sheet moves focus to the navigation button',
      String(focusAfterPhoneClose).includes('nav-toggle'),
      String(focusAfterPhoneClose)
    )

    await askPage.setViewportSize({ width: 1280, height: 900 })
    await askPage.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await askPage.locator('#appearance').waitFor()
    await askPage.getByRole('radio', { name: 'Dark' }).click()
    await askPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await askPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await askPage.locator('table tbody tr').first().waitFor()
    await askPage.setViewportSize({ width: 390, height: 844 })
    await askPage.locator('.header .nav-toggle').click()
    await askPage.locator('.sidebar.open').waitFor()
    await askPage.locator('.sidebar .nav-item.narrow-only').click()
    await askPage.locator('#assist-panel.open').waitFor()
    await askPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    await shot(askPage, 'ask-390-dark')

    const focusWithoutFocus = await askFrame()?.evaluate(() => window.__focusWithoutFocus)
    check(
      'Ask frame never calls focus() while the drive holds the focus',
      Array.isArray(focusWithoutFocus) && focusWithoutFocus.length === 0,
      JSON.stringify(focusWithoutFocus)
    )
    check('Ask page and frame log no permissions policy message', askPolicyMessages.length === 0, JSON.stringify(askPolicyMessages))

    await askCtx.close()
  }
}
