// Offline checks of the keyboard focus and the layers over the page: where the focus goes when its
// control leaves, the place of the drive's actions in the Tab order at each width, the navigation
// drawer and the wallet picker as modal layers, the place and shape of the wallet picker, the room
// of a file name beside the assistant, no slide of the drawer on a change of width, and the corners
// of a page with an open menu. Called by test-layout-offline.mjs with its browser and its report.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { CORNER_RADII, badCorners } from './visual-system.mjs'

const NAME_ROOM_WIDTHS = [761, 781, 800, 801, 821, 841, 861, 881, 900, 921, 941, 961, 981, 1000, 1001, 1021, 1041, 1061, 1081, 1100]
const NAME_ROOM_LEAST = 16

const frame = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

// a short description of the focused element, for a report
const focusOf = (page) =>
  page.evaluate(() => {
    const a = document.activeElement
    if (!a || a === document.body) return { body: true }
    return {
      tag: a.tagName.toLowerCase(),
      cls: typeof a.className === 'string' ? a.className : '',
      place: a.hasAttribute('data-focus-place'),
      name: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40),
      fileId: a.getAttribute('data-file-id'),
      inDrawer: Boolean(a.closest('#places')),
    }
  })

// true when the focus reaches what `test` describes within 5 s
const focusReaches = (page, test, arg) =>
  page.waitForFunction(test, arg, { timeout: 5_000 }).then(
    () => true,
    () => false
  )

const onPlace = (name) => (n) => {
  const a = document.activeElement
  return Boolean(a?.hasAttribute('data-focus-place') && a.textContent.trim() === n)
}

