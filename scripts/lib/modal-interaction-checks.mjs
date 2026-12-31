// Modal dialog and keyboard-trap checks: Add tag Option B (desktop & phone),
// default list sort, NewFolderModal, MoveModal, danger button hover, and Empty trash confirmation.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { dismissToasts } from './layout-audit-helpers.mjs'

export async function runModalInteractionChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
  shot,
}) {
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })

    const tagCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
    const tagPage = await tagCtx.newPage()
    tagPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    tagPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(tagCtx, tagPage, wallet, state)
    await tagPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await tagPage.goto(server.url)
    await tagPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    const rowCheck = (name) => tagPage.locator('.file-table tbody tr', { hasText: name }).locator('input[type="checkbox"]')
    await rowCheck('quarterly-report-q3.pdf').check()
    await rowCheck('harbour-at-dusk.png').check()
    await tagPage.locator('.selection-bar').waitFor()
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    await tagPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )

    const deskOpenCheck = await tagPage.evaluate(() => {
      const dlg = document.querySelector('.categorize-modal')
      const backdrop = document.querySelector('.tag-picker-backdrop')
      const input = dlg?.querySelector('input[role="combobox"]')
      const fieldbox = dlg?.querySelector('.tag-fieldbox')
      const apply = dlg?.querySelector('.modal-actions .btn.primary')
      const h2 = dlg?.querySelector('h2')
      if (!dlg || !backdrop || !input || !fieldbox || !apply || !h2) return { ok: false, missing: true }
      const r = dlg.getBoundingClientRect()
      const bcs = getComputedStyle(backdrop)
      const fcs = getComputedStyle(fieldbox)
      const ics = getComputedStyle(input)
      const accentProbe = document.createElement('span')
      accentProbe.style.color = 'var(--accent)'
      document.body.append(accentProbe)
      const accentColor = getComputedStyle(accentProbe).color
      accentProbe.remove()
      const centerDx = Math.abs((r.left + r.right) / 2 - document.body.clientWidth / 2)
      const applyW = apply.getBoundingClientRect().width
      return {
        ok:
          dlg.getAttribute('role') === 'dialog' &&
          dlg.getAttribute('aria-modal') === 'true' &&
          dlg.getAttribute('aria-labelledby') === h2.id &&
          h2.textContent?.trim() === 'Tag 2 files' &&
          r.width <= 482 &&
          centerDx <= 2 &&
          bcs.backdropFilter.includes('blur') &&
          document.activeElement === input &&
          input.getAttribute('aria-expanded') === 'true' &&
          input.getAttribute('aria-autocomplete') === 'list' &&
          input.getAttribute('maxlength') === '40' &&
          fcs.borderTopColor === accentColor &&
          fcs.boxShadow !== 'none' &&
          fcs.outlineStyle === 'none' &&
          ics.outlineStyle === 'none' &&
          ics.boxShadow === 'none' &&
          apply.disabled,
        width: Math.round(r.width),
        centerDx: Math.round(centerDx),
        applyW: Math.round(applyW),
        title: h2.textContent?.trim(),
        activeTag: document.activeElement?.tagName,
        applyDisabled: apply.disabled,
      }
    })
    check('Add tag Option B desktop 1280: centered 480 px dialog, combobox focus, single violet border, Apply disabled', Boolean(deskOpenCheck.ok), JSON.stringify(deskOpenCheck))

    await tagPage.keyboard.press('Escape')
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    const escCheck = await tagPage.evaluate(() => ({
      ok: document.activeElement?.getAttribute('aria-label') === 'Add tag' && Boolean(document.querySelector('.selection-bar')),
      focused: document.activeElement?.getAttribute('aria-label'),
    }))
    check('Add tag Option B: Escape closes without saving and restores focus to Add tag', Boolean(escCheck.ok), JSON.stringify(escCheck))

    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    const combo = tagPage.locator('.categorize-modal input[role="combobox"]')
    const applyBtn = tagPage.locator('.categorize-modal').getByRole('button', { name: 'Apply' })

    await combo.fill('Clients')
    await tagPage.locator('.categorize-modal .tag-opt-create', { hasText: 'Create tag “Clients”' }).waitFor()
    await combo.press('Enter')
    const afterCreate = await tagPage.evaluate(() => {
      const input = document.querySelector('.categorize-modal input[role="combobox"]')
      const row = [...document.querySelectorAll('.categorize-modal .tag-opt')].find((el) => el.textContent?.includes('Clients'))
      const apply = document.querySelector('.categorize-modal .modal-actions .btn.primary')
      return {
        ok:
          input?.value === '' &&
          row?.getAttribute('aria-selected') === 'true' &&
          row?.querySelector('.tag-box')?.getAttribute('data-state') === 'all' &&
          !apply?.disabled,
        val: input?.value,
        selected: row?.getAttribute('aria-selected'),
        applyDisabled: apply?.disabled,
      }
    })
    check('Add tag Option B: Enter creates staged tag under Your tags, clears query, enables Apply', Boolean(afterCreate.ok), JSON.stringify(afterCreate))

    await tagPage.locator('.categorize-modal .tag-opt', { hasText: 'Clients' }).click()
    check('Add tag Option B: unchecking staged new tag disables Apply again', await applyBtn.isDisabled())

    await combo.fill('Clients')
    await combo.press('Enter')
    await combo.press('ArrowDown')
    await combo.press('Enter')
    const keyboardStaged = await tagPage.evaluate(() => {
      const fin = [...document.querySelectorAll('.categorize-modal .tag-opt')].find((el) => el.textContent?.trim() === 'Finance')
      return {
        ok: fin?.getAttribute('aria-selected') === 'true' && fin?.querySelector('.tag-box')?.getAttribute('data-state') === 'all',
        selected: fin?.getAttribute('aria-selected'),
      }
    })
    check('Add tag Option B: ArrowDown + Enter toggles Auto tag while focus stays in combobox', Boolean(keyboardStaged.ok), JSON.stringify(keyboardStaged))

    await applyBtn.click()
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    await tagPage.locator('.toast-stack .toast-text').waitFor()
    const batchToast = (await tagPage.locator('.toast-stack .toast-text').first().textContent())?.trim()
    const focusAfterApply = await tagPage.evaluate(() => ({
      selbarGone: !document.querySelector('.selection-bar'),
      focusedFile: document.activeElement?.getAttribute('aria-label') ?? '',
    }))
    check(
      'Add tag Option B: atomic batch Apply clears selection, focuses first tagged file checkbox, and shows multi-tag toast',
      batchToast === 'Changed the tags of 2 files' && focusAfterApply.selbarGone && focusAfterApply.focusedFile === 'Select quarterly-report-q3.pdf',
      JSON.stringify({ batchToast, focusAfterApply })
    )
    await dismissToasts(tagPage)

    await rowCheck('quarterly-report-q3.pdf').check()
    await rowCheck('harbour-at-dusk.png').check()
    await rowCheck('notes.md').check()
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()

    const triInitial = await tagPage.evaluate(() => {
      const h2 = document.querySelector('.categorize-modal h2')?.textContent?.trim()
      const clients = [...document.querySelectorAll('.categorize-modal .tag-opt')].find((el) => el.textContent?.includes('Clients'))
      const fin = [...document.querySelectorAll('.categorize-modal .tag-opt')].find((el) => el.textContent?.includes('Finance'))
      const travel = [...document.querySelectorAll('.categorize-modal .tag-opt')].find((el) => el.textContent?.trim() === 'Travel')
      return {
        ok:
          h2 === 'Tag 3 files' &&
          clients?.querySelector('.tag-box')?.getAttribute('data-state') === 'some' &&
          clients?.getAttribute('aria-checked') === 'mixed' &&
          clients?.querySelector('.tag-opt-meta')?.textContent?.trim() === 'On 2 of 3' &&
          fin?.querySelector('.tag-box')?.getAttribute('data-state') === 'some' &&
          fin?.getAttribute('aria-checked') === 'mixed' &&
          fin?.querySelector('.tag-opt-meta')?.textContent?.trim() === 'On 2 of 3' &&
          travel?.getAttribute('aria-checked') === 'false',
        h2,
        clientsChecked: clients?.getAttribute('aria-checked'),
        finChecked: fin?.getAttribute('aria-checked'),
        travelChecked: travel?.getAttribute('aria-checked'),
        clientsMeta: clients?.querySelector('.tag-opt-meta')?.textContent?.trim(),
        finMeta: fin?.querySelector('.tag-opt-meta')?.textContent?.trim(),
      }
    })
    check('Add tag Option B: tri-state shows minus box, aria-checked="mixed", and On 2 of 3 for partially applied tags', Boolean(triInitial.ok), JSON.stringify(triInitial))
    await auditPage(tagPage, 'Add tag Option B 1280 dark')
    await shot(tagPage, 'addtag-1280-dark')

    await combo.fill('cli')
    const filterCheck = await tagPage.evaluate(() => {
      const opts = [...document.querySelectorAll('.categorize-modal .tag-opt')].map((el) => el.textContent?.trim())
      return {
        ok: opts.length === 2 && opts[0].includes('Clients') && opts[1] === 'Create tag “cli”',
        opts,
      }
    })
    check('Add tag Option B: typing filters groups case-insensitively and appends Create row', Boolean(filterCheck.ok), JSON.stringify(filterCheck))
    await combo.fill('')

    const clientsOpt = tagPage.locator('.categorize-modal .tag-opt', { hasText: 'Clients' })
    await clientsOpt.click()
    const stAll = await clientsOpt.locator('.tag-box').getAttribute('data-state')
    await clientsOpt.click()
    const stNone = await clientsOpt.locator('.tag-box').getAttribute('data-state')
    await clientsOpt.click()
    const stBack = await clientsOpt.locator('.tag-box').getAttribute('data-state')
    const disabledAgain = await applyBtn.isDisabled()
    check(
      'Add tag Option B: tri-state cycles some -> all -> none -> some and disables Apply when reverted',
      stAll === 'all' && stNone === 'none' && stBack === 'some' && disabledAgain,
      JSON.stringify({ stAll, stNone, stBack, disabledAgain })
    )

    await clientsOpt.click()
    await applyBtn.click()
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    await tagPage.locator('.toast-stack .toast-text').waitFor()
    const addToast = (await tagPage.locator('.toast-stack .toast-text').first().textContent())?.trim()
    check('Add tag Option B: single tag add shows Tagged 3 files with Clients', addToast === 'Tagged 3 files with Clients', String(addToast))
    await dismissToasts(tagPage)

    await rowCheck('notes.md').check()
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    const singleTitle = (await tagPage.locator('.categorize-modal h2').textContent())?.trim()
    await tagPage.locator('.categorize-modal .tag-opt', { hasText: 'Clients' }).click()
    await applyBtn.click()
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })
    await tagPage.locator('.toast-stack .toast-text').waitFor()
    const removeToast = (await tagPage.locator('.toast-stack .toast-text').first().textContent())?.trim()
    check(
      'Add tag Option B: single file remove shows Tag 1 file and Removed the Clients tag from notes.md',
      singleTitle === 'Tag 1 file' && removeToast === 'Removed the Clients tag from notes.md',
      JSON.stringify({ singleTitle, removeToast })
    )
    await dismissToasts(tagPage)

    await tagPage.locator('.sidebar').getByRole('button', { name: 'Tags' }).click()
    await tagPage.locator('.categories tbody.tag-group').first().waitFor()
    const groupedTagsDetail = await tagPage.evaluate(() => {
      const groups = [...document.querySelectorAll('.categories tbody.tag-group')].map((tbody) => ({
        heading: tbody.querySelector('h2')?.textContent?.trim() ?? '',
        hasRename: Boolean(tbody.querySelector('.tag-group-acts button')?.textContent?.includes('Rename')),
        hasDelete: [...tbody.querySelectorAll('.tag-group-acts button')].some((b) => b.textContent?.includes('Delete')),
        files: [...tbody.querySelectorAll('.fname-btn')].map((b) => b.textContent?.trim() ?? ''),
      }))
      const clients = groups.find((g) => g.heading === 'Clients')
      const untagged = groups.find((g) => g.heading === 'No tag')
      return {
        ok:
          Boolean(clients && untagged) &&
          clients.hasRename &&
          clients.hasDelete &&
          clients.files.includes('quarterly-report-q3.pdf') &&
          clients.files.includes('harbour-at-dusk.png') &&
          untagged.files.includes('notes.md'),
        groups,
      }
    })
    check('Tags grouped table lists Clients (with Rename/Delete) and No tag (with untagged files)', Boolean(groupedTagsDetail.ok), JSON.stringify(groupedTagsDetail))
    const tagsTableLayout = await tagPage.evaluate(() => {
      const table = document.querySelector('table.tags-table')
      const clientsGroup = [...document.querySelectorAll('.categories tbody.tag-group')].find(
        (tbody) => tbody.querySelector('h2')?.textContent?.trim() === 'Clients'
      )
      const deleteBtn = clientsGroup?.querySelector('.tag-group-acts button.btn.small.ghost.danger')
      const firstRow = clientsGroup?.querySelector('tr:has(td.row-actions)')
      if (!table || !clientsGroup || !deleteBtn || !firstRow) return { ok: false, missing: true }
      const tableRight = table.getBoundingClientRect().right
      const visibleRowBtns = [...table.querySelectorAll('tbody tr td.row-actions button')].filter((b) => {
        if (b.getClientRects().length === 0) return false
        const cs = getComputedStyle(b)
        return cs.display !== 'none' && cs.visibility !== 'hidden'
      })
      const maxButtonRight = Math.max(...visibleRowBtns.map((b) => b.getBoundingClientRect().right))
      const rowLabels = [...firstRow.querySelectorAll('.row-act-icons button')].map((b) => b.getAttribute('aria-label') ?? '')
      const removeIdx = rowLabels.indexOf('Remove the Clients tag')
      const noInlineTrash = !rowLabels.includes('Move to trash')
      const dcs = getComputedStyle(deleteBtn)
      const noRestPillBorder =
        dcs.borderTopColor === 'rgba(0, 0, 0, 0)' &&
        dcs.borderRightColor === 'rgba(0, 0, 0, 0)' &&
        dcs.borderBottomColor === 'rgba(0, 0, 0, 0)' &&
        dcs.borderLeftColor === 'rgba(0, 0, 0, 0)' &&
        dcs.backgroundColor === 'rgba(0, 0, 0, 0)' &&
        dcs.boxShadow === 'none'
      return {
        ok:
          visibleRowBtns.length > 0 &&
          maxButtonRight <= tableRight + 1 &&
          removeIdx >= 0 &&
          noInlineTrash &&
          noRestPillBorder,
        tableRight: Math.round(tableRight),
        maxButtonRight: Math.round(maxButtonRight),
        rowLabels,
        removeIdx,
        noInlineTrash,
        deleteBorder: dcs.borderTopColor,
        deleteBg: dcs.backgroundColor,
        deleteShadow: dcs.boxShadow,
      }
    })
    check(
      'Grouped Tags table: row buttons fit inside table right edge, Remove from tag is inline (Move to trash in overflow menu), and ghost Delete has no border at rest',
      Boolean(tagsTableLayout.ok),
      JSON.stringify(tagsTableLayout)
    )
    await tagPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await tagPage.locator('.file-table tbody tr').first().waitFor()

    await tagPage.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await tagPage.locator('#appearance').waitFor()
    await tagPage.getByRole('radio', { name: 'Light' }).click()
    await tagPage.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await tagPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await tagPage.locator('.file-table tbody tr').first().waitFor()
    await rowCheck('quarterly-report-q3.pdf').check()
    await rowCheck('harbour-at-dusk.png').check()
    await rowCheck('notes.md').check()
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    await auditPage(tagPage, 'Add tag Option B 1280 light')
    await shot(tagPage, 'addtag-1280-light')
    await tagPage.locator('.categorize-modal').getByRole('button', { name: 'Cancel' }).click()
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })

    await tagPage.setViewportSize({ width: 390, height: 844 })
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    await tagPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const phoneSheetCheck = await tagPage.evaluate(() => {
      const dlg = document.querySelector('.categorize-modal')
      const h2 = dlg?.querySelector('h2')
      const opts = [...(dlg?.querySelectorAll('[role="option"]') ?? [])]
      const btns = [...(dlg?.querySelectorAll('.modal-actions button') ?? [])]
      const input = dlg?.querySelector('input[role="combobox"]')
      if (!dlg || !h2 || !input || opts.length === 0 || btns.length < 2) return { ok: false, missing: true }
      const cw = document.body.clientWidth
      const dr = dlg.getBoundingClientRect()
      const cs = getComputedStyle(dlg)
      const minOptH = Math.min(...opts.map((el) => el.getBoundingClientRect().height))
      const minBtnH = Math.min(...btns.map((el) => el.getBoundingClientRect().height))
      const btnDiff = Math.abs(btns[0].getBoundingClientRect().width - btns[1].getBoundingClientRect().width)
      const inputH = input.getBoundingClientRect().height
      return {
        ok:
          document.activeElement === h2 &&
          Math.abs(dr.left) <= 1 &&
          Math.abs(dr.right - cw) <= 1 &&
          Math.abs(dr.bottom - 844) <= 1 &&
          dr.top >= 80 &&
          Number.parseFloat(cs.borderTopLeftRadius) === 24 &&
          Number.parseFloat(cs.borderTopRightRadius) === 24 &&
          Number.parseFloat(cs.borderBottomLeftRadius) === 0 &&
          minOptH >= 43.5 &&
          minBtnH >= 43.5 &&
          btnDiff <= 2 &&
          inputH >= 43.5,
        focusedTag: document.activeElement?.tagName,
        left: Math.round(dr.left),
        right: Math.round(dr.right),
        clientWidth: cw,
        top: Math.round(dr.top),
        bottom: Math.round(dr.bottom),
        minOptH: Math.round(minOptH),
        minBtnH: Math.round(minBtnH),
        btnDiff: Math.round(btnDiff),
        inputH: Math.round(inputH),
      }
    })
    check('Add tag Option B phone 390: bottom sheet focuses title and has >= 44 px rows, input, and buttons', Boolean(phoneSheetCheck.ok), JSON.stringify(phoneSheetCheck))
    await auditPage(tagPage, 'Add tag Option B 390 light', { phone: true })
    await shot(tagPage, 'addtag-390-light')
    await tagPage.locator('.categorize-modal').getByRole('button', { name: 'Cancel' }).click()
    await tagPage.locator('.categorize-modal').waitFor({ state: 'detached' })

    await tagPage.setViewportSize({ width: 1280, height: 800 })
    await tagPage.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await tagPage.locator('#appearance').waitFor()
    await tagPage.getByRole('radio', { name: 'Dark' }).click()
    await tagPage.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
    await tagPage.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await tagPage.locator('.file-table tbody tr').first().waitFor()
    await tagPage.setViewportSize({ width: 390, height: 844 })
    await rowCheck('quarterly-report-q3.pdf').check()
    await rowCheck('harbour-at-dusk.png').check()
    await rowCheck('notes.md').check()
    await tagPage.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await tagPage.locator('.categorize-modal').waitFor()
    await auditPage(tagPage, 'Add tag Option B 390 dark', { phone: true })
    await shot(tagPage, 'addtag-390-dark')

    await tagCtx.close()
  }

  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true, password: 'correct horse battery staple' })

    const alignCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const alignPage = await alignCtx.newPage()
    alignPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    alignPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(alignCtx, alignPage, wallet, state)
    await alignPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )

    await alignPage.goto(server.url)
    await alignPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    const defaultSortDateDesc = await alignPage.evaluate(() => ({
      dateSort: document.querySelector('.file-table th.col-date')?.getAttribute('aria-sort'),
      nameSort: document.querySelector('.file-table th.col-name')?.getAttribute('aria-sort'),
    }))
    check(
      'File list defaults to Uploaded descending sort',
      defaultSortDateDesc.dateSort === 'descending' && defaultSortDateDesc.nameSort === 'none',
      JSON.stringify(defaultSortDateDesc)
    )

    const openNewFolderFromMenu = async () => {
      await alignPage.locator('.sidebar .new-btn').click()
      await alignPage.getByRole('menuitem', { name: 'New folder', exact: true }).click()
    }
    await openNewFolderFromMenu()
    await alignPage.locator('.new-folder-modal').waitFor()
    const nfInput = alignPage.locator('#new-folder-name')
    const nfCreate = alignPage.locator('.new-folder-modal button[type="submit"]')
    const nfInitial = await alignPage.evaluate(() => ({
      title: document.querySelector('#new-folder-title')?.textContent?.trim(),
      focused: document.activeElement?.id === 'new-folder-name',
      disabled: document.querySelector('.new-folder-modal button[type="submit"]')?.hasAttribute('disabled'),
      errorSlotH: document.querySelector('.new-folder-modal .inline-error')?.getBoundingClientRect().height ?? 0,
    }))
    await nfInput.fill('Contracts')
    const nfTakenErr = (await alignPage.locator('#new-folder-error').textContent())?.trim() ?? ''
    const nfTakenDisabled = await nfCreate.isDisabled()
    await alignPage.keyboard.press('Tab')
    await alignPage.keyboard.press('Tab')
    const nfTrapWrap = await alignPage.evaluate(() => Boolean(document.activeElement?.closest('.new-folder-modal')))
    await alignPage.keyboard.press('Escape')
    await alignPage.locator('.new-folder-modal').waitFor({ state: 'detached' })
    const nfEscReturn = await alignPage.evaluate(
      () => document.activeElement?.getAttribute('data-guide') === 'new'
    )
    check(
      'NewFolderModal: Create disabled when empty, curly-quoted clash error, Tab focus trap, and Escape focus return',
      nfInitial.title === 'New folder' &&
        nfInitial.focused &&
        nfInitial.disabled &&
        nfInitial.errorSlotH >= 30 &&
        nfTakenErr === 'A folder named “Contracts” already exists here.' &&
        nfTakenDisabled &&
        nfTrapWrap &&
        nfEscReturn,
      JSON.stringify({ nfInitial, nfTakenErr, nfTakenDisabled, nfTrapWrap, nfEscReturn })
    )

    await openNewFolderFromMenu()
    await alignPage.locator('.new-folder-modal').waitFor()
    await auditPage(alignPage, 'NewFolderModal 1280 dark')
    await nfInput.fill('Leases')
    await nfCreate.click()
    await alignPage.locator('.new-folder-modal').waitFor({ state: 'detached' })
    await alignPage.locator('.folder-open[data-folder-path="Leases"]').waitFor({ timeout: 10_000 })
    const nfCreated = await alignPage.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const btn = document.querySelector('.folder-open[data-folder-path="Leases"]')
              const note = btn?.querySelector('.folder-note')
              const liveText = [...document.querySelectorAll('[role="status"]')]
                .map((el) => el.textContent?.trim() ?? '')
                .find((t) => t.includes('Folder Leases created.'))
              resolve({
                exists: Boolean(btn),
                focusedFolderOpen: Boolean(document.activeElement?.matches('.folder-open')),
                hasNewMarker: Boolean(note),
                liveText: liveText ?? '',
              })
            })
          )
        )
    )
    check(
      'NewFolderModal post-create creates folder without forcing .folder-open focus or New marker and announces in live region',
      nfCreated.exists && !nfCreated.focusedFolderOpen && !nfCreated.hasNewMarker && nfCreated.liveText === 'Folder Leases created.',
      JSON.stringify(nfCreated)
    )

    const reportRow = alignPage.locator('.file-table tbody tr', { hasText: 'quarterly-report-q3.pdf' })
    await reportRow.hover()
    await reportRow.getByRole('button', { name: 'Move to…' }).click()
    await alignPage.locator('.move-modal').waitFor()
    await alignPage.keyboard.press('Shift+Tab')
    const moveShiftTabWrap = await alignPage.evaluate(() => ({
      ok: document.activeElement !== document.body && Boolean(document.activeElement?.closest('.move-modal')),
      tag: document.activeElement?.tagName ?? '',
      text: document.activeElement?.textContent?.trim() ?? '',
    }))
    check('MoveModal Shift+Tab from first focusable wraps inside dialog', Boolean(moveShiftTabWrap.ok), JSON.stringify(moveShiftTabWrap))
    await alignPage.keyboard.press('Escape')
    await alignPage.locator('.move-modal').waitFor({ state: 'detached' })
    const moveEscFocusReturn = await alignPage.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => r(document.activeElement?.getAttribute('aria-label') === 'Move to…'))
          )
        )
    )
    check('MoveModal Escape returns focus to row opener button', moveEscFocusReturn)

    await reportRow.hover()
    await reportRow.getByRole('button', { name: 'Move to…' }).click()
    await alignPage.locator('.move-modal').waitFor()
    const moveRovingInitial = await alignPage.evaluate(() => {
      const opts = [...document.querySelectorAll('.move-opt')]
      const zeroTabs = opts.filter((el) => el.getAttribute('tabindex') === '0')
      const active = document.activeElement
      return {
        ok:
          zeroTabs.length === 1 &&
          active === zeroTabs[0] &&
          opts.every((el) => el === zeroTabs[0] || el.getAttribute('tabindex') === '-1') &&
          active?.getAttribute('aria-disabled') !== 'true',
        zeroCount: zeroTabs.length,
        activeName: active?.querySelector('.move-name')?.textContent?.trim() ?? '',
      }
    })
    check('MoveModal initialFocus lands on single roving tabindex=0 enabled option', Boolean(moveRovingInitial.ok), JSON.stringify(moveRovingInitial))
    const moveInitial = await alignPage.evaluate(() => {
      const btn = document.querySelector('.move-new')
      const photosOpt = [...document.querySelectorAll('.move-opt')].find(
        (el) => el.querySelector('.move-name')?.textContent?.trim() === 'Photos'
      )
      return {
        btnText: btn?.textContent?.trim() ?? '',
        hasIcon: Boolean(btn?.querySelector('svg')),
        photosSr: photosOpt?.querySelector('.sr-only')?.textContent?.trim() ?? '',
      }
    })
    await alignPage.locator('.move-opt', { has: alignPage.locator('.move-name', { hasText: /^Photos$/ }) }).click()
    const moveNewPhotosLabel = (await alignPage.locator('.move-new').textContent())?.trim() ?? ''
    await alignPage.locator('.move-new').click()
    await alignPage.locator('#move-new-name').waitFor()
    const moveInlineOpen = await alignPage.evaluate(() => {
      const selected = document.querySelector('.move-opt.selected .move-name')?.textContent?.trim() ?? ''
      const label = document.querySelector('.move-new-field .form-field-label')?.textContent?.trim() ?? ''
      const addText = document.querySelector('.move-new-row button.btn:not(.icon-only)')?.textContent?.trim() ?? ''
      const cancelAria = document.querySelector('.move-new-row button.icon-only')?.getAttribute('aria-label') ?? ''
      return { selected, label, addText, cancelAria }
    })
    await auditPage(alignPage, 'MoveModal inline new folder 1280 dark')
    await alignPage.keyboard.press('Escape')
    await alignPage.locator('#move-new-name').waitFor({ state: 'detached' })
    const escClosedInlineOnly = await alignPage.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              r({
                modalOpen: Boolean(document.querySelector('.move-modal')),
                focusedMoveNew: document.activeElement?.classList.contains('move-new'),
              })
            )
          )
        )
    )
    await alignPage.locator('.move-new').click()
    await alignPage.locator('#move-new-name').waitFor()
    await alignPage.locator('.move-new-row button[aria-label="Cancel new folder"]').click()
    await alignPage.locator('#move-new-name').waitFor({ state: 'detached' })
    const cancelReturnedFocus = await alignPage.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => r(Boolean(document.activeElement?.classList.contains('move-new'))))
          )
        )
    )
    await alignPage.locator('.move-new').click()
    await alignPage.locator('#move-new-name').fill('2026')
    await alignPage.locator('.move-new-row').getByRole('button', { name: 'Add' }).click()
    await alignPage.locator('#move-new-name').waitFor({ state: 'detached' })
    const afterAddPending = await alignPage.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const sel = document.querySelector('.move-opt.selected')
              r({
                name: sel?.querySelector('.move-name')?.textContent?.trim() ?? '',
                note: sel?.querySelector('.move-note')?.textContent?.trim() ?? '',
                sr: sel?.querySelector('.sr-only')?.textContent?.trim() ?? '',
                focused: document.activeElement === sel,
              })
            })
          )
        )
    )
    await alignPage.locator('.move-opt', { has: alignPage.locator('.move-name', { hasText: /^Photos$/ }) }).click()
    await alignPage.locator('.move-new').click()
    await alignPage.locator('#move-new-name').fill('2026')
    const moveClashErr = (await alignPage.locator('#move-new-error').textContent())?.trim() ?? ''
    await alignPage.locator('.move-opt', { has: alignPage.locator('.move-name', { hasText: /^Contracts$/ }) }).click()
    const clashClearedOnSwitch = (await alignPage.locator('#move-new-error').count()) === 0
    await alignPage.keyboard.press('Escape')
    await alignPage.locator('#move-new-name').waitFor({ state: 'detached' })
    await alignPage.locator('.move-opt[tabindex="0"]').focus()
    await alignPage.keyboard.press('ArrowDown')
    const arrowDownState = await alignPage.evaluate(() => {
      const el = document.activeElement
      return {
        name: el?.querySelector('.move-name')?.textContent?.trim() ?? '',
        selected: el?.getAttribute('aria-selected') === 'true' && el?.classList.contains('selected'),
        tabIndex: el?.getAttribute('tabindex'),
      }
    })
    await alignPage.keyboard.press('End')
    const arrowEndName = await alignPage.evaluate(() => document.activeElement?.querySelector('.move-name')?.textContent?.trim() ?? '')
    await alignPage.keyboard.press('Home')
    const arrowHomeName = await alignPage.evaluate(() => document.activeElement?.querySelector('.move-name')?.textContent?.trim() ?? '')
    await alignPage.locator('.move-opt', { has: alignPage.locator('.move-name', { hasText: /^2026$/ }) }).click()
    await alignPage.locator('.move-modal button[type="submit"]').click()
    await alignPage.locator('.move-modal').waitFor({ state: 'detached' })
    await alignPage.locator('.toast-stack .toast-text').waitFor({ timeout: 10_000 })
    const moveToast = (await alignPage.locator('.toast-stack .toast-text').first().textContent())?.trim() ?? ''
    await dismissToasts(alignPage)
    check(
      'MoveModal inline new folder, Escape/Cancel focus, Add selection, clash clearing, roving Arrow selection, SR hierarchy, and unquoted toast',
      moveInitial.btnText === 'New folder in My drive' &&
        moveInitial.hasIcon &&
        !moveInitial.btnText.startsWith('+') &&
        moveInitial.photosSr === 'Photos, in My drive' &&
        moveNewPhotosLabel === 'New folder in “Photos”' &&
        moveInlineOpen.selected === 'Photos' &&
        moveInlineOpen.label === 'New folder in “Photos”' &&
        moveInlineOpen.addText === 'Add' &&
        moveInlineOpen.cancelAria === 'Cancel new folder' &&
        escClosedInlineOnly.modalOpen &&
        escClosedInlineOnly.focusedMoveNew &&
        cancelReturnedFocus &&
        afterAddPending.name === '2026' &&
        afterAddPending.note === 'New' &&
        afterAddPending.sr === '2026, in Photos, new' &&
        afterAddPending.focused &&
        moveClashErr === 'A folder named “2026” already exists in “Photos”.' &&
        clashClearedOnSwitch &&
        arrowDownState.name !== '' &&
        arrowDownState.selected &&
        arrowDownState.tabIndex === '0' &&
        arrowEndName !== arrowHomeName &&
        arrowHomeName === 'Contracts' &&
        moveToast === 'Moved quarterly-report-q3.pdf to 2026',
      JSON.stringify({
        moveInitial,
        moveNewPhotosLabel,
        moveInlineOpen,
        escClosedInlineOnly,
        cancelReturnedFocus,
        afterAddPending,
        moveClashErr,
        clashClearedOnSwitch,
        arrowDownState,
        arrowEndName,
        arrowHomeName,
        moveToast,
      })
    )

    await alignPage.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await alignPage.locator('table tbody tr', { hasText: 'budget-2027.txt' }).waitFor()
    await alignPage.getByRole('button', { name: 'Empty trash' }).click()
    await alignPage.locator('.ask-modal').waitFor()
    const emptyTrashDialog = await alignPage.evaluate(() => ({
      title: document.querySelector('.ask-modal h2')?.textContent?.trim() ?? '',
      body: document.querySelector('.ask-modal .ask-message')?.textContent?.trim() ?? '',
    }))
    const dangerSolidBtn = alignPage.locator('.ask-modal .btn.danger-solid')
    await dangerSolidBtn.hover()
    await alignPage.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const dangerHoverCheck = await alignPage.evaluate(() => {
      const btn = document.querySelector('.ask-modal .btn.danger-solid')
      if (!btn) return { ok: false, missing: true }
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--btn-danger-solid-bg-hover)'
      probe.style.color = 'var(--btn-bg-hover)'
      document.body.append(probe)
      const wantHover = getComputedStyle(probe).backgroundColor
      const grayHover = getComputedStyle(probe).color
      probe.remove()
      const bg = getComputedStyle(btn).backgroundColor
      const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(bg)
      const isRed = Boolean(m && Number(m[1]) > Number(m[2]) + 80 && Number(m[1]) > Number(m[3]) + 80)
      return { ok: bg === wantHover && bg !== grayHover && isRed, bg, wantHover, grayHover, isRed }
    })
    check('Solid red .btn.danger-solid:hover stays red (not gray)', Boolean(dangerHoverCheck.ok), JSON.stringify(dangerHoverCheck))
    await alignPage.mouse.move(0, 0)
    await alignPage.keyboard.press('Escape')
    await alignPage.locator('.ask-modal').waitFor({ state: 'detached' })
    const emptyTrashFocusReturn = await alignPage.evaluate(
      () => document.activeElement?.textContent?.trim() === 'Empty trash'
    )
    check(
      'Empty trash confirmation uses Empty trash? title, singular/plural copy, and restores focus on Escape',
      emptyTrashDialog.title === 'Empty trash?' &&
        emptyTrashDialog.body === 'The file in Trash will be permanently deleted from 0G Storage, and any share links to it will stop working.' &&
        emptyTrashFocusReturn,
      JSON.stringify({ emptyTrashDialog, emptyTrashFocusReturn })
    )

    await alignCtx.close()
  }
}
