// Pane geometry, visible scrollbar measurements, main workspace layout contract,
// breadcrumb folding and overflow menu, outer edges, floating chrome clearance,
// folder tree double-click, and unified menu shape & contrast checks.

import { resolve } from 'node:path'
import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, launchOfflineBrowser, seedDriveInState } from './offline-harness.mjs'
import { contrast, dismissToasts, readMenuShape, settleAnimations } from './layout-audit-helpers.mjs'

export async function runPanesAndScrollChecks({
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
  shotDir,
  saveShots,
  menuShapes,
}) {
  const SHOT_DIR = shotDir
  const SAVE_SHOTS = saveShots

  {
    // Headless Chromium hides scrollbars by default, so they take no room. This block paints
    // them, to measure the sidebar while its scroll area shows a scrollbar.
    const barBrowser = await launchOfflineBrowser(new URL(server.url).origin, { ignoreDefaultArgs: ['--hide-scrollbars'] })
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })
    const barCtx = await barBrowser.newContext({ viewport: { width: 1280, height: 420 }, colorScheme: 'dark' })
    const barPage = await barCtx.newPage()
    barPage.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    barPage.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(barCtx, barPage, wallet, state)
    await barPage.addInitScript(
      ({ addr, key }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex }
    )
    await barPage.goto(server.url)
    await barPage.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    await dismissToasts(barPage)

    const readSidebar = (end) =>
      barPage.evaluate(async (end) => {
        const side = document.querySelector('.sidebar')
        const area = side?.querySelector('.nav-scroll')
        if (!side || !area) return { ok: false, missing: true }
        area.scrollTop = end === 'bottom' ? area.scrollHeight : 0
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
        const s = side.getBoundingClientRect()
        const a = area.getBoundingClientRect()
        const innerLeft = s.left + side.clientLeft
        const innerRight = innerLeft + side.clientWidth
        const gutter = area.offsetWidth - area.clientWidth
        const gutterStart = a.right - gutter
        const navItem = (name) =>
          [...side.querySelectorAll('.nav-item')].find((el) => el.querySelector('span')?.textContent?.trim() === name)
        const pills = {
          New: side.querySelector('.new-btn'),
          'My drive': navItem('My drive'),
          Tags: navItem('Tags'),
          Trash: navItem('Trash'),
          Activity: navItem('Activity'),
          Settings: navItem('Settings'),
        }
        // each entry: [from the left edge of the sidebar column, to its right edge]. An entry in the
        // scroll area gets narrower by the scrollbar while one shows. New and Settings keep their width.
        const gaps = {}
        let gapsOk = true
        let toThumb = null
        for (const [name, el] of Object.entries(pills)) {
          if (!el) return { ok: false, missing: name }
          const r = el.getBoundingClientRect()
          const left = r.left - innerLeft
          const right = innerRight - r.right
          gaps[name] = [Math.round(left * 10) / 10, Math.round(right * 10) / 10]
          const narrower = area.contains(el) ? gutter : 0
          if (Math.abs(left) > 0.5 || Math.abs(right - narrower) > 0.5) gapsOk = false
          if (area.contains(el)) toThumb = Math.round((gutterStart - r.right) * 10) / 10
        }
        const cardLeft = document.querySelector('.content').getBoundingClientRect().left
        const rows = [...area.querySelectorAll('.folder-tree .tree-row')]
        const sub = rows.find((el) => !el.classList.contains('tree-depth-0')) ?? rows[0]
        const subR = sub?.getBoundingClientRect()
        const pillR = pills['My drive'].getBoundingClientRect()
        const inView = (el) => {
          const r = el.getBoundingClientRect()
          return r.top >= s.top && r.bottom <= s.bottom && r.top >= 0 && r.bottom <= innerHeight
        }
        return {
          ok: true,
          scrolls: area.scrollHeight > area.clientHeight + 1,
          scrollTop: Math.round(area.scrollTop),
          atEnd: end !== 'bottom' || area.scrollTop + area.clientHeight >= area.scrollHeight - 1,
          sideFixed: side.scrollHeight <= side.clientHeight + 1,
          pageFixed: document.documentElement.scrollHeight <= innerHeight + 1,
          gutter,
          toThumb,
          sideW: side.clientWidth,
          thumbToCard: Math.round((cardLeft - (a.right - 2)) * 10) / 10,
          newInView: inView(pills.New),
          settingsInView: inView(pills.Settings),
          newTop: Math.round(pills.New.getBoundingClientRect().top),
          settingsTop: Math.round(pills.Settings.getBoundingClientRect().top),
          gaps,
          gapsOk,
          sub: sub?.className ?? null,
          subIndented: Boolean(subR) && subR.left > pillR.left + 8,
          subSameEnd: Boolean(subR) && Math.abs(subR.right - pillR.right) <= 0.5,
          noSideways: area.scrollWidth <= area.clientWidth,
        }
      }, end)
    const sidebarCase = async (theme) => {
      const sideShot = (name) =>
        SAVE_SHOTS ? barPage.locator('.sidebar').screenshot({ path: resolve(SHOT_DIR, `sidebar-1280x420-${theme}-${name}.png`) }) : null
      await barPage.setViewportSize({ width: 1280, height: 420 })
      const top = await readSidebar('top')
      await sideShot('top')
      const bottom = await readSidebar('bottom')
      await sideShot('bottom')
      check(
        `Desktop 1280 x 420 (${theme}): only the places and the tree scroll, New and Settings stay in view`,
        top.ok &&
          bottom.ok &&
          top.scrolls &&
          bottom.scrollTop > 0 &&
          bottom.atEnd &&
          top.sideFixed &&
          bottom.sideFixed &&
          top.pageFixed &&
          top.newInView &&
          top.settingsInView &&
          bottom.newInView &&
          bottom.settingsInView &&
          top.newTop === bottom.newTop &&
          top.settingsTop === bottom.settingsTop &&
          top.noSideways,
        JSON.stringify({ top, bottom })
      )
      check(
        `Desktop 1280 x 420 (${theme}): with the 8 px shared scrollbar (a 6 px thumb, 2 px from its edge) in the gap to the card, its thumb is 13 px from the entries and 13 px from the card, the entries in the scroll area get 8 px narrower, New and Settings keep the column width, subfolders indented to the same right edge`,
        top.gapsOk && bottom.gapsOk && top.gutter === 8 && top.toThumb === 13 && top.thumbToCard === 13 && top.subIndented && top.subSameEnd,
        JSON.stringify({ gaps: top.gaps, bottomGaps: bottom.gaps, gutter: top.gutter, toThumb: top.toThumb, thumbToCard: top.thumbToCard, sub: top.sub, subIndented: top.subIndented, subSameEnd: top.subSameEnd })
      )
      await barPage.setViewportSize({ width: 1280, height: 900 })
      const tall = await readSidebar('top')
      check(
        `Desktop 1280 x 900 (${theme}): without a scrollbar, every top-level entry spans the 214 px sidebar column and subfolders end at the same right edge`,
        tall.ok && !tall.scrolls && tall.gutter === 0 && tall.sideW === 214 && tall.sideFixed && tall.gapsOk && tall.subIndented && tall.subSameEnd,
        JSON.stringify(tall)
      )
    }
    await sidebarCase('dark')
    await barPage.locator('.header .theme-switch').click()
    await barPage.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    await sidebarCase('light')

    await barPage.setViewportSize({ width: 1280, height: 420 })
    await readSidebar('top')
    const readNavFocus = () =>
      barPage.evaluate(() => {
        const el = document.activeElement
        const area = document.querySelector('.sidebar .nav-scroll')
        if (!el || !area || !area.contains(el)) return { ok: false, active: el?.className ?? null }
        const cs = getComputedStyle(el)
        const grow = Number.parseFloat(cs.outlineOffset) + Number.parseFloat(cs.outlineWidth)
        const r = el.getBoundingClientRect()
        const a = area.getBoundingClientRect()
        const clipLeft = a.left + area.clientLeft
        const clipRight = clipLeft + area.clientWidth
        return {
          ok: true,
          cls: el.className,
          visible: el.matches(':focus-visible') && cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) > 0,
          inside: r.left - grow >= clipLeft - 0.5 && r.right + grow <= clipRight + 0.5,
        }
      })
    await barPage.locator('.sidebar .new-btn').focus()
    await barPage.keyboard.press('Tab')
    const driveFocus = await readNavFocus()
    await barPage.keyboard.press('Tab')
    await barPage.keyboard.press('Tab')
    const treeFocus = await readNavFocus()
    check(
      'Desktop 1280 x 420: focus rings of My drive and a tree row stay inside the sidebar scroll area',
      driveFocus.ok && driveFocus.visible && driveFocus.inside && treeFocus.ok && treeFocus.visible && treeFocus.inside,
      JSON.stringify({ driveFocus, treeFocus })
    )

    // the file pane on the card: its scrollbar stands in the card's right padding, the thumb 2 px
    // from the card's line. The rows end 16 px before the scrollbar, and at the switch without one.
    const readPaneEdge = () =>
      barPage.evaluate(() => {
        const pane = document.querySelector('.workspace-pane')
        const card = document.querySelector('.content')
        const toggle = document.querySelector('.action-bar .layout-toggle')?.getBoundingClientRect()
        const row = document.querySelector('.file-table tbody tr')?.getBoundingClientRect()
        if (!pane || !card || !toggle || !row) return { ok: false, missing: true }
        const cr = card.getBoundingClientRect()
        const cardPad = Number.parseFloat(getComputedStyle(card).paddingRight)
        const px = (value) => {
          const probe = document.createElement('div')
          probe.style.width = value
          pane.append(probe)
          const w = probe.getBoundingClientRect().width
          probe.remove()
          return w
        }
        const rule = (part) =>
          [...document.styleSheets]
            .flatMap((sh) => [...sh.cssRules])
            .flatMap((r) => (r.cssRules ? [r, ...r.cssRules] : [r]))
            .find(
              (r) =>
                r.selectorText?.startsWith(':where(html:has(.app, .boot-splash), .app, .app *, .boot-splash, .boot-splash *)::') &&
                r.selectorText.endsWith(part)
            )
        const thumbW = px('var(--scroll-thumb-size)')
        return {
          ok: true,
          scrolls: pane.scrollHeight > pane.clientHeight + 1,
          bar: pane.offsetWidth - pane.clientWidth,
          cardPad,
          paneRight: pane.getBoundingClientRect().right,
          cardInnerRight: cr.right - card.clientLeft,
          toggleRight: toggle.right,
          rowRight: row.right,
          thumbW,
          thumbInset: px('var(--scroll-end)'),
          tipX: px('var(--scroll-thumb-radius)'),
          tipY: px('var(--scroll-thumb-radius)'),
          shared: getComputedStyle(pane).scrollbarWidth === 'auto' && !!rule('::-webkit-scrollbar-thumb'),
          noButtons: rule('::-webkit-scrollbar-button')?.style.display === 'none',
          noTrack: (() => {
            const probe = document.createElement('div')
            probe.style.background = 'var(--scroll-track)'
            pane.append(probe)
            const bg = getComputedStyle(probe).backgroundColor
            probe.remove()
            return bg === 'rgba(0, 0, 0, 0)' && rule('::-webkit-scrollbar-track')?.style.background === 'var(--scroll-track)'
          })(),
        }
      })
    await barPage.setViewportSize({ width: 1280, height: 420 })
    const paneScrolling = await readPaneEdge()
    await barPage.setViewportSize({ width: 1280, height: 900 })
    const paneStill = await readPaneEdge()
    const near = (a, b) => Math.abs(a - b) <= 0.5
    check(
      'Desktop 1280: the card has 16 px padding, the file pane scrollbar is 8 px (a 6 px thumb 2 px from the card line) in that padding, the rows end 16 px before it, and without a scrollbar the rows end at the List/Grid switch',
      paneScrolling.ok &&
        paneScrolling.scrolls &&
        paneScrolling.cardPad === 16 &&
        paneScrolling.bar === 8 &&
        paneScrolling.thumbW === 6 &&
        paneScrolling.thumbInset === 2 &&
        near(paneScrolling.paneRight, paneScrolling.cardInnerRight) &&
        near(paneScrolling.toggleRight, paneScrolling.cardInnerRight - 16) &&
        near(paneScrolling.rowRight, paneScrolling.paneRight - 8 - 16) &&
        paneStill.ok &&
        !paneStill.scrolls &&
        paneStill.bar === 0 &&
        near(paneStill.rowRight, paneStill.toggleRight) &&
        near(paneStill.paneRight, paneStill.cardInnerRight),
      JSON.stringify({ paneScrolling, paneStill })
    )
    check(
      'The pane uses the shared scrollbar rule: a thumb with fully round tips, no track, no arrow buttons',
      paneScrolling.shared && paneScrolling.noButtons && paneScrolling.noTrack && near(paneScrolling.tipX * 2, paneScrolling.thumbW) && near(paneScrolling.tipY * 2, paneScrolling.thumbW),
      JSON.stringify(paneScrolling)
    )

    // the page scrollbar of a phone is the shared one: a 6 px thumb 2 px from the edge, no gap
    await barPage.setViewportSize({ width: 320, height: 600 })
    await barPage.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const phoneBar = await barPage.evaluate(() => ({
      shared: getComputedStyle(document.documentElement).scrollbarWidth === 'auto',
      scrolls: document.documentElement.scrollHeight > innerHeight,
      bar: innerWidth - document.documentElement.clientWidth,
    }))
    check(
      'Phone 320: the page scrollbar is the shared 8 px one (a 6 px thumb, 2 px from the edge), without arrow buttons',
      phoneBar.shared && phoneBar.scrolls && phoneBar.bar === 8,
      JSON.stringify(phoneBar)
    )

    // every scrolling area of the drive uses the one rule: no area sets its own scrollbar-width, and
    // each scrollbar is its gap to the thumb, the 6 px thumb and 2 px to the edge
    const areaWidths = await barPage.evaluate(() => {
      const offenders = [...document.querySelectorAll('.app, .app *')]
        .filter((el) => !['auto', 'none'].includes(getComputedStyle(el).scrollbarWidth))
        .map((el) => el.className)
      const width = (cls, gap) => {
        const host = document.createElement('div')
        host.className = cls
        host.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:60px;max-height:60px;overflow-y:scroll;visibility:hidden'
        host.append(Object.assign(document.createElement('div'), { style: 'height:400px' }))
        document.querySelector('.app').append(host)
        const w = host.offsetWidth - host.clientWidth - Number.parseFloat(getComputedStyle(host).borderLeftWidth) - Number.parseFloat(getComputedStyle(host).borderRightWidth)
        host.remove()
        return { cls, w, want: gap + 6 + 2 }
      }
      return { offenders, areas: [width('workspace-pane', 0), width('tag-list', 8), width('move-list', 4), width('upload-drawer-rows', 0)] }
    })
    check(
      'Every scrolling area uses the shared scrollbar: no own scrollbar-width, and each width is its gap plus the 6 px thumb plus 2 px (Add tag 16, Move 12, others 8)',
      areaWidths.offenders.length === 0 && areaWidths.areas.every((a) => a.w === a.want),
      JSON.stringify(areaWidths)
    )

    await barCtx.close()
    await barBrowser.close()
  }

  {
    // the main design: the sidebar on the page, the files on a card, the shared hover, the primary
    // icon stroke, the search line, Settings and Activity on the card, the upload list's corner,
    // the floating assistant and the menu button
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: false })
    const mainCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
    const page = await mainCtx.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(mainCtx, page, wallet, state)
    await attachAssistantRoutes(mainCtx, new URL(server.url).origin)
    const heldUploads = []
    let holdUploads = false
    await mainCtx.route(/\/v1\/uploads\/[^/]+\/complete$/, async (route) => {
      if (holdUploads) await new Promise((r) => heldUploads.push(r))
      await route.fallback()
    })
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
    await dismissToasts(page)
    // waits up to 5 s until the finite, time-driven animations and transitions of the measured part
    // end, then two frames. A scroll-driven animation, such as the fade under the table head, never ends.
    const settle = async (target) => {
      if (target) {
        await page.waitForFunction(
          (el) =>
            el
              .getAnimations({ subtree: true })
              .every(
                (a) => a.timeline !== document.timeline || a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity
              ),
          await target.elementHandle(),
          { timeout: 5_000, polling: 'raf' }
        )
      }
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    }
    const near = (a, b) => Math.abs(a - b) <= 0.5
    const place = (name) => page.locator('.sidebar').getByRole('button', { name, exact: true }).click()

    const widths = await page.evaluate(() => {
      const side = document.querySelector('.sidebar').getBoundingClientRect()
      const card = document.querySelector('.content')
      const cr = card.getBoundingClientRect()
      const cs = getComputedStyle(card)
      const sideCs = getComputedStyle(document.querySelector('.sidebar'))
      return {
        side: side.width,
        card: cr.width,
        page: cr.right - side.left,
        pad: ['Top', 'Right', 'Bottom', 'Left'].map((e) => Number.parseFloat(cs[`padding${e}`])),
        cardLine: cs.borderTopWidth,
        cardBg: cs.backgroundColor,
        sideBg: sideCs.backgroundColor,
        sideLine: sideCs.borderTopWidth,
      }
    })
    check(
      'Desktop 1280: the sidebar is 214 px on the page without a card, the files card is 984 px with 16 px padding on all sides, and the page is 1222 px',
      near(widths.side, 214) &&
        near(widths.card, 984) &&
        near(widths.page, 1222) &&
        widths.pad.every((p) => p === 16) &&
        widths.cardLine === '1px' &&
        widths.cardBg !== 'rgba(0, 0, 0, 0)' &&
        widths.sideBg === 'rgba(0, 0, 0, 0)' &&
        widths.sideLine === '0px',
      JSON.stringify(widths)
    )

    const hoverBg = async (locator) => {
      await locator.hover()
      await settle(locator)
      const bg = await locator.evaluate((el) => getComputedStyle(el).backgroundColor)
      await page.mouse.move(1, 790)
      await settle(locator)
      return bg
    }
    const sideHover = await hoverBg(page.locator('.sidebar').getByRole('button', { name: 'Trash', exact: true }))
    const headerHover = await hoverBg(page.locator('.header .btn.ghost').first())
    check(
      'Desktop 1280: a hovered sidebar entry has the same background as a hovered header button',
      sideHover === headerHover && sideHover !== 'rgba(0, 0, 0, 0)',
      JSON.stringify({ sideHover, headerHover })
    )

    const strokes = await page.evaluate(() =>
      [...document.querySelectorAll(':is(.btn.primary, .new-btn) .ico')].map((el) => getComputedStyle(el).strokeWidth)
    )
    check(
      'The icons on primary buttons, such as the + in New, have a 2.4 stroke',
      strokes.length > 0 && strokes.every((w) => w === '2.4px' || w === '2.4'),
      JSON.stringify(strokes)
    )

    const searchLine = await page.evaluate(() => {
      const box = document.querySelector('.header .searchbox')
      const probe = document.createElement('div')
      probe.style.borderTop = '1px solid var(--border-soft)'
      document.body.append(probe)
      const soft = getComputedStyle(probe).borderTopColor
      probe.remove()
      return { line: box ? getComputedStyle(box).borderTopColor : null, soft }
    })
    check(
      'The header search box at rest has the soft line (--border-soft)',
      searchLine.line === searchLine.soft,
      JSON.stringify(searchLine)
    )

    await place('Settings')
    await page.locator('.settings-view .list-section').first().waitFor()
    const settings = await page.evaluate(() => {
      const card = document.querySelector('.content')
      const cr = card.getBoundingClientRect()
      const innerLeft = cr.left + card.clientLeft + 16
      const innerRight = cr.right - card.clientLeft - 16
      const section = document.querySelector('.settings-view .list-section')
      const sr = section.getBoundingClientRect()
      const scs = getComputedStyle(section)
      const btn = section.querySelector('.row-icon-btn .btn')?.getBoundingClientRect()
      const end = sr.right - Number.parseFloat(scs.borderRightWidth) - Number.parseFloat(scs.paddingRight)
      return { left: sr.left - innerLeft, right: innerRight - sr.right, btnToEnd: btn ? end - btn.right : null }
    })
    check(
      'Desktop 1280: Settings sections take the full inner width of the card and the row buttons stand at their right edge',
      Math.abs(settings.left) <= 0.5 && (near(settings.right, 0) || near(settings.right, 8)) && settings.btnToEnd !== null && Math.abs(settings.btnToEnd) <= 0.5,
      JSON.stringify(settings)
    )

    await place('My drive')
    await page.locator('.file-table tbody tr', { hasText: 'notes.md' }).locator('.row-more-btn .more-btn').click()
    await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
    await page.locator('.toast-stack .toast').first().waitFor()
    await dismissToasts(page)
    await place('Activity')
    await page.locator('.activity-entry').first().waitFor()
    const readActivity = () =>
      page.evaluate(() => {
        const entry = document.querySelector('.activity-entry')
        const er = entry.getBoundingClientRect()
        const badge = entry.querySelector('.activity-badge').getBoundingClientRect()
        const text = entry.querySelector('.activity-text').getBoundingClientRect()
        const time = entry.querySelector('time').getBoundingClientRect()
        return {
          head: document.querySelector('.activity-day h2.activity-head')?.textContent?.trim(),
          badgeIn: badge.left - er.left,
          textAfterBadge: text.left > badge.right,
          timeEnd: er.right - time.right,
          timeW: time.width,
          timeBelow: time.top >= text.top + 1 && Math.abs(time.left - text.left) <= 0.5,
          sameRow: Math.abs(time.top + time.height / 2 - (er.top + er.height / 2)) <= 1,
        }
      })
    const activityWide = await readActivity()
    await page.setViewportSize({ width: 390, height: 800 })
    await settle()
    const activityPhone = await readActivity()
    await page.setViewportSize({ width: 1280, height: 800 })
    check(
      'Activity: entries under a Today heading, the badge 16 px inside the row, the sentence after it, the time in an 80 px right column 16 px from the end, and on a phone the time under the sentence',
      activityWide.head === 'Today' &&
        near(activityWide.badgeIn, 16) &&
        activityWide.textAfterBadge &&
        near(activityWide.timeEnd, 16) &&
        near(activityWide.timeW, 80) &&
        activityWide.sameRow &&
        near(activityPhone.badgeIn, 16) &&
        activityPhone.timeBelow,
      JSON.stringify({ activityWide, activityPhone })
    )

    await place('My drive')
    const cardRect = () => page.locator('.content').evaluate((el) => el.getBoundingClientRect().toJSON())
    const openAsk = async () => {
      await page.locator('.header .ask-btn').click()
      await page.locator('#assist-panel.open').waitFor()
      await settle(page.locator('#assist-panel'))
    }
    const closeAsk = async () => {
      await page.locator('.header .ask-btn').click()
      await page.locator('#assist-panel.open').waitFor({ state: 'detached' }).catch(() => undefined)
      await settle()
    }
    const readDrawer = () =>
      page.evaluate(() => {
        const d = document.querySelector('.upload-drawer').getBoundingClientRect()
        const panel = document.querySelector('#assist-panel.open')?.getBoundingClientRect()
        return { toRight: (panel ? panel.left : innerWidth) - d.right, toBottom: innerHeight - d.bottom }
      })
    holdUploads = true
    await page.locator('.file-picker').setInputFiles(
      ['budget-q4.xlsx', 'holiday-photos.zip'].map((name) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.alloc(2048, 7) }))
    )
    await page.locator('.upload-drawer').waitFor()
    await settle(page.locator('.bottom-dock'))
    const drawerAlone = await readDrawer()
    // an upload row: the name and its state on one line, the state at the end, a running upload's
    // phase and percent in that one state, and its progress bar across the whole row below
    if ((await page.locator('.upload-drawer-toggle').getAttribute('aria-expanded')) !== 'true') await page.locator('.upload-drawer-toggle').click()
    await page.locator('.upload-drawer.open').waitFor()
    await settle(page.locator('.bottom-dock'))
    const uploadRows = await page.evaluate(() =>
      [...document.querySelectorAll('.upload-drawer-row')].map((row) => {
        const r = row.getBoundingClientRect()
        const name = row.querySelector('.q-name').getBoundingClientRect()
        const stateEl = row.querySelector('.q-state')
        const state = stateEl.getBoundingClientRect()
        const bar = row.querySelector('.upload-progress')?.getBoundingClientRect()
        const mid = (x) => x.top + x.height / 2
        return {
          text: stateEl.textContent.trim(),
          oneLine: Math.abs(mid(name) - mid(state)) <= 1 && name.right <= state.left,
          stateAtEnd: Math.abs(state.right - r.right) <= 1,
          noPhaseLine: !row.querySelector('.q-phase'),
          bar: bar ? { below: bar.top >= Math.max(name.bottom, state.bottom), full: Math.abs(bar.left - r.left) <= 1 && Math.abs(bar.right - r.right) <= 1 } : null,
        }
      })
    )
    check(
      'Upload list rows: the name and its state on one line with the state at the end, a running upload shows "phase · percent%" in one state, and its progress bar spans the row below',
      uploadRows.length > 0 &&
        uploadRows.every(
          (row) =>
            row.oneLine &&
            row.stateAtEnd &&
            row.noPhaseLine &&
            (!row.bar || (row.bar.below && row.bar.full && /^\S.* · \d+%$/.test(row.text)))
        ),
      JSON.stringify(uploadRows)
    )
    const cardClosed1280 = await cardRect()
    await openAsk()
    const drawerAsk1280 = await readDrawer()
    const cardOpen1280 = await cardRect()
    await page.setViewportSize({ width: 2078, height: 900 })
    await settle()
    const drawerAsk2078 = await readDrawer()
    const cardOpen2078 = await cardRect()
    const margin2078 = await page.evaluate(() => {
      const panel = document.querySelector('#assist-panel').getBoundingClientRect()
      const card = document.querySelector('.content').getBoundingClientRect()
      const cs = getComputedStyle(document.querySelector('#assist-panel'))
      return { gap: panel.left - card.right, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius, right: innerWidth - panel.right, bottom: innerHeight - panel.bottom }
    })
    await closeAsk()
    const cardClosed2078 = await cardRect()
    holdUploads = false
    for (const r of heldUploads.splice(0)) r()
    const sameRect = (a, b) => ['left', 'top', 'right', 'bottom'].every((k) => near(a[k], b[k]))
    check(
      'The upload list stands 24 px from the right edge of the window (or 24 px left of the open assistant panel) and 32 px from the bottom at 1280 and 2078 px',
      near(drawerAlone.toRight, 24) &&
        near(drawerAlone.toBottom, 32) &&
        near(drawerAsk1280.toRight, 24) &&
        near(drawerAsk1280.toBottom, 32) &&
        near(drawerAsk2078.toRight, 24) &&
        near(drawerAsk2078.toBottom, 32),
      JSON.stringify({ drawerAlone, drawerAsk1280, drawerAsk2078 })
    )
    check(
      'The open assistant leaves the card where it is: it floats over the card at 1280 px, and at 2078 px it stands in the margin right of the card, at the window edges, with the card radius and no shadow',
      sameRect(cardClosed1280, cardOpen1280) &&
        sameRect(cardClosed2078, cardOpen2078) &&
        margin2078.gap >= 0 &&
        margin2078.shadow === 'none' &&
        margin2078.radius === '24px' &&
        near(margin2078.right, 0) &&
        near(margin2078.bottom, 0),
      JSON.stringify({ cardClosed1280, cardOpen1280, cardClosed2078, cardOpen2078, margin2078 })
    )

    const toggleAt = async (width) => {
      await page.setViewportSize({ width, height: 800 })
      await settle()
      return page.locator('.header .nav-toggle').evaluate((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).catch(() => false)
    }
    const menu = {}
    for (const width of [390, 760]) {
      menu[width] = await toggleAt(width)
      if (menu[width]) {
        await page.locator('.header .nav-toggle').click()
        menu[`${width}open`] = await page.locator('.sidebar.open').isVisible()
        await page.keyboard.press('Escape')
        await page.locator('.sidebar.open').waitFor({ state: 'detached' }).catch(() => undefined)
      }
    }
    for (const width of [761, 981, 982, 1280]) {
      menu[width] = await toggleAt(width)
      await openAsk()
      menu[`${width}ask`] = await page.locator('.header .nav-toggle').evaluate((el) => getComputedStyle(el).display !== 'none').catch(() => false)
      menu[`${width}room`] = await page.evaluate(() => {
        const app = document.querySelector('.app')
        const probe = document.createElement('div')
        probe.style.cssText = 'position:absolute;width:var(--ask-card-left)'
        app.append(probe)
        const cardLeft = probe.getBoundingClientRect().width
        probe.remove()
        return { foldRoom: getComputedStyle(app).getPropertyValue('--ask-fold-room'), askCardLeft: cardLeft }
      })
      await closeAsk()
    }
    check(
      'The menu button shows and opens the sidebar at 390 and 760 px. From 761 px it is hidden, and with the assistant open it shows below 982 px only',
      menu[390] &&
        menu['390open'] &&
        menu[760] &&
        menu['760open'] &&
        !menu[761] &&
        menu['761ask'] &&
        !menu[981] &&
        menu['981ask'] &&
        !menu[982] &&
        !menu['982ask'] &&
        !menu[1280] &&
        !menu['1280ask'],
      JSON.stringify(menu)
    )

    // with the assistant open below 982 px, the sidebar folds behind the menu button and opens over the
    // page from the left edge. Escape closes the sidebar before the assistant, and every way to close
    // it puts the focus back on the menu button.
    await page.setViewportSize({ width: 900, height: 800 })
    await settle()
    await openAsk()
    const toggleBtn = page.locator('.header .nav-toggle')
    const foldBefore = await page.evaluate(() => ({
      sidebarShown: getComputedStyle(document.querySelector('.sidebar')).display !== 'none',
      cardLeft: Math.round(document.querySelector('.content').getBoundingClientRect().left),
      framePad: (() => {
        const probe = document.createElement('div')
        probe.style.width = 'var(--frame-pad)'
        document.querySelector('.app').append(probe)
        const w = Math.round(probe.getBoundingClientRect().width)
        probe.remove()
        return w
      })(),
    }))
    const navFocused = () => page.evaluate(() => document.activeElement?.classList.contains('nav-toggle') ?? false)
    const readFold = () =>
      page.evaluate(() => {
        const sb = document.querySelector('.sidebar.open')
        if (!sb) return { open: false }
        const r = sb.getBoundingClientRect()
        const cs = getComputedStyle(sb)
        return {
          open: true,
          height: cs.height,
          maxHeight: cs.maxHeight,
          insets: [cs.top, cs.bottom],
          fixed: cs.position === 'fixed',
          left: Math.round(r.left),
          top: Math.round(r.top),
          bottom: Math.round(innerHeight - r.bottom),
          above: Number(cs.zIndex) > Number(getComputedStyle(document.querySelector('#assist-panel')).zIndex),
          backdrop: getComputedStyle(document.querySelector('.nav-backdrop') ?? document.body).display !== 'none',
        }
      })
    await toggleBtn.focus()
    await page.keyboard.press('Enter')
    await page.locator('.sidebar.open').waitFor()
    await settle(page.locator('.sidebar.open'))
    const foldEnter = await readFold()
    await page.keyboard.press('Escape')
    await page.locator('.sidebar.open').waitFor({ state: 'detached' }).catch(() => undefined)
    const foldEsc = { closed: (await page.locator('.sidebar.open').count()) === 0, askOpen: (await page.locator('#assist-panel.open').count()) === 1, focus: await navFocused() }
    await page.keyboard.press(' ')
    await page.locator('.sidebar.open').waitFor()
    await settle(page.locator('.sidebar.open'))
    const foldSpace = await readFold()
    await page.locator('.nav-backdrop').click({ position: { x: 600, y: 400 } })
    await page.locator('.sidebar.open').waitFor({ state: 'detached' }).catch(() => undefined)
    const foldBackdrop = { closed: (await page.locator('.sidebar.open').count()) === 0, focus: await navFocused() }
    check(
      'Desktop 900 with the assistant open: the sidebar folds behind the menu button, Enter and Space open it over the page from the left edge, Escape closes it before the assistant, and Escape and the dim layer put the focus back on the menu button',
      !foldBefore.sidebarShown &&
        foldBefore.cardLeft === foldBefore.framePad &&
        foldEnter.open &&
        foldEnter.fixed &&
        foldEnter.left === 0 &&
        foldEnter.top === 0 &&
        foldEnter.bottom === 0 &&
        foldEnter.above &&
        foldEnter.backdrop &&
        foldEsc.closed &&
        foldEsc.askOpen &&
        foldEsc.focus &&
        foldSpace.open &&
        foldBackdrop.closed &&
        foldBackdrop.focus,
      JSON.stringify({ foldBefore, foldEnter, foldEsc, foldSpace, foldBackdrop })
    )
    await closeAsk()

    // the selection bar shows icons where the visible card is narrower than its labels need: with the
    // assistant open at 1100 and 900 px, not at 1280 px, nor without the assistant. Each icon keeps its
    // name for a screen reader and shows it as a tooltip.
    // beside the upload list the bar always shows its icons, so the list is cleared first
    await page.setViewportSize({ width: 1280, height: 800 })
    const clearUploads = page.getByRole('button', { name: 'Clear upload list' })
    await Promise.race([
      clearUploads.waitFor({ timeout: 20_000 }),
      page.locator('.upload-drawer').waitFor({ state: 'detached', timeout: 20_000 }),
    ])
    if (await clearUploads.isVisible()) await clearUploads.click().catch(() => {})
    await page.locator('.upload-drawer').waitFor({ state: 'detached' })
    await place('My drive')
    await page.locator('.file-table tbody tr', { hasText: 'quarterly-report-q3.pdf' }).locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').waitFor()
    const readSelbar = () =>
      page.evaluate(() => {
        const bar = document.querySelector('.selection-bar')
        const labels = [...bar.querySelectorAll('.label')]
        const tips = [...bar.querySelectorAll('.tooltip-trigger')]
        return {
          icons: labels.length > 0 && labels.every((l) => getComputedStyle(l).display === 'none'),
          labels: labels.length > 0 && labels.every((l) => getComputedStyle(l).display !== 'none'),
          names: tips.map((b) => b.getAttribute('aria-label')),
          tipsMatch: tips.length > 0 && tips.every((b) => b.dataset.tip && b.dataset.tip === b.getAttribute('aria-label')),
          tipContent: tips.map((b) => getComputedStyle(b, '::after').content),
        }
      })
    const selbar = {}
    for (const [width, ask] of [[1280, false], [1280, true], [1100, true], [900, true], [900, false]]) {
      await page.setViewportSize({ width, height: 800 })
      await settle()
      if (ask) await openAsk()
      selbar[`${width}${ask ? 'ask' : ''}`] = await readSelbar()
      if (ask) await closeAsk()
    }
    await page.setViewportSize({ width: 1100, height: 800 })
    await settle()
    await openAsk()
    await page.locator('.selection-bar .tooltip-trigger').first().focus()
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('Tab')
    const tipShown = await page.evaluate(() => {
      const el = document.activeElement
      const after = getComputedStyle(el, '::after')
      return { name: el.getAttribute('aria-label'), content: after.content, display: after.display }
    })
    await closeAsk()
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await page.locator('.selection-bar').waitFor({ state: 'detached' })
    const quoted = (r) => r.tipContent.every((c) => c.startsWith('"'))
    check(
      'The selection bar shows icons with the assistant open at 1100 and 900 px, and labels at 1280 px and without the assistant. Each icon keeps its name and shows it as a tooltip on focus',
      selbar[1280].labels &&
        selbar['1280ask'].labels &&
        selbar['1100ask'].icons &&
        selbar['900ask'].icons &&
        selbar[900].labels &&
        selbar['1100ask'].tipsMatch &&
        quoted(selbar['1100ask']) &&
        selbar[1280].tipContent.every((c) => c === 'none') &&
        tipShown.display === 'block' &&
        tipShown.content === `"${tipShown.name}"`,
      JSON.stringify({ selbar, tipShown })
    )

    await page.setViewportSize({ width: 1280, height: 800 })
    await settle()
    await checkMenuKeys(page, page, 'Sidebar New', '.sidebar .new-btn', '.new-menu')
    await page.setViewportSize({ width: 1000, height: 800 })
    await settle()
    await checkMenuKeys(page, page, 'List row ⋯', '.files .row-more-btn .more-btn', '.menu-anchor > .action-menu')

    await mainCtx.close()
  }

  {
    // breadcrumb fold: what shows at each width and depth, the … menu, its keys, and a long name
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: false })
    const crumbCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await crumbCtx.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(crumbCtx, page, wallet, state)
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

    const LONG = 'Holiday pictures from the northern coast trip with the whole family'
    const WIDTHS = [
      [1280, 900],
      [1000, 800],
      [390, 844],
    ]
    const more = page.locator('.action-bar .crumb-more-btn')
    const menu = page.locator('.action-bar .crumb-menu')
    const isCurrent = (name) => page.locator('.action-bar .crumb[aria-current="page"]', { hasText: name }).waitFor({ timeout: 10_000 })
    const openFolder = async (path) => {
      await page.locator(`.folder-open[data-folder-path="${path}"]`).dblclick()
      await isCurrent(path.split('/').pop())
    }
    const createFolder = async (parent, name) => {
      await page.locator('.sidebar .new-btn').click()
      await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
      await page.locator('.new-folder-modal').waitFor({ timeout: 10_000 })
      await page.locator('#new-folder-name').fill(name)
      await page.locator('.new-folder-modal button[type="submit"]').click()
      await page.locator('.new-folder-modal').waitFor({ state: 'detached', timeout: 10_000 })
      await page.locator(`.folder-open[data-folder-path="${parent}/${name}"]`).waitFor({ timeout: 10_000 })
      // an upload does not wait for queued folder changes, so let them finish saving first
      await page.waitForFunction(() => !document.querySelector('.progress-line.on'), null, { timeout: 20_000 })
    }
    const uploadHere = async (names) => {
      await page
        .locator('.file-picker')
        .setInputFiles(names.map((name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(`${name}\n`) })))
      await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).waitFor({ timeout: 20_000 })
      await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).click()
      await page.locator('.upload-drawer').waitFor({ state: 'detached', timeout: 10_000 })
    }
    const trail = () =>
      page.evaluate(() => {
        const nav = document.querySelector('.action-bar .breadcrumb')
        const shown = (sel) => [...(nav?.querySelectorAll(sel) ?? [])].filter((el) => el.getClientRects().length > 0)
        const crumbs = shown('.crumb').map((el) => (el.classList.contains('crumb-more-btn') ? '…' : el.textContent?.trim()))
        const seps = shown('.crumb-sep').length
        return seps === crumbs.length - 1 ? crumbs.join(' / ') : `${crumbs.join(' / ')} (${seps} separators)`
      })
    const trailsAtWidths = async () => {
      const out = {}
      for (const [width, height] of WIDTHS) {
        await page.setViewportSize({ width, height })
        out[width] = await trail()
      }
      await page.setViewportSize({ width: 1280, height: 900 })
      return out
    }
    const menuState = () =>
      page.evaluate(() => {
        const btn = document.querySelector('.action-bar .crumb-more-btn')
        const box = document.querySelector('.action-bar .crumb-menu')
        const items = [...(box?.querySelectorAll('[role="menuitem"]') ?? [])].filter((el) => el.getClientRects().length > 0)
        const active = document.activeElement
        const b = btn?.getBoundingClientRect()
        const m = box?.getBoundingClientRect()
        return {
          open: Boolean(box && box.getClientRects().length > 0),
          expanded: btn?.getAttribute('aria-expanded') ?? null,
          controls: Boolean(box?.id) && btn?.getAttribute('aria-controls') === box?.id,
          role: box?.getAttribute('role') ?? null,
          label: box?.getAttribute('aria-label') ?? null,
          items: items.map((el) => el.textContent?.trim()),
          icons: items.length > 0 && items.every((el) => el.querySelector('svg.ico')),
          focus: active?.getAttribute('role') === 'menuitem' ? active.textContent?.trim() : active === btn ? '…' : (active?.tagName ?? null),
          below: Boolean(b && m && m.top >= b.bottom && Math.abs(m.left - b.left) <= 1 && m.right <= window.innerWidth),
          moreW: b ? Math.round(b.width) : 0,
          moreH: b ? Math.round(b.height) : 0,
          itemH: items.map((el) => Math.round(el.getBoundingClientRect().height)),
        }
      })
    const settledShot = async (name) => {
      await settleAnimations(page)
      await shot(page, name)
    }
    const focusSequence = async (keys) => {
      const seen = []
      for (const key of keys) {
        await page.keyboard.press(key)
        seen.push((await menuState()).focus)
      }
      return seen
    }

    await openFolder('Photos')
    await createFolder('Photos', '2026')
    await createFolder('Photos', LONG)
    const twoLevels = await trailsAtWidths()
    check(
      'Breadcrumb with 2 levels shows the whole path at 1280, 1000 and 390 px without a … button',
      Object.values(twoLevels).every((v) => v === 'My drive / Photos') && (await more.count()) === 0,
      JSON.stringify(twoLevels)
    )

    await openFolder('Photos/2026')
    await createFolder('Photos/2026', 'Trips')
    await openFolder('Photos/2026/Trips')
    await createFolder('Photos/2026/Trips', 'Coast')
    await openFolder('Photos/2026/Trips/Coast')
    await uploadHere(['coast-tide-pools.txt', 'coast-evening-ferry.txt'])
    const fiveLevels = await trailsAtWidths()
    check(
      'Breadcrumb with 5 levels shows the whole path at 1280, … / parent / current at 1000, and … / current at 390',
      fiveLevels[1280] === 'My drive / Photos / 2026 / Trips / Coast' &&
        fiveLevels[1000] === '… / Trips / Coast' &&
        fiveLevels[390] === '… / Coast',
      JSON.stringify(fiveLevels)
    )

    await page.setViewportSize({ width: 1000, height: 800 })
    const moreName = {
      name: await more.getAttribute('aria-label'),
      haspopup: await more.getAttribute('aria-haspopup'),
      expanded: await more.getAttribute('aria-expanded'),
    }
    check(
      'Breadcrumb … is a button named Show the whole path with aria-haspopup="menu" and aria-expanded="false"',
      moreName.name === 'Show the whole path' && moreName.haspopup === 'menu' && moreName.expanded === 'false',
      JSON.stringify(moreName)
    )

    await checkMenuKeys(page, page, 'Breadcrumb …', '.action-bar .crumb-more-btn', '.action-bar .crumb-menu')
    await more.focus()
    await page.keyboard.press('Enter')
    await menu.waitFor({ timeout: 10_000 })
    const enterOpen = await menuState()
    menuShapes['breadcrumb …'] = await page.evaluate(readMenuShape, { menu: '.action-bar .crumb-menu', item: '[role="menuitem"]' })
    check(
      'Breadcrumb … menu at 1000 px opens with Enter on the first item and lists the hidden folders top down, each with a folder icon',
      enterOpen.open &&
        enterOpen.expanded === 'true' &&
        enterOpen.controls &&
        enterOpen.role === 'menu' &&
        enterOpen.label === 'Show the whole path' &&
        JSON.stringify(enterOpen.items) === JSON.stringify(['My drive', 'Photos', '2026']) &&
        enterOpen.icons &&
        enterOpen.focus === 'My drive' &&
        enterOpen.below,
      JSON.stringify(enterOpen)
    )
    const moves = await focusSequence(['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Home', 'End'])
    check(
      'Breadcrumb … menu: ArrowDown and ArrowUp move and wrap, Home and End go to the first and last item',
      JSON.stringify(moves) === JSON.stringify(['Photos', '2026', 'My drive', '2026', 'My drive', '2026']),
      JSON.stringify(moves)
    )
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached', timeout: 10_000 })
    const afterEscape = await menuState()
    check(
      'Breadcrumb … menu: Escape closes it and returns the focus to …',
      !afterEscape.open && afterEscape.expanded === 'false' && afterEscape.focus === '…',
      JSON.stringify(afterEscape)
    )

    await page.keyboard.press('Space')
    await menu.waitFor({ timeout: 10_000 })
    const spaceOpen = await menuState()
    await page.keyboard.press('Tab')
    await menu.waitFor({ state: 'detached', timeout: 10_000 })
    await more.focus()
    await page.keyboard.press('ArrowUp')
    await menu.waitFor({ timeout: 10_000 })
    const arrowUpOpen = await menuState()
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached', timeout: 10_000 })
    await more.click()
    await menu.waitFor({ timeout: 10_000 })
    const clickOpen = await menuState()
    await page.locator('.workspace-pane').click({ position: { x: 8, y: 400 } })
    await menu.waitFor({ state: 'detached', timeout: 10_000 })
    const afterOutside = await menuState()
    check(
      'Breadcrumb … menu: Space opens on the first item, ArrowUp on the last, Tab and a click outside close it',
      spaceOpen.open &&
        spaceOpen.focus === 'My drive' &&
        arrowUpOpen.open &&
        arrowUpOpen.focus === '2026' &&
        clickOpen.open &&
        !afterOutside.open &&
        afterOutside.expanded === 'false',
      JSON.stringify({ spaceOpen: spaceOpen.focus, arrowUpOpen: arrowUpOpen.focus, clickOpen: clickOpen.open, afterOutside })
    )

    await more.focus()
    await page.keyboard.press('Enter')
    await menu.waitFor({ timeout: 10_000 })
    await auditPage(page, 'Breadcrumb … menu open 1000 dark')
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached', timeout: 10_000 })

    await page.setViewportSize({ width: 390, height: 844 })
    await more.click()
    await menu.waitFor({ timeout: 10_000 })
    const phoneMenu = await menuState()
    check(
      'Breadcrumb … menu at 390 px lists the parent as the last item, with 44 px targets for … and each item',
      JSON.stringify(phoneMenu.items) === JSON.stringify(['My drive', 'Photos', '2026', 'Trips']) &&
        phoneMenu.below &&
        phoneMenu.moreW >= 44 &&
        phoneMenu.moreH >= 44 &&
        phoneMenu.itemH.length === 4 &&
        phoneMenu.itemH.every((h) => h >= 44),
      JSON.stringify(phoneMenu)
    )
    await auditPage(page, 'Breadcrumb … menu open 390 dark', { phone: true })
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached', timeout: 10_000 })
    const phoneRing = await page.evaluate(() => {
      const btn = document.querySelector('.action-bar .crumb-more-btn')
      const clips = []
      for (let el = btn?.parentElement; el && el !== document.body; el = el.parentElement) {
        const cs = getComputedStyle(el)
        if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') clips.push(el.className || el.tagName)
        if (el.classList.contains('action-bar')) break
      }
      return { focused: document.activeElement === btn, outline: btn ? getComputedStyle(btn).outlineStyle : '', clips }
    })
    check(
      'Breadcrumb … at 390 px keeps the focus after Escape, with a focus ring that no part of the bar clips',
      phoneRing.focused && phoneRing.outline !== 'none' && phoneRing.clips.length === 0,
      JSON.stringify(phoneRing)
    )

    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t
      }, theme)
      for (const [width, height] of WIDTHS) {
        await page.setViewportSize({ width, height })
        await settledShot(`crumbs-deep-${width}-${theme}-closed`)
        if (width === 1280) continue
        await more.focus()
        await page.keyboard.press('Enter')
        await menu.waitFor({ timeout: 10_000 })
        await settledShot(`crumbs-deep-${width}-${theme}-open`)
        await page.keyboard.press('Escape')
        await menu.waitFor({ state: 'detached', timeout: 10_000 })
      }
    }
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark'
    })
    const coastFiles = await page.locator('.file-table tbody tr').count()
    check(
      'Coast still lists its 2 uploaded files after the width and theme changes of the breadcrumb screenshots',
      coastFiles === 2 && (await page.locator('.empty-state').count()) === 0,
      String(coastFiles)
    )

    await page.setViewportSize({ width: 1000, height: 800 })
    await more.focus()
    await page.keyboard.press('Enter')
    await menu.waitFor({ timeout: 10_000 })
    await page.keyboard.press('End')
    await page.keyboard.press('Enter')
    await isCurrent('2026')
    const threeLevels = await trailsAtWidths()
    check(
      'Breadcrumb … menu item opens its folder, and 3 levels show the whole path above 520 px and … / current at 390',
      (await menu.count()) === 0 &&
        threeLevels[1280] === 'My drive / Photos / 2026' &&
        threeLevels[1000] === 'My drive / Photos / 2026' &&
        threeLevels[390] === '… / 2026',
      JSON.stringify(threeLevels)
    )

    await page.setViewportSize({ width: 390, height: 844 })
    await more.click()
    await menu.waitFor({ timeout: 10_000 })
    const phoneThree = await menuState()
    await menu.getByRole('menuitem', { name: 'Photos' }).click()
    await isCurrent('Photos')
    check(
      'Breadcrumb … menu at 390 px for 3 levels lists My drive and the parent, and a tap opens that folder',
      JSON.stringify(phoneThree.items) === JSON.stringify(['My drive', 'Photos']) && (await trail()) === 'My drive / Photos',
      JSON.stringify(phoneThree)
    )

    await page.setViewportSize({ width: 1000, height: 800 })
    await openFolder(`Photos/${LONG}`)
    await uploadHere(['holiday-packing-list.txt'])
    const longRow = await page.evaluate(() => {
      const bar = document.querySelector('.action-bar')
      const nav = bar?.querySelector('.breadcrumb')
      const cur = nav?.querySelector('.crumb[aria-current="page"]')
      const text = cur?.querySelector('.crumb-text')
      const type = bar?.querySelector('.type-filter-trigger')
      const toggle = bar?.querySelector('.layout-toggle')
      if (!bar || !nav || !cur || !text || !type || !toggle) return { ok: false, missing: true }
      const r = (el) => el.getBoundingClientRect()
      const mid = (el) => (r(el).top + r(el).bottom) / 2
      const ancestors = [...nav.querySelectorAll('button.crumb:not(.crumb-more-btn)')].filter((el) => el.getClientRects().length > 0)
      const tallest = Math.max(r(nav).height, r(type).height, r(toggle).height)
      return {
        oneRow: Math.abs(mid(nav) - mid(type)) <= 2 && Math.abs(mid(nav) - mid(toggle)) <= 2 && r(bar).height <= tallest + 1,
        beside: r(nav).right <= r(type).left && r(type).left - r(nav).right <= 24,
        room: Math.round(r(type).left - r(nav).right),
        cut: text.scrollWidth > text.clientWidth + 1 && getComputedStyle(text).textOverflow === 'ellipsis',
        title: cur.getAttribute('title'),
        capped: ancestors.length === 2 && ancestors.every((el) => getComputedStyle(el).maxWidth === '160px'),
        pageScroll: document.documentElement.scrollWidth - window.innerWidth,
        barH: Math.round(r(bar).height),
      }
    })
    check(
      'Breadcrumb at 1000 px with a long open-folder name keeps one row beside Type and the view switch, cuts the name with an ellipsis, and caps the folders above',
      longRow.oneRow && longRow.beside && longRow.cut && longRow.title === LONG && longRow.capped && longRow.pageScroll <= 0,
      JSON.stringify(longRow)
    )
    await settledShot('crumbs-long-1000-dark')

    await crumbCtx.close()
  }

  {
    // the outer edges, the room at the end of the list for the floating parts, the bar over the file pane,
    // a double click in the folder tree, and the one shape and colour set of every menu
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: false })
    const edgeCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' })
    const page = await edgeCtx.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(edgeCtx, page, wallet, state)
    await attachAssistantRoutes(edgeCtx, new URL(server.url).origin)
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
    await dismissToasts(page)

    const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const atSize = async (width, height) => {
      await page.setViewportSize({ width, height })
      await frames()
    }
    const readEdges = () =>
      page.evaluate(() => {
        const box = (sel) => {
          const el = document.querySelector(sel)
          if (!el || el.getClientRects().length === 0) return null
          const r = el.getBoundingClientRect()
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, cx: (r.left + r.right) / 2 }
        }
        const header = getComputedStyle(document.querySelector('.header'))
        const pane = document.querySelector('.workspace-pane')
        return {
          vh: innerHeight,
          docH: document.documentElement.scrollHeight,
          headerPad: [Number.parseFloat(header.paddingTop), Number.parseFloat(header.paddingBottom)],
          appPadBottom: Number.parseFloat(getComputedStyle(document.querySelector('.app')).paddingBottom),
          pane: box('.workspace-pane'),
          paneScrolls: pane ? pane.scrollHeight > pane.clientHeight + 1 : null,
          sidebar: box('.sidebar'),
          content: box('.content'),
          panel: box('#assist-panel.open'),
          selbar: box('.selection-bar'),
          fab: box('.drive-actions'),
          toast: box('.toast-stack .toast'),
          lastRow: box('.file-table tbody tr:last-child'),
        }
      })

    for (const [width, height, gap] of [
      [1920, 1080, 16],
      [1280, 800, 16],
      [390, 844, 12],
    ]) {
      await atSize(width, height)
      const e = await readEdges()
      const phone = width <= 760
      check(
        `Outer edges ${width}: ${gap} px above and below the header and ${gap} px under the ${phone ? 'page end' : 'files card, the pane ends at its line and the sidebar above its end'}, no page scroll with a short list`,
        e.headerPad[0] === gap &&
          e.headerPad[1] === gap &&
          e.appPadBottom === gap &&
          e.docH <= e.vh &&
          (phone ||
            (Math.abs(e.content.bottom - (e.vh - gap)) <= 0.5 &&
              Math.abs(e.pane.bottom - (e.content.bottom - 1)) <= 0.5 &&
              e.sidebar.bottom <= e.vh - gap + 0.5)),
        JSON.stringify(e)
      )
    }

    // the floating parts (messages, the selection bar, the upload list) cover the list, and while
    // one shows the list ends with room for their measured reach plus 16 px; the room goes with them
    const readFloat = () =>
      page.evaluate(() => {
        const pane = document.querySelector('.workspace-pane')
        const parts = [...document.querySelectorAll('.dock-parts > *')].filter((p) => p.offsetHeight > 0)
        const last = document.querySelector('.file-table tbody tr:last-child')?.getBoundingClientRect()
        const partsTop = parts.length ? Math.min(...parts.map((p) => p.getBoundingClientRect().top)) : null
        return {
          floats: document.querySelector('.app').classList.contains('floating-chrome'),
          room: getComputedStyle(pane).paddingBottom,
          partsTop,
          lastRowBottom: last?.bottom ?? null,
          gap: partsTop !== null && last ? Math.round((partsTop - last.bottom) * 10) / 10 : null,
          paneScrolls: pane.scrollHeight > pane.clientHeight + 1,
          pageScrolls: document.documentElement.scrollHeight > innerHeight,
        }
      })
    const scrollToEnd = () =>
      page.evaluate(async () => {
        const pane = document.querySelector('.workspace-pane')
        if (pane) pane.scrollTop = pane.scrollHeight
        document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      })
    const widths = [
      [320, 700],
      [390, 844],
      [1280, 800],
    ]
    const baseRooms = {}
    for (const [width, height] of widths) {
      await atSize(width, height)
      baseRooms[width] = (await readFloat()).room
    }
    // the room goes with the parts: no class, and the room of the list without parts
    const roomGone = async () => {
      const gone = {}
      for (const [width, height] of widths) {
        await atSize(width, height)
        const f = await readFloat()
        gone[width] = { floats: f.floats, room: f.room, base: baseRooms[width] }
      }
      return gone
    }
    const isGone = (gone) => Object.values(gone).every((g) => !g.floats && g.room === g.base)
    const endsAt = async (part) => {
      const ends = {}
      for (const [width, height] of widths) {
        await atSize(width, height)
        await scrollToEnd()
        ends[width] = await readFloat()
      }
      return { part, ends }
    }
    const clearBy16 = ({ ends }) => Object.values(ends).every((e) => e.floats && e.gap !== null && Math.abs(e.gap - 16) <= 0.5)

    await atSize(1280, 800)
    const boxes = page.locator('.file-table tbody tr input[type="checkbox"]')
    await boxes.nth(0).check()
    await boxes.nth(1).check()
    await page.locator('.selection-bar').waitFor()
    await frames()
    const shortSelected = {}
    for (const [width, height] of [
      [1280, 800],
      [390, 844],
    ]) {
      await atSize(width, height)
      shortSelected[width] = await readFloat()
    }
    check(
      'With 2 files selected, a short list gets the room but no scrollbar from it, and ends above the selection bar, at 1280 and 390',
      Object.values(shortSelected).every((f) => f.floats && !f.paneScrolls && !f.pageScrolls && f.lastRowBottom < f.partsTop),
      JSON.stringify(shortSelected)
    )

    const centres = {}
    for (const ask of [false, true]) {
      if (ask) {
        await page.locator('.header .ask-btn').click()
        await page.locator('#assist-panel.open').waitFor()
      }
      for (const width of [1000, 1280, 1920]) {
        await atSize(width, 800)
        const e = await readEdges()
        // the open assistant floats over the right part of the card, and the bar centres on the part it leaves
        const centre = e.panel ? (e.content.left + Math.min(e.panel.left, e.content.right)) / 2 : e.content.cx
        centres[`${width}${ask ? ' Ask' : ''}`] = Math.round((e.selbar.cx - centre) * 10) / 10
      }
    }
    await page.locator('.header .ask-btn').click()
    await page.locator('#assist-panel.open').waitFor({ state: 'detached' })
    check(
      'Selection bar centre is the centre of the visible files card within 1 px at 1000, 1280 and 1920, with and without Ask',
      Object.values(centres).every((d) => Math.abs(d) <= 1),
      JSON.stringify(centres)
    )
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await page.locator('.selection-bar').waitFor({ state: 'detached' })

    await atSize(1280, 800)
    await page.locator('.file-picker').setInputFiles(
      Array.from({ length: 40 }, (_, i) => ({
        name: `${i === 0 ? 'a-long-file-name-for-the-message-test-from-the-archive-of-the-second-quarter-notes' : `file-${String(i).padStart(2, '0')}`}.txt`,
        mimeType: 'text/plain',
        buffer: Buffer.from(`file ${i}\n`),
      }))
    )
    await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).waitFor({ timeout: 30_000 })
    await dismissToasts(page)
    const floatEnds = [await endsAt('upload list')]
    await page.locator('.upload-drawer').getByRole('button', { name: 'Clear upload list' }).click()
    await page.locator('.upload-drawer').waitFor({ state: 'detached', timeout: 10_000 })
    await dismissToasts(page)
    const goneAfter = { 'upload list': await roomGone() }

    await atSize(1280, 800)
    await boxes.nth(0).check()
    await boxes.nth(1).check()
    await page.locator('.selection-bar').waitFor()
    floatEnds.push(await endsAt('selection bar'))
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await page.locator('.selection-bar').waitFor({ state: 'detached' })
    goneAfter['selection bar'] = await roomGone()

    await atSize(390, 844)
    await scrollToEnd()
    const fabEnd = await readEdges()
    check(
      'Phone 390: the Upload and New buttons keep their room, the last row of a long list ends 8 px above them',
      Math.abs(fabEnd.fab.top - fabEnd.lastRow.bottom - 8) <= 0.5,
      JSON.stringify({ lastRowBottom: fabEnd.lastRow.bottom, fabTop: fabEnd.fab.top })
    )

    // a message: the trashed file has the longest name, so at 320 px its message wraps to 4 lines
    await atSize(1280, 800)
    await page
      .locator('.file-table tbody tr', { hasText: 'a-long-file-name-for-the-message-test' })
      .locator('.row-more-btn .more-btn')
      .click()
    await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
    await page.locator('.toast-stack .toast').first().waitFor({ timeout: 10_000 })
    await page.mouse.move(1, 1)
    floatEnds.push(await endsAt('message'))
    await atSize(320, 700)
    const toastEnd = await page.evaluate(() => {
      const el = document.querySelector('.toast-stack .toast')
      const text = el?.querySelector('.toast-text')
      const lh = text ? Number.parseFloat(getComputedStyle(text).lineHeight) : 0
      const probe = document.createElement('span')
      probe.style.boxShadow = 'var(--shadow)'
      document.body.append(probe)
      const floatShadow = getComputedStyle(probe).boxShadow
      probe.remove()
      return {
        lines: text && lh ? Math.round(text.getBoundingClientRect().height / lh) : 0,
        textPadRight: text ? getComputedStyle(text).paddingRight : null,
        floats: Boolean(el) && getComputedStyle(el).boxShadow === floatShadow && floatShadow !== 'none',
      }
    })
    await dismissToasts(page)
    goneAfter.message = await roomGone()
    check(
      'A long list scrolled to the end: the last row ends 16 px above the upload list, the selection bar and a message, at 320, 390 and 1280',
      floatEnds.length === 3 && floatEnds.every(clearBy16),
      JSON.stringify(floatEnds)
    )
    check(
      'A 4-line message at 320 leaves the last row scrollable clear of it, and floats with the shadow of the floating parts and an 8 px text inset',
      toastEnd.lines === 4 && toastEnd.floats && toastEnd.textPadRight === '8px' && clearBy16({ ends: { 320: floatEnds[2].ends[320] } }),
      JSON.stringify({ toastEnd, at320: floatEnds[2].ends[320] })
    )
    check(
      'The room under the list goes when the upload list, the selection bar or the message hides, at 320, 390 and 1280',
      Object.values(goneAfter).every(isGone),
      JSON.stringify(goneAfter)
    )

    await atSize(1280, 800)
    const createIn = async (parent, name) => {
      await page.locator('.sidebar .new-btn').click()
      await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
      await page.locator('.new-folder-modal').waitFor({ timeout: 10_000 })
      await page.locator('#new-folder-name').fill(name)
      await page.locator('.new-folder-modal button[type="submit"]').click()
      await page.locator('.new-folder-modal').waitFor({ state: 'detached', timeout: 10_000 })
      await page.locator(`.folder-open[data-folder-path="${parent}/${name}"]`).waitFor({ timeout: 10_000 })
      await page.waitForFunction(() => !document.querySelector('.progress-line.on'), null, { timeout: 20_000 })
    }
    await page.locator('.folder-open[data-folder-path="Photos"]').dblclick()
    await page.locator('.action-bar .crumb[aria-current="page"]', { hasText: 'Photos' }).waitFor({ timeout: 10_000 })
    await createIn('Photos', '2025')
    await createIn('Photos', '2026')
    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('.action-bar .crumb[aria-current="page"]', { hasText: 'My drive' }).waitFor({ timeout: 10_000 })
    const photosLabel = page.locator('.sidebar .tree-label[title="Photos"]')
    const photosCaret = page.locator('.sidebar .tree-row').filter({ has: page.locator('.tree-label[title="Photos"]') }).locator('.tree-caret')
    if ((await photosCaret.getAttribute('aria-expanded')) === 'true') await photosCaret.click()
    const treeState = () =>
      page.evaluate(() => {
        const label = document.querySelector('.sidebar .tree-label[title="Photos"]')
        const caret = label?.closest('.tree-row')?.querySelector('.tree-caret')
        const drive = document.querySelector('.sidebar .drive-caret')
        return {
          photos: caret?.getAttribute('aria-expanded') ?? null,
          photosOpen: label?.getAttribute('aria-current') === 'page',
          current: document.querySelector('.action-bar .crumb[aria-current="page"]')?.textContent?.trim() ?? null,
          tree: drive?.getAttribute('aria-expanded') ?? null,
        }
      })
    const before = await treeState()
    await photosLabel.dblclick()
    await page.locator('.action-bar .crumb[aria-current="page"]', { hasText: 'Photos' }).waitFor({ timeout: 10_000 })
    const afterFirst = await treeState()
    await photosLabel.dblclick()
    const afterSecond = await treeState()
    const contractsLabel = page.locator('.sidebar .tree-label[title="Contracts"]')
    await contractsLabel.dblclick()
    await page.locator('.action-bar .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 10_000 })
    const leaf = await treeState()
    const driveItem = page.locator('.sidebar .drive-nav-row .nav-item')
    await driveItem.dblclick()
    const driveFirst = await treeState()
    await driveItem.dblclick()
    const driveSecond = await treeState()
    check(
      'Folder tree: a double click expands a collapsed folder and opens it, a second one collapses it and keeps it open, a folder with no subfolders changes nothing, My drive does the same for the tree',
      before.photos === 'false' &&
        afterFirst.photos === 'true' &&
        afterFirst.photosOpen &&
        afterSecond.photos === 'false' &&
        afterSecond.photosOpen &&
        afterSecond.current === 'Photos' &&
        leaf.current === 'Contracts' &&
        leaf.photos === 'false' &&
        driveFirst.tree === 'false' &&
        driveFirst.current === 'My drive' &&
        driveSecond.tree === 'true' &&
        driveSecond.current === 'My drive',
      JSON.stringify({ before, afterFirst, afterSecond, leaf, driveFirst, driveSecond })
    )

    // the mouse on an item that does not hold the keyboard focus: the plain fill, no ring
    const readHover = async (menu, item) => {
      const target = page.locator(`${menu} ${item}`).last()
      await target.hover()
      return target.evaluate((el) => {
        const cs = getComputedStyle(el)
        return { focused: el === document.activeElement, bg: cs.backgroundColor, ring: cs.outlineStyle !== 'none' && Number.parseFloat(cs.outlineWidth) > 0 }
      })
    }
    const hovers = {}
    const headerHovers = {}
    const readHeaderHover = async (theme) => {
      for (const [name, sel] of [
        ['theme', '.header .theme-switch'],
        ['Ask', '.header .ask-btn'],
      ]) {
        await page.locator(sel).hover()
        headerHovers[`${name} (${theme})`] = await page.evaluate(async (sel) => {
          const el = document.querySelector(sel)
          await Promise.all(el.getAnimations().map((a) => a.finished))
          const cs = getComputedStyle(el)
          const probe = document.createElement('span')
          document.body.append(probe)
          probe.style.backgroundColor = 'var(--menu-item-hover)'
          const menuHover = getComputedStyle(probe).backgroundColor
          probe.style.backgroundColor = 'var(--row-bg-hover)'
          const rowHover = getComputedStyle(probe).backgroundColor
          probe.remove()
          return {
            bg: cs.backgroundColor,
            want: document.documentElement.dataset.theme === 'light' ? rowHover : menuHover,
            line: cs.borderTopColor,
            shadow: cs.boxShadow,
          }
        }, sel)
      }
      await page.mouse.move(1, 1)
    }
    const readOpenMenus = async (theme) => {
      const shapes = {}
      await atSize(1280, 800)
      await readHeaderHover(theme)
      await page.locator('.sidebar .new-btn').focus()
      await page.keyboard.press('Enter')
      await page.locator('.new-menu').waitFor()
      shapes.New = await page.evaluate(readMenuShape, { menu: '.new-menu', item: '[role="menuitem"]' })
      hovers[`New (${theme})`] = await readHover('.new-menu', '[role="menuitem"]')
      await page.keyboard.press('Escape')
      await page.locator('.new-menu').waitFor({ state: 'detached' })
      await atSize(1000, 800)
      await page.locator('.files .row-more-btn .more-btn').first().focus()
      await page.keyboard.press('Enter')
      await page.locator('.menu-anchor > .action-menu').waitFor()
      shapes.row = await page.evaluate(readMenuShape, { menu: '.menu-anchor > .action-menu', item: '[role="menuitem"]' })
      await page.keyboard.press('Escape')
      await page.locator('.menu-anchor > .action-menu').waitFor({ state: 'detached' })
      await atSize(1280, 800)
      await page.locator('.type-filter-trigger').focus()
      await page.keyboard.press('Enter')
      await page.locator('.type-filter-menu').waitFor()
      await page.keyboard.press('ArrowDown')
      shapes.Type = await page.evaluate(readMenuShape, { menu: '.type-filter-menu', item: 'button[role="option"]' })
      hovers[`Type (${theme})`] = await readHover('.type-filter-menu', 'button[role="option"]')
      await page.keyboard.press('Escape')
      await page.locator('.type-filter-menu').waitFor({ state: 'detached' })
      await page.locator('.sidebar').getByRole('button', { name: 'Settings', exact: true }).click()
      const lang = page.locator('#appearance .lang-select .ui-select-trigger')
      await lang.focus()
      await page.keyboard.press('Enter')
      await page.locator('.ui-select-menu').waitFor()
      shapes['Settings Language'] = await page.evaluate(readMenuShape, { menu: '.ui-select-menu', item: '[role="option"]' })
      await page.keyboard.press('Escape')
      await page.locator('.ui-select-menu').waitFor({ state: 'detached' })
      await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
      await page.locator('.file-table tbody tr').first().waitFor()
      for (const [name, s] of Object.entries(shapes)) menuShapes[`${name} (${theme})`] = s
      return shapes
    }
    const dark = await readOpenMenus('dark')
    await page.locator('.header .theme-switch').click()
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light')
    const light = await readOpenMenus('light')
    await page.locator('.header .theme-switch').click()

    const all = Object.entries(menuShapes)
    const same = (key, group) => new Set(group.map(([, s]) => s?.[key])).size === 1
    const darkGroup = all.filter(([name]) => !name.endsWith('(light)'))
    const lightGroup = all.filter(([name]) => name.endsWith('(light)'))
    check(
      'Every menu: item radius is the menu radius minus its padding',
      all.length >= 10 && all.every(([, s]) => s?.ok && s.itemRadius === s.radius - s.pad),
      JSON.stringify(Object.fromEntries(all.map(([n, s]) => [n, s?.ok ? [s.radius, s.pad, s.itemRadius] : s])))
    )
    check(
      'Every menu reads one shape: radius, padding, item radius, item gap, item height, item padding and shadow agree',
      ['radius', 'pad', 'padX', 'itemRadius', 'gap', 'itemH', 'itemPadX', 'shadow'].every((k) => same(k, darkGroup) && same(k, lightGroup)),
      JSON.stringify(Object.fromEntries(all.map(([n, s]) => [n, s?.ok ? { r: s.radius, p: s.pad, ir: s.itemRadius, g: s.gap, h: s.itemH, px: s.itemPadX } : s])))
    )
    const focusOk = (group) =>
      group.every(([, s]) => s?.focus?.visible && s.focus.ring && s.focus.ringWidth === '2px' && s.focus.ringOffset === '-2px' && s.focus.shadow === 'none') &&
      new Set(group.map(([, s]) => s.focus.bg)).size === 1 &&
      new Set(group.map(([, s]) => s.focus.ringColor)).size === 1
    check(
      'Every menu reads one colour set per theme (background, line, focus fill) and marks keyboard focus with the 2 px focus ring inside the item, which follows its radius',
      ['bg', 'line'].every((k) => same(k, darkGroup) && same(k, lightGroup)) && focusOk(darkGroup) && focusOk(lightGroup),
      JSON.stringify(Object.fromEntries(all.map(([n, s]) => [n, s?.ok ? { bg: s.bg, line: s.line, focus: s.focus } : s])))
    )
    const focusContrast = {
      dark: contrast(dark.New.bg, dark.New.focus?.bg ?? dark.New.bg),
      light: contrast(light.New.bg, light.New.focus?.bg ?? light.New.bg),
    }
    check('Menu keyboard focus fill differs from the menu background in both themes', focusContrast.dark > 1 && focusContrast.light > 1, JSON.stringify(focusContrast))
    const fills = { dark: dark.New.focus?.bg, light: light.New.focus?.bg }
    check(
      'Menu mouse hover is the plain fill with no ring, in both themes',
      Object.entries(hovers).every(([name, h]) => !h.focused && !h.ring && h.bg === fills[name.includes('(light)') ? 'light' : 'dark']),
      JSON.stringify({ hovers, fills })
    )
    check(
      'Header theme switch and Ask on hover: no line, the hover fill of the rows (dark: the menu highlight, light: the row hover)',
      Object.values(headerHovers).length === 4 &&
        Object.values(headerHovers).every((h) => h.bg === h.want && h.line === 'rgba(0, 0, 0, 0)' && h.shadow === 'none'),
      JSON.stringify(headerHovers)
    )
    console.log(`menu focus fill contrast against the menu background: ${JSON.stringify(focusContrast)}`)

    await edgeCtx.close()
  }
}