export async function runFocusAndLayerChecks({ browser, server, check, watch, attachAssistantRoutes }) {
  const origin = new URL(server.url).origin

  const openDrive = async (viewport, { assistant = false, extraFiles = 0 } = {}) => {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true, extraFiles })
    const ctx = await browser.newContext({ viewport, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state)
    if (assistant) await attachAssistantRoutes(ctx, origin)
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
    return { ctx, page }
  }

  const press = async (page, locator, key = 'Enter') => {
    await locator.focus()
    await page.keyboard.press(key)
  }

  // 1. where the focus goes when its control leaves the page
  {
    const { ctx, page } = await openDrive({ width: 1280, height: 900 })

    const landmarks = await page.evaluate(() => {
      const navs = [...document.querySelectorAll('nav, [role="navigation"]')]
      return {
        navs: navs.map((n) => n.getAttribute('aria-label')),
        places: document.querySelector('#places')?.matches('nav') ?? false,
        asides: document.querySelectorAll('aside, [role="complementary"]').length,
        mains: document.querySelectorAll('main, [role="main"]').length,
        navInMain: Boolean(document.querySelector('main #places')),
      }
    })
    check(
      'Landmarks 1280: the sidebar is one navigation named Places, and main holds the content only',
      landmarks.navs.every(Boolean) && landmarks.navs.filter((n) => n === 'Places').length === 1 && landmarks.places && landmarks.asides === 0 && landmarks.mains === 1 && !landmarks.navInMain,
      JSON.stringify(landmarks)
    )
    const tables = await page.evaluate(() => [...document.querySelectorAll('.files-pane table')].map((t) => t.getAttribute('aria-label') ?? document.getElementById(t.getAttribute('aria-labelledby') ?? '')?.textContent ?? null))
    check('Tables 1280: the folders table and the files table have a name', tables.length === 2 && tables.every(Boolean), JSON.stringify(tables))

    await press(page, page.locator('.folder-open[data-folder-path="Contracts"]'))
    const rowOpens = await focusReaches(page, onPlace('Contracts'), 'Contracts')
    check('Focus: opening a folder from its row moves the focus to the name of the folder', rowOpens, JSON.stringify(await focusOf(page)))

    await press(page, page.locator('.action-bar button.crumb', { hasText: 'My drive' }))
    const crumbOpens = await focusReaches(page, onPlace('My drive'), 'My drive')
    check('Focus: opening a folder from a crumb moves the focus to the name of the folder', crumbOpens, JSON.stringify(await focusOf(page)))

    const box = page.locator('.file-table tbody tr input[data-file-id]').nth(1)
    const boxId = await box.getAttribute('data-file-id')
    await press(page, box, 'Space')
    await page.locator('.selection-bar').waitFor()
    await press(page, page.locator('.selection-bar').getByRole('button', { name: 'Clear selection' }))
    await page.locator('.selection-bar').waitFor({ state: 'detached' })
    const clearBack = await focusReaches(page, (id) => document.activeElement?.getAttribute('data-file-id') === id, boxId)
    check('Focus: Clear selection moves the focus to the checkbox that the user toggled last', clearBack, JSON.stringify(await focusOf(page)))

    await press(page, page.locator('.sidebar').getByRole('button', { name: /Activity/ }))
    const checkNow = page.locator('[data-guide="sync"]')
    await checkNow.waitFor()
    await press(page, checkNow)
    await page.locator('.toast-stack', { hasText: 'Your drive is up to date' }).waitFor({ timeout: 20_000 })
    const keepsFocus = await page.evaluate(() => {
      const a = document.activeElement
      return { ok: a?.getAttribute('data-guide') === 'sync' && !a.disabled, disabled: a?.disabled ?? null }
    })
    check('Focus: Check now keeps the focus while the drive checks and after it', keepsFocus.ok, JSON.stringify({ ...keepsFocus, focus: await focusOf(page) }))
    const checkedAt = (await page.locator('.action-bar .nav-place').textContent().catch(() => null))?.trim() ?? null
    check('Activity: the bar shows the time of the last check', /^Checked at \S/.test(checkedAt ?? ''), String(checkedAt))

    await press(page, page.locator('.sidebar').getByRole('button', { name: /Trash/ }))
    await onPlaceReady(page, 'Trash')
    const trashRows = await page.locator('.file-table tbody tr input[data-file-id]').count()
    await press(page, page.locator('.file-table tbody tr input[data-file-id]').first(), 'Space')
    await page.locator('.selection-bar').waitFor()
    await press(page, page.locator('.selection-bar').getByRole('button', { name: 'Restore' }))
    await page.locator('.selection-bar').waitFor({ state: 'detached', timeout: 20_000 })
    const restoreLands = await focusReaches(
      page,
      () => {
        const a = document.activeElement
        return Boolean(a && (a.matches('input[data-select-all]') || a.hasAttribute('data-focus-place')))
      },
      null
    )
    check(
      'Focus: Restore in Trash moves the focus to Select all, or to the name of the place when Trash is empty',
      trashRows > 0 && restoreLands,
      JSON.stringify({ trashRows, focus: await focusOf(page) })
    )

    // 2. the corners of a page with an open menu: on the scale, or nested in the curve of their box
    await press(page, page.locator('.sidebar').getByRole('button', { name: /My drive/ }).first())
    await page.locator('.sidebar .new-btn').click()
    await page.getByRole('menu').waitFor()
    const corners = await page.evaluate(badCorners, CORNER_RADII)
    check('Desktop 1280 open New menu: every corner is on the scale or nested in its box', Object.keys(corners).length === 0, JSON.stringify(corners))
    await page.keyboard.press('Escape')
    await ctx.close()
  }

  // 2b. the end of a selection in a long, scrolled list: the focus goes to the checkbox that the
  // user toggled last, or to Select all, and the list does not move
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
  ]) {
    const { ctx, page } = await openDrive({ width, height }, { extraFiles: 40 })
    const all = page.locator('.file-table thead input[data-select-all]')
    const scrolled = () =>
      page.evaluate(() => ({ pane: Math.round(document.querySelector('.workspace-pane')?.scrollTop ?? 0), page: Math.round(window.scrollY) }))
    const inView = (selector) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel)
        if (!el) return false
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        return Boolean(hit && (el.contains(hit) || hit.contains(el) || el.closest('label')?.contains(hit)))
      }, selector)
    const activate = async (locator, input, key) => {
      if (input === 'mouse') return locator.click()
      await locator.focus()
      await page.keyboard.press(key)
    }
    for (const how of ['all', 'row']) {
      for (const input of ['keyboard', 'mouse']) {
        const box = page.locator('.file-table tbody tr input[data-file-id]').nth(20)
        const fileId = await box.getAttribute('data-file-id')
        await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        const target = how === 'all' ? '.file-table thead input[data-select-all]' : `input[data-file-id="${fileId}"]`
        if (how === 'all') {
          // the user can only press Select all where it shows: on a phone the head scrolls away
          if (!(await inView(target))) await all.evaluate((el) => el.scrollIntoView({ block: 'nearest' }))
          await activate(all, input, 'Space')
        } else {
          await activate(box, input, 'Space')
        }
        await page.locator('.selection-bar').waitFor()
        const before = await scrolled()
        await activate(page.locator('.selection-bar').getByRole('button', { name: 'Clear selection' }), input, 'Enter')
        await page.locator('.selection-bar').waitFor({ state: 'detached' })
        const lands = await focusReaches(page, (sel) => Boolean(document.activeElement?.matches(sel)), target)
        const after = await scrolled()
        const seen = await inView(target)
        check(
          `${width} scrolled list, ${how === 'all' ? 'Select all' : 'one row'} by ${input}, then Clear selection: the focus goes to ${how === 'all' ? 'Select all' : 'that checkbox'} in view, and the list does not move`,
          lands && seen && before.pane === after.pane && before.page === after.page,
          JSON.stringify({ before, after, lands, seen, focus: await focusOf(page) })
        )
      }
    }

    const pickRow = async () => {
      const box = page.locator('.file-table tbody tr input[data-file-id]').nth(20)
      const fileId = await box.getAttribute('data-file-id')
      await box.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await activate(box, 'keyboard', 'Space')
      await page.locator('.selection-bar').waitFor()
      return fileId
    }

    // Apply in Add tag keeps the row: the focus goes back to its checkbox, and the list does not move
    {
      const fileId = await pickRow()
      const before = await scrolled()
      await activate(page.locator('.selection-bar').getByRole('button', { name: 'Add tag' }), 'keyboard', 'Enter')
      const modal = page.locator('.categorize-modal')
      await modal.waitFor()
      const combo = modal.locator('input[role="combobox"]')
      await combo.fill(`Width ${width}`)
      await modal.locator('.tag-opt-create').waitFor()
      await combo.press('Enter')
      await activate(modal.getByRole('button', { name: 'Apply' }), 'keyboard', 'Enter')
      await page.locator('.selection-bar').waitFor({ state: 'detached', timeout: 20_000 })
      const lands = await focusReaches(page, (id) => document.activeElement?.getAttribute('data-file-id') === id, fileId)
      const after = await scrolled()
      check(
        `${width} scrolled list, Apply in Add tag: the focus goes back to the toggled checkbox, and the list does not move`,
        lands && (await inView(`input[data-file-id="${fileId}"]`)) && before.pane === after.pane && before.page === after.page,
        JSON.stringify({ before, after, lands, focus: await focusOf(page) })
      )
    }

    // Move takes the toggled row to a folder: the focus goes to Select all, just into view
    {
      await pickRow()
      await activate(page.locator('.selection-bar').getByRole('button', { name: /^Move to(?! trash)/ }), 'keyboard', 'Enter')
      const modal = page.locator('.move-modal')
      await modal.waitFor()
      await modal.locator('[role="option"]', { hasText: 'Contracts' }).click()
      await activate(modal.locator('button[type="submit"]'), 'keyboard', 'Enter')
      await page.locator('.selection-bar').waitFor({ state: 'detached', timeout: 20_000 })
      const toAll = await focusReaches(page, () => Boolean(document.activeElement?.matches('input[data-select-all]')), null)
      check(
        `${width} scrolled list, Move of one row: the focus goes to Select all, in view`,
        toAll && (await inView('.file-table thead input[data-select-all]')),
        JSON.stringify({ toAll, focus: await focusOf(page) })
      )
    }

    // Move to trash takes the toggled row away: the focus goes to Select all, just into view
    await pickRow()
    await activate(page.locator('.selection-bar').getByRole('button', { name: 'Move to trash' }), 'keyboard', 'Enter')
    await page.locator('.selection-bar').waitFor({ state: 'detached', timeout: 20_000 })
    const toAll = await focusReaches(page, () => Boolean(document.activeElement?.matches('input[data-select-all]')), null)
    check(
      `${width} scrolled list, Move to trash of one row: the focus goes to Select all, in view`,
      toAll && (await inView('.file-table thead input[data-select-all]')),
      JSON.stringify({ toAll, focus: await focusOf(page) })
    )
    await ctx.close()
  }

  // 2c. a plain Tab through a long list never leaves the focused control under a floating part
  // (the selection bar, a message, the upload list): the list scrolls it clear of them
  for (const [width, height] of [
    [1280, 900],
    [390, 844],
  ]) {
    const floats = {
      'selection bar': async (page) => {
        await page.locator('.file-table tbody tr input[data-file-id]').first().focus()
        await page.keyboard.press('Space')
        await page.locator('.selection-bar').waitFor()
      },
      // the message stays while the pointer rests on it
      message: async (page) => {
        await page.locator('.file-table tbody tr input[data-file-id]').first().focus()
        await page.keyboard.press('Space')
        await page.locator('.selection-bar').getByRole('button', { name: 'Move to trash' }).click()
        const toast = page.locator('.toast-stack .toast').first()
        await toast.waitFor({ timeout: 20_000 })
        await toast.hover()
      },
      'upload list': async (page) => {
        await page.locator('.file-picker').setInputFiles([{ name: 'tab-check.txt', mimeType: 'text/plain', buffer: Buffer.from('Tab check.\n') }])
        await page.locator('.upload-drawer .q-state.s-done').waitFor({ timeout: 20_000 })
      },
    }
    for (const [what, show] of Object.entries(floats)) {
      const { ctx, page } = await openDrive({ width, height }, { extraFiles: 40 })
      await show(page)
      await frame(page)
      // start on the last row checkbox that shows fully above the floating parts
      const start = await page.evaluate(() => {
        const parts = [...document.querySelector('.dock-parts').children].filter((p) => p.offsetHeight > 0)
        const floatTop = Math.min(...parts.map((p) => p.getBoundingClientRect().top))
        const boxes = [...document.querySelectorAll('.file-table tbody input[data-file-id]')]
        const shown = boxes.filter((b) => {
          const r = b.getBoundingClientRect()
          return r.top >= 0 && r.bottom <= floatTop - 2
        })
        const last = shown[shown.length - 1]
        last?.focus({ preventScroll: true })
        return { floatTop: Math.round(floatTop), id: last?.getAttribute('data-file-id') ?? null }
      })
      const covered = []
      for (let i = 0; i < 12 && start.id; i++) {
        await page.keyboard.press('Tab')
        await frame(page)
        await frame(page)
        const seen = await page.evaluate(() => {
          const a = document.activeElement
          if (!a || a === document.body || a.closest('.bottom-dock')) return null
          const parts = [...document.querySelector('.dock-parts').children].filter((p) => p.offsetHeight > 0)
          const floatTop = Math.min(...parts.map((p) => p.getBoundingClientRect().top))
          const r = a.getBoundingClientRect()
          return { name: (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30), bottom: Math.round(r.bottom), floatTop: Math.round(floatTop) }
        })
        if (seen && seen.bottom > seen.floatTop) covered.push({ tab: i + 1, ...seen })
      }
      check(
        `${width} Tab through the list with the ${what} showing: no focused control lies under it`,
        Boolean(start.id) && covered.length === 0,
        JSON.stringify({ start, covered })
      )
      await ctx.close()
    }
  }

  // 2d. the drive's actions have one copy: in the bar above 760 px, after the list at 760 px and
  // below, so that Tab follows the screen. Across 760 px the focus stays on the same control in its
  // new place; New folder and Upload, which leave above 760 px, give it to New in the sidebar.
  {
    const lastInList = () =>
      page.evaluate(() => {
        const shown = [...document.querySelectorAll('.files-pane :is(a[href], button, input, select, [tabindex="0"])')].filter(
          (el) => el.getClientRects().length > 0 && !el.closest('[inert]') && !el.disabled
        )
        shown[shown.length - 1]?.focus()
        return shown.length
      })
    const tabLands = async (selector) => {
      await page.keyboard.press('Tab')
      return page.evaluate((sel) => Boolean(document.activeElement?.matches(sel)), selector)
    }
    const order = (selector) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel)
        const list = document.querySelector('.files-pane')
        if (!el || !list) return null
        return {
          inBar: Boolean(el.closest('.action-bar')),
          afterList: Boolean(list.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING),
          copies: document.querySelectorAll('.drive-actions').length,
        }
      }, selector)
    const goTrash = async (width) => {
      if (width <= 760) {
        await page.locator('.header .nav-toggle').click()
        await page.locator('#places.open').waitFor()
      }
      await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
      await onPlaceReady(page, 'Trash')
    }
    const { ctx, page } = await openDrive({ width: 1280, height: 900 })
    for (const width of [1280, 761, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await frame(page)
      const upload = await order('.drive-actions .upload-target')
      let tabToCluster = null
      if (width <= 760) {
        await lastInList()
        tabToCluster = await tabLands('.drive-actions [data-guide="new-folder"]')
      }
      const sideNew = await page.locator('.sidebar .new-btn').isVisible()
      check(
        width <= 760
          ? `Drive ${width}: New folder and Upload are one copy after the list, and Tab reaches them after the last row`
          : `Drive ${width}: New folder and Upload are not on the page, New in the sidebar holds them`,
        width <= 760 ? Boolean(upload && upload.copies === 1 && upload.afterList && !upload.inBar && tabToCluster) : upload === null && sideNew,
        JSON.stringify({ upload, tabToCluster, sideNew })
      )
    }

    // across 760 px with the focus on Upload: it goes to New in the sidebar
    await page.locator('.drive-actions .upload-target').focus()
    await page.setViewportSize({ width: 1280, height: 900 })
    const toNew = await focusReaches(page, () => Boolean(document.activeElement?.matches('.sidebar .new-btn')), null)
    check('Drive from 390 to 1280 px with the focus on Upload: the focus goes to New in the sidebar', toNew, JSON.stringify(await focusOf(page)))

    // Trash: Empty trash in the bar above 760 px, after the list at 760 px and below
    await goTrash(1280)
    for (const width of [1280, 761, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await frame(page)
      const empty = await order('.trash-actions .btn')
      let tabOk
      if (width <= 760) {
        await lastInList()
        tabOk = await tabLands('.trash-actions .btn')
      } else {
        await page.locator('.action-bar .crumb').last().evaluate((el) => {
          const all = [...document.querySelectorAll('.action-bar :is(button, a[href], [tabindex="0"])')].filter((b) => b.getClientRects().length)
          const before = all[all.findIndex((b) => b.closest('.trash-actions')) - 1]
          ;(before ?? el).focus()
        })
        tabOk = await tabLands('.trash-actions .btn')
      }
      check(
        `Trash ${width}: Empty trash is one copy ${width <= 760 ? 'after the list, and Tab reaches it after the last row' : 'in the bar, and Tab reaches it before the list'}`,
        Boolean(empty && empty.copies === 1 && (width <= 760 ? empty.afterList && !empty.inBar : empty.inBar && !empty.afterList) && tabOk),
        JSON.stringify({ empty, tabOk })
      )
    }
    for (const [from, to] of [
      [390, 1280],
      [1280, 390],
    ]) {
      await page.setViewportSize({ width: from, height: 844 })
      await frame(page)
      await page.locator('.trash-actions .btn').focus()
      await page.setViewportSize({ width: to, height: 844 })
      const stays = await focusReaches(
        page,
        (wide) => {
          const a = document.activeElement
          return Boolean(a?.matches('.trash-actions .btn') && Boolean(a.closest('.action-bar')) === wide)
        },
        to > 760
      )
      check(`Trash from ${from} to ${to} px with the focus on Empty trash: the focus stays on it in its new place`, stays, JSON.stringify(await focusOf(page)))
    }
    await ctx.close()
  }

  // 3. the phone: the search and the places in the drawer
  {
    const { ctx, page } = await openDrive({ width: 390, height: 844 })
    await press(page, page.locator('.header .search-open-btn'))
    await page.locator('.header .search-wrap input').waitFor()
    await focusReaches(page, () => document.activeElement?.matches('.header .search-wrap input'), null)
    await page.keyboard.press('Escape')
    const searchBack = await focusReaches(page, () => document.activeElement?.matches('.header .search-open-btn'), null)
    check('Phone 390 Focus: Escape in the search moves the focus to the search button', searchBack, JSON.stringify(await focusOf(page)))

    for (const name of ['Settings', 'My drive']) {
      await press(page, page.locator('.header .nav-toggle'))
      await page.locator('#places.open').waitFor()
      await press(page, page.locator('#places').getByRole('button', { name, exact: true }).first())
      const lands = await focusReaches(page, onPlace(name), name)
      check(`Phone 390 Focus: ${name} in the drawer moves the focus to the name of the place`, lands, JSON.stringify(await focusOf(page)))
    }
    await ctx.close()
  }

  // 4. the drawer is a modal layer wherever it lies over the page
  for (const width of [390, 800, 900]) {
    const phone = width === 390
    const { ctx, page } = await openDrive({ width, height: 844 }, { assistant: !phone })
    if (!phone) {
      await page.locator('.header .ask-btn').click()
      await page.locator('#assist-panel.open').waitFor()
    }
    const toggle = page.locator('.header .nav-toggle')
    await press(page, toggle)
    await page.locator('#places.open').waitFor()
    const opened = await page.evaluate(() => {
      const aside = document.querySelector('#places')
      return {
        role: aside.getAttribute('role'),
        modal: aside.getAttribute('aria-modal'),
        inside: aside.contains(document.activeElement),
        headerInert: Boolean(document.querySelector('.header')?.closest('[inert]')),
        listInert: Boolean(document.querySelector('.files-pane')?.closest('[inert]')),
      }
    })
    let left = 0
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press(i < 24 ? 'Tab' : 'Shift+Tab')
      if (!(await page.evaluate(() => document.querySelector('#places').contains(document.activeElement)))) left++
    }
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('#places.open'))
    const escBack = await focusReaches(page, () => document.activeElement?.matches('.header .nav-toggle'), null)
    await press(page, toggle)
    await page.locator('#places.open').waitFor()
    await press(page, page.locator('#places .nav-head button'))
    await page.waitForFunction(() => !document.querySelector('#places.open'))
    const closeBack = await focusReaches(page, () => document.activeElement?.matches('.header .nav-toggle'), null)
    const after = await page.evaluate(() => ({
      headerInert: Boolean(document.querySelector('.header')?.closest('[inert]')),
      drawerInert: Boolean(document.querySelector('#places')?.inert),
    }))
    check(
      `${width} drawer: a modal dialog that takes the focus, holds Tab, makes the page inert, and gives the focus back on Escape and on its close button`,
      opened.role === 'dialog' &&
        opened.modal === 'true' &&
        opened.inside &&
        opened.headerInert &&
        opened.listInert &&
        left === 0 &&
        escBack &&
        closeBack &&
        !after.headerInert &&
        after.drawerInert,
      JSON.stringify({ opened, left, escBack, closeBack, after })
    )
    await ctx.close()
  }

  // 5. the room of a file name from 761 to 1100 px, with the assistant open and closed
  {
    const { ctx, page } = await openDrive({ width: 1100, height: 860 }, { assistant: true })
    const measure = () =>
      page.evaluate(() => {
        const SAMPLE = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz'
        const rooms = []
        for (const name of document.querySelectorAll('.files-pane .folder-row .folder-name, .files-pane tr .fname-btn')) {
          if (!name.getClientRects().length) continue
          const kept = name.textContent
          name.textContent = SAMPLE
          rooms.push({ label: kept, chars: Math.floor(name.clientWidth / (name.scrollWidth / SAMPLE.length)) })
          name.textContent = kept
        }
        return rooms
      })
    for (const ask of [false, true]) {
      if (ask) {
        await page.locator('.header .ask-btn').click()
        await page.locator('#assist-panel.open').waitFor()
      }
      const short = []
      let measured = 0
      for (const width of NAME_ROOM_WIDTHS) {
        await page.setViewportSize({ width, height: 860 })
        await frame(page)
        const rooms = await measure()
        measured += rooms.length
        const least = Math.min(...rooms.map((r) => r.chars))
        if (!rooms.length || least < NAME_ROOM_LEAST) short.push({ width, least, rows: rooms.length })
      }
      check(
        `Name room 761 to 1100 px${ask ? ' with the assistant open' : ''}: every name shows at least ${NAME_ROOM_LEAST} characters`,
        short.length === 0 && measured > 0,
        JSON.stringify({ short, measured })
      )
    }
    await ctx.close()
  }

  // 6. the drawer slides on a press of the user, never on a change of window width
  {
    const { ctx, page } = await openDrive({ width: 900, height: 844 })
    const moving = () =>
      page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => a.effect?.target?.closest?.('.sidebar, .nav-backdrop'))
          .map((a) => a.transitionProperty ?? a.animationName)
      )
    const settle = () => page.waitForFunction(() => !document.getAnimations().some((a) => a.effect?.target?.closest?.('.sidebar, .nav-backdrop')))
    const seen = []
    for (const width of [700, 900, 700]) {
      await page.setViewportSize({ width, height: 844 })
      seen.push({ width, moving: await moving() })
    }
    await page.locator('.header .nav-toggle').click()
    await page.locator('#places.open').waitFor()
    const onPress = await moving()
    await settle()
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('#places.open'))
    await settle()
    for (const width of [900, 700]) {
      await page.setViewportSize({ width, height: 844 })
      seen.push({ width, moving: await moving() })
    }
    check(
      'Drawer across 760 px: no animation on a change of width, a slide on the press that opens it',
      seen.every((s) => s.moving.length === 0) && onPress.includes('transform'),
      JSON.stringify({ seen, onPress })
    )
    await ctx.close()
  }

  // 7. the wallet picker: in-place step card on the Start screen (with Back and Escape returning
  // focus to Get started), and modal fallback inside the signed-in Drive (with tabIndex=-1 dialog
  // focus, Tab trap, zero autoFocus on MetaMask, and Escape restoring focus)
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: true })
    await page.addInitScript(() => localStorage.setItem('0gdrive:smart-search', 'off'))
    await page.goto(server.url)
    const cta = page.locator('.welcome-cta')
    await cta.waitFor()
    await press(page, cta)
    const picker = page.locator('.start-stage .wallet-picker')
    await picker.waitFor()
    const opened = await page.evaluate(() => {
      const d = document.querySelector('.start-stage .wallet-picker')
      return {
        inStage: Boolean(d?.closest('.main.start-stage')),
        backdropCount: document.querySelectorAll('.modal-backdrop').length,
        welcomeCount: document.querySelectorAll('.welcome.start-card').length,
        hasBack: Boolean(d?.querySelector('.step-back button')),
        optionFocused: Boolean(document.activeElement?.closest('.wallet-option')),
        titleFocused: document.activeElement?.id === 'wallet-picker-title',
        wallets: [...(d?.querySelectorAll('.wallet-name') ?? [])].map((n) => n.textContent),
      }
    })
    await page.keyboard.press('Tab')
    const afterTab = await page.evaluate(() => ({
      isOption: Boolean(document.activeElement?.classList.contains('wallet-option')),
      text: document.activeElement?.querySelector('.wallet-name')?.textContent ?? null,
    }))
    await page.keyboard.press('Escape')
    await picker.waitFor({ state: 'detached' })
    const escBack = await focusReaches(page, () => document.activeElement?.matches('.welcome-cta'), null)
    await press(page, cta)
    await picker.waitFor()
    await page.locator('.wallet-picker .step-back button').click()
    await picker.waitFor({ state: 'detached' })
    const clickBack = await page.locator('.welcome.start-card').isVisible()
    check(
      'Wallet picker (Start screen): replaces start card in place inside .start-stage with Back, zero modal backdrop, no auto-focused option, Tab -> MetaMask, Back/Escape -> Start',
      opened.inStage &&
        opened.backdropCount === 0 &&
        opened.welcomeCount === 0 &&
        opened.hasBack &&
        !opened.optionFocused &&
        opened.titleFocused &&
        opened.wallets.length === 4 &&
        afterTab.isOption &&
        afterTab.text === 'MetaMask' &&
        escBack &&
        clickBack,
      JSON.stringify({ opened, afterTab, escBack, clickBack, focus: await focusOf(page) })
    )
    await ctx.close()
  }

  // 7b. Wallet picker modal fallback inside signed-in Drive (Settings -> Switch wallet)
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: true })
    await page.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'io.metamask')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await page.goto(server.url)
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    const switchBtn = page.getByRole('button', { name: 'Switch wallet or account' })
    await switchBtn.waitFor()
    await press(page, switchBtn)
    const modalPicker = page.locator('.modal-backdrop .wallet-picker')
    await modalPicker.waitFor()
    const modalOpened = await page.evaluate(() => {
      const d = document.querySelector('.modal-backdrop .wallet-picker')
      return {
        role: d?.getAttribute('role'),
        modal: d?.getAttribute('aria-modal'),
        tabIndex: d?.getAttribute('tabindex'),
        dialogFocused: document.activeElement === d,
        optionFocused: Boolean(document.activeElement?.closest('.wallet-option')),
      }
    })
    let left = 0
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press(i < 8 ? 'Tab' : 'Shift+Tab')
      if (!(await page.evaluate(() => Boolean(document.querySelector('.modal-backdrop .wallet-picker')?.contains(document.activeElement))))) left++
    }
    await page.keyboard.press('Escape')
    await modalPicker.waitFor({ state: 'detached' })
    const backToSwitch = await focusReaches(page, () => document.activeElement?.getAttribute('aria-label') === 'Switch wallet or account' || document.activeElement?.textContent?.trim() === 'Switch', null)
    check(
      'Wallet picker (Drive Settings modal fallback): role=dialog tabIndex=-1 focuses container (not MetaMask), traps Tab, and restores focus on Escape',
      modalOpened.role === 'dialog' &&
        modalOpened.modal === 'true' &&
        modalOpened.tabIndex === '-1' &&
        modalOpened.dialogFocused &&
        !modalOpened.optionFocused &&
        left === 0 &&
        backToSwitch,
      JSON.stringify({ modalOpened, left, backToSwitch, focus: await focusOf(page) })
    )
    await ctx.close()
  }

  // 8. the place and shape of the in-place wallet picker: the rules of a step card with Back,
  // and on a phone the insets of the start card
  for (const theme of ['dark', 'light']) {
    for (const [width, height] of [
      [390, 844],
      [1280, 900],
    ]) {
      const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme })
      const page = await ctx.newPage()
      watch(page)
      await attachOfflineHarness(ctx, page, ethers.Wallet.createRandom(), new OfflineState(), { walletPicker: true })
      await page.addInitScript((t) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:theme', t)
      }, theme)
      await page.goto(server.url)
      await page.locator('.welcome-cta').waitFor()
      const box = (sel) =>
        page.evaluate((s) => {
          const el = document.querySelector(s)
          const r = el.getBoundingClientRect()
          const cs = getComputedStyle(el)
          return {
            width: Math.round(r.width),
            left: Math.round(r.left),
            right: Math.round(innerWidth - r.right),
            bottom: Math.round(innerHeight - r.bottom),
            radii: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius],
            border: `${cs.borderBottomWidth} ${cs.borderBottomStyle} ${cs.borderBottomColor}`,
            padding: cs.padding,
          }
        }, sel)
      const card = await box('.start-card.welcome')
      await page.locator('.welcome-cta').click()
      await page.locator('.start-stage .wallet-picker').waitFor()
      const picker = await box('.start-stage .wallet-picker')
      const step = await page.evaluate(() => {
        const probe = document.createElement('div')
        probe.className = 'step-card'
        probe.style.visibility = 'hidden'
        const back = document.createElement('p')
        back.className = 'step-back'
        probe.append(back)
        document.querySelector('.start-stage').append(probe)
        const cs = getComputedStyle(probe)
        const out = {
          padding: cs.padding,
          width: Math.round(parseFloat(cs.getPropertyValue('--step-card-width'))),
          backdropCount: document.querySelectorAll('.modal-backdrop').length,
          welcomeCount: document.querySelectorAll('.welcome.start-card').length,
        }
        probe.remove()
        return out
      })
      const roundAll = picker.radii.every((r) => r === card.radii[0])
      const trayCorners =
        JSON.stringify(picker.radii) === JSON.stringify(['24px', '24px', '0px', '0px']) &&
        JSON.stringify(card.radii) === JSON.stringify(['24px', '24px', '0px', '0px'])
      const ok =
        step.backdropCount === 0 &&
        step.welcomeCount === 0 &&
        (width <= 760
          ? picker.left === 0 &&
            picker.right === 0 &&
            picker.bottom === 0 &&
            picker.left === card.left &&
            picker.right === card.right &&
            picker.bottom === card.bottom &&
            trayCorners &&
            picker.border === card.border &&
            picker.padding === step.padding
          : picker.width === step.width && roundAll && picker.border === card.border && picker.padding === step.padding)
      check(
        `Wallet picker ${width} ${theme}: replaces start card in place with ${width <= 760 ? 'flush bottom tray geometry matching the start card' : 'the width of a step card'}, its radius, its border and step-card padding`,
        ok,
        JSON.stringify({ card, picker, step })
      )
      await ctx.close()
    }
  }
}

async function onPlaceReady(page, name) {
  await page.locator('.action-bar .crumb[aria-current="page"]', { hasText: name }).waitFor({ timeout: 10_000 })
}
