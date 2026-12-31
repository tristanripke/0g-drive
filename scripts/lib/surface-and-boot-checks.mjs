// Offline verification for phone trays, unified top grab handles, swipe-down-to-close,
// a.btn underline fix, and Boot Gate + BootSplash session recovery flows.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'

const frame = (page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

export async function runSurfaceAndBootChecks({ browser, server, check, watch, attachAssistantRoutes }) {
  const origin = new URL(server.url).origin

  const openDrive = async (viewport, { theme = 'dark', assistant = false } = {}) => {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })
    const ctx = await browser.newContext({ viewport, colorScheme: theme })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state)
    if (assistant) await attachAssistantRoutes(ctx, origin)
    await page.addInitScript(
      ({ addr, key, t }) => {
        localStorage.setItem('0gdrive:smart-search', 'off')
        localStorage.setItem('0gdrive:layout', 'list')
        localStorage.setItem('0gdrive:theme', t)
        localStorage.setItem('0gdrive:wallet', 'injected')
        localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
      },
      { addr: wallet.address, key: seeded.masterKeyHex, t: theme }
    )
    await page.goto(server.url)
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
    return { ctx, page }
  }


  // 19. Phone Trays, Unified Top Grab Handle, Swipe-Down-to-Close, and a.btn underline fix
  {
    const settle = (page) =>
      page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
        for (const a of document.getAnimations()) {
          if (a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity) {
            a.finish()
          }
        }
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      })

    const waitReleased = (page) =>
      page.evaluate(async () => {
        for (let i = 0; i < 120 && document.querySelector('.sheet-moving, .scrim-moving'); i++) {
          await new Promise((done) => requestAnimationFrame(done))
        }
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      })

    const readTrayShape = (page, sheetSel, scrimSel) =>
      page.evaluate(
        ({ sheetSel, scrimSel }) => {
          const shown = (e) => Boolean(e && e.getClientRects().length > 0)
          const sheet = [...document.querySelectorAll(sheetSel)].find(shown)
          if (!sheet) return null
          const box = sheet.getBoundingClientRect()
          const cs = getComputedStyle(sheet)
          const grabs = [...document.querySelectorAll('.sheet-grab')].filter(shown)
          const grab = sheet.querySelector(':scope > .sheet-grab')
          const at = grab?.getBoundingClientRect()
          const look = grab ? getComputedStyle(grab) : null
          const scrimEl = scrimSel ? [...document.querySelectorAll(scrimSel)].find(shown) : null
          const scrimR = scrimEl?.getBoundingClientRect()
          const title = sheet.querySelector('.action-menu-title')
          const grabBgProbe = document.createElement('span')
          grabBgProbe.style.color = 'var(--field-line)'
          document.body.append(grabBgProbe)
          const expectedGrabBg = getComputedStyle(grabBgProbe).color
          grabBgProbe.remove()
          return {
            edges: [box.left, innerWidth - box.right, innerHeight - box.bottom]
              .map((g) => Math.round(g * 10) / 10)
              .join(' '),
            corners: [
              cs.borderTopLeftRadius,
              cs.borderTopRightRadius,
              cs.borderBottomRightRadius,
              cs.borderBottomLeftRadius,
            ].join(' '),
            lines: [cs.borderTopWidth, cs.borderRightWidth, cs.borderBottomWidth, cs.borderLeftWidth].join(' '),
            grabs: grabs.length,
            grabOk: Boolean(
              shown(grab) &&
                at &&
                look &&
                Math.abs(at.width - 40) <= 0.5 &&
                Math.abs(at.height - 4) <= 0.5 &&
                Math.abs(at.top - box.top - 9) <= 0.5 &&
                Math.abs(Number.parseFloat(look.marginBottom) - 8) <= 0.5 &&
                Number.parseFloat(look.borderTopLeftRadius) >= 999 &&
                look.backgroundColor === expectedGrabBg &&
                Math.abs((at.left + at.right) / 2 - (box.left + box.right) / 2) <= 0.5 &&
                grab.getAttribute('aria-hidden') === 'true'
            ),
            grabDetail:
              shown(grab) && at && look
                ? {
                    w: at.width,
                    h: at.height,
                    topOffset: Math.round((at.top - box.top) * 10) / 10,
                    mb: look.marginBottom,
                    bg: look.backgroundColor,
                    expectedGrabBg,
                  }
                : null,
            title: shown(title) ? title.textContent.trim() : '',
            scrimOk: Boolean(
              scrimR &&
                Math.abs(scrimR.left) <= 0.5 &&
                Math.abs(scrimR.top) <= 0.5 &&
                Math.abs(scrimR.width - innerWidth) <= 0.5 &&
                Math.abs(scrimR.height - innerHeight) <= 0.5
            ),
            pageInert: Boolean(document.querySelector('.header')?.closest('[inert]')) || Boolean(document.querySelector('.header[inert]')),
            sideways: document.documentElement.scrollWidth - innerWidth,
          }
        },
        { sheetSel, scrimSel }
      )

    const cdpDrag = async (cdp, from, to, { touch = false, steps = 8, stepMs = 16, holdMs = 0, onHeld } = {}) => {
      const startedAt = Date.now() / 1000
      const sendPoint = (kind, { x, y }, atMs) => {
        const timestamp = startedAt + atMs / 1000
        if (touch) {
          return cdp.send('Input.dispatchTouchEvent', {
            type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[kind],
            touchPoints: kind === 'up' ? [] : [{ x, y, id: 1 }],
            timestamp,
          })
        }
        return cdp.send('Input.dispatchMouseEvent', {
          type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[kind],
          x,
          y,
          button: 'left',
          buttons: kind === 'up' ? 0 : 1,
          clickCount: 1,
          timestamp,
        })
      }
      await sendPoint('down', from, 0)
      for (let i = 1; i <= steps; i++) {
        const x = from.x + ((to.x - from.x) * i) / steps
        const y = from.y + ((to.y - from.y) * i) / steps
        await sendPoint('move', { x, y }, i * stepMs)
      }
      const mid = onHeld ? await onHeld() : null
      await sendPoint('up', to, steps * stepMs + holdMs)
      return mid
    }

    for (const theme of ['dark', 'light']) {
      const { ctx, page } = await openDrive({ width: 390, height: 844 }, { theme, assistant: true })
      const cdp = await ctx.newCDPSession(page)

      // 19a. File row .action-menu flush tray + .action-menu-backdrop + title + inert page + mouse & touch drag
      const rowKebab = page.locator('.file-table tbody tr').first().locator('.row-more-btn .more-btn')
      await rowKebab.click()
      await page.locator('.menu-anchor > .action-menu').waitFor()
      await settle(page)
      const rowMenuShape = await readTrayShape(page, '.menu-anchor > .action-menu', '.action-menu-backdrop')
      check(
        `Phone trays (${theme} 390): file row action-menu is flush bottom tray with unified .sheet-grab, title, scrim, and inert page`,
        Boolean(
          rowMenuShape &&
            rowMenuShape.edges === '0 0 0' &&
            rowMenuShape.corners === '24px 24px 0px 0px' &&
            rowMenuShape.lines === '1px 0px 0px 0px' &&
            rowMenuShape.grabs === 1 &&
            rowMenuShape.grabOk &&
            rowMenuShape.title.length > 0 &&
            rowMenuShape.scrimOk &&
            rowMenuShape.pageInert &&
            rowMenuShape.sideways <= 0
        ),
        JSON.stringify(rowMenuShape)
      )

      // Short drag tracks --sheet-y + scrim fade, then returns cleanly; long drag closes and restores focus
      const grabPt = await page.evaluate(() => {
        const g = document.querySelector('.menu-anchor > .action-menu > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      const midRow = await cdpDrag(cdp, grabPt, { x: grabPt.x, y: grabPt.y + 40 }, {
        holdMs: 400,
        onHeld: () =>
          page.evaluate(() => {
            const m = document.querySelector('.menu-anchor > .action-menu')
            const s = document.querySelector('.action-menu-backdrop')
            return {
              y: Math.round(new DOMMatrix(getComputedStyle(m).transform).m42),
              shown: Number.parseFloat(s?.style.getPropertyValue('--sheet-shown') || '1'),
              moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
            }
          }),
      })
      await waitReleased(page)
      const afterShortRow = await page.evaluate(() => ({
        open: Boolean(document.querySelector('.menu-anchor > .action-menu')),
        moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
      }))
      await cdpDrag(cdp, grabPt, { x: grabPt.x, y: grabPt.y + 150 }, { holdMs: 400 })
      await waitReleased(page)
      const afterLongRow = await page.evaluate(() => ({
        open: Boolean(document.querySelector('.menu-anchor > .action-menu')),
        moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
        focusOnKebab: Boolean(document.activeElement?.matches('.row-more-btn .more-btn')),
      }))
      check(
        `Swipe-down-to-close (${theme} 390): file row action-menu mouse short drag snaps back, long drag closes and restores focus`,
        midRow.y >= 30 &&
          midRow.y <= 44 &&
          midRow.shown < 1 &&
          midRow.moving === 2 &&
          afterShortRow.open &&
          afterShortRow.moving === 0 &&
          !afterLongRow.open &&
          afterLongRow.moving === 0 &&
          afterLongRow.focusOnKebab,
        JSON.stringify({ midRow, afterShortRow, afterLongRow })
      )

      // Touch flick on file row action-menu (40 px < 100 px distance threshold, 1.0 px/ms velocity) closes & restores focus
      await rowKebab.click()
      await page.locator('.menu-anchor > .action-menu').waitFor()
      await settle(page)
      const grabPt2 = await page.evaluate(() => {
        const g = document.querySelector('.menu-anchor > .action-menu > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, grabPt2, { x: grabPt2.x, y: grabPt2.y + 40 }, { touch: true, steps: 4, stepMs: 10 })
      await waitReleased(page)
      const afterTouchFlick = await page.evaluate(() => ({
        open: Boolean(document.querySelector('.menu-anchor > .action-menu')),
        focusOnKebab: Boolean(document.activeElement?.matches('.row-more-btn .more-btn')),
      }))
      check(
        `Swipe-down-to-close (${theme} 390): touch flick closes file row action-menu and restores focus`,
        !afterTouchFlick.open && afterTouchFlick.focusOnKebab,
        JSON.stringify(afterTouchFlick)
      )

      // 19b. Folder tile .action-menu in Grid view is also a flush tray with title and scrim
      await page.getByRole('button', { name: 'Grid view' }).click()
      await page.locator('.folder-tile .more-btn').first().waitFor()
      await page.locator('.folder-tile .more-btn').first().click()
      await page.locator('.menu-anchor > .action-menu').waitFor()
      await settle(page)
      const tileMenuShape = await readTrayShape(page, '.menu-anchor > .action-menu', '.action-menu-backdrop')
      await page.locator('.action-menu-backdrop').click({ position: { x: 20, y: 20 } })
      await page.locator('.menu-anchor > .action-menu').waitFor({ state: 'detached' })
      check(
        `Phone trays (${theme} 390): folder tile action-menu is flush bottom tray with unified .sheet-grab, title, and scrim`,
        Boolean(
          tileMenuShape &&
            tileMenuShape.edges === '0 0 0' &&
            tileMenuShape.corners === '24px 24px 0px 0px' &&
            tileMenuShape.lines === '1px 0px 0px 0px' &&
            tileMenuShape.grabOk &&
            tileMenuShape.title.length > 0 &&
            tileMenuShape.scrimOk &&
            tileMenuShape.pageInert
        ),
        JSON.stringify(tileMenuShape)
      )
      await page.getByRole('button', { name: 'List view' }).click()
      await page.locator('.file-table tbody tr').first().waitFor()

      // 19c. Type filter sheet flush tray + drag-to-close
      await page.locator('.type-filter-trigger').click()
      await page.locator('.type-filter-sheet').waitFor()
      await settle(page)
      const typeShape = await readTrayShape(page, '.type-filter-sheet', '.sheet-backdrop')
      const typeGrab = await page.evaluate(() => {
        const g = document.querySelector('.type-filter-sheet > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, typeGrab, { x: typeGrab.x, y: typeGrab.y + 150 }, { touch: true, holdMs: 400 })
      await waitReleased(page)
      const typeClosed = (await page.locator('.type-filter-sheet').count()) === 0
      check(
        `Phone trays (${theme} 390): Type filter is flush tray with unified .sheet-grab and closes on touch drag`,
        Boolean(
          typeShape &&
            typeShape.edges === '0 0 0' &&
            typeShape.corners === '24px 24px 0px 0px' &&
            typeShape.lines === '1px 0px 0px 0px' &&
            typeShape.grabOk &&
            typeShape.scrimOk &&
            typeShape.pageInert &&
            typeClosed
        ),
        JSON.stringify({ typeShape, typeClosed })
      )

      // 19d. Tag picker flush tray + text field & scrolled list do NOT start drag + drag on handle closes
      await page.locator('.file-table tbody tr input[data-file-id]').first().click()
      await page.locator('.selection-bar').waitFor()
      await page.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
      await page.locator('.categorize-modal').waitFor()
      await settle(page)
      const tagShape = await readTrayShape(page, '.categorize-modal', '.tag-picker-backdrop')
      const tagFieldPt = await page.evaluate(() => {
        const r = document.querySelector('.categorize-modal input[role="combobox"]').getBoundingClientRect()
        return { x: r.left + 40, y: r.top + r.height / 2 }
      })
      await cdpDrag(cdp, tagFieldPt, { x: tagFieldPt.x, y: tagFieldPt.y + 160 }, { holdMs: 400 })
      await waitReleased(page)
      const stillOpenAfterFieldDrag = (await page.locator('.categorize-modal').count()) === 1
      await page.evaluate(() => {
        const list = document.querySelector('.categorize-modal .tag-list')
        if (list) list.scrollTop = 60
      })
      const tagListCheck = await page.evaluate(() => {
        const list = document.querySelector('.categorize-modal .tag-list')
        const r = list.getBoundingClientRect()
        return {
          scrolled: list.scrollTop >= 40,
          pt: { x: r.left + r.width / 2, y: r.top + 24 },
        }
      })
      if (tagListCheck.scrolled) {
        await cdpDrag(cdp, tagListCheck.pt, { x: tagListCheck.pt.x, y: tagListCheck.pt.y + 160 }, { holdMs: 400 })
        await waitReleased(page)
      }
      const stillOpenAfterScrolledDrag = (await page.locator('.categorize-modal').count()) === 1
      const tagGrab = await page.evaluate(() => {
        const g = document.querySelector('.categorize-modal > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, tagGrab, { x: tagGrab.x, y: tagGrab.y + 150 }, { holdMs: 400 })
      await waitReleased(page)
      const tagClosed = (await page.locator('.categorize-modal').count()) === 0
      check(
        `Phone trays (${theme} 390): Tag picker is flush tray, ignores drag in text field or scrolled list, closes on handle drag`,
        Boolean(
          tagShape &&
            tagShape.edges === '0 0 0' &&
            tagShape.corners === '24px 24px 0px 0px' &&
            tagShape.lines === '1px 0px 0px 0px' &&
            tagShape.grabOk &&
            tagShape.scrimOk &&
            tagShape.pageInert &&
            stillOpenAfterFieldDrag &&
            stillOpenAfterScrolledDrag &&
            tagClosed
        ),
        JSON.stringify({ tagShape, stillOpenAfterFieldDrag, stillOpenAfterScrolledDrag, tagClosed })
      )

      // 19e. Bottom dock exemption (selection bar stays floating inset card with NO grab handle)
      const dockExempt = await page.evaluate(() => {
        const bar = document.querySelector('.bottom-dock .selection-bar')
        if (!bar) return null
        const r = bar.getBoundingClientRect()
        const cs = getComputedStyle(bar)
        return {
          left: Math.round(r.left),
          right: Math.round(innerWidth - r.right),
          bottom: Math.round(innerHeight - r.bottom),
          bottomRadius: Number.parseFloat(cs.borderBottomLeftRadius),
          bottomBorder: Number.parseFloat(cs.borderBottomWidth),
          grab: Boolean(bar.querySelector('.sheet-grab')),
        }
      })
      check(
        `Phone trays (${theme} 390): bottom dock selection bar stays floating card (inset 16 px, rounded bottom, no grab handle)`,
        Boolean(
          dockExempt &&
            dockExempt.left === 16 &&
            dockExempt.right === 16 &&
            dockExempt.bottom >= 16 &&
            dockExempt.bottomRadius > 0 &&
            dockExempt.bottomBorder > 0 &&
            !dockExempt.grab
        ),
        JSON.stringify(dockExempt)
      )
      await page.locator('.selection-bar').getByRole('button', { name: 'Clear selection' }).click()
      await page.locator('.selection-bar').waitFor({ state: 'detached' })

      // 19f. Ordinary modal (New folder) flush tray at 390 px, centered with no grab at 700 px, closes on drag at 390 px
      await page.locator('.drive-actions button[aria-label="New folder"]').click()
      await page.locator('.new-folder-modal').waitFor()
      await settle(page)
      const modal390 = await readTrayShape(page, '.new-folder-modal', '.modal-backdrop')
      await page.setViewportSize({ width: 700, height: 844 })
      await frame(page)
      const modal700 = await readTrayShape(page, '.new-folder-modal', '.modal-backdrop')
      await page.setViewportSize({ width: 390, height: 844 })
      await frame(page)
      const modalGrab = await page.evaluate(() => {
        const g = document.querySelector('.new-folder-modal > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, modalGrab, { x: modalGrab.x, y: modalGrab.y + 150 }, { touch: true, holdMs: 400 })
      await waitReleased(page)
      const modalClosed = (await page.locator('.new-folder-modal').count()) === 0
      check(
        `Phone trays (${theme}): New folder modal is flush tray with .sheet-grab at 390 px, centered with 0 grabs at 700 px, closes on touch drag`,
        Boolean(
          modal390 &&
            modal390.edges === '0 0 0' &&
            modal390.corners === '24px 24px 0px 0px' &&
            modal390.lines === '1px 0px 0px 0px' &&
            modal390.grabOk &&
            modal700 &&
            modal700.grabs === 0 &&
            modal700.edges !== '0 0 0' &&
            modalClosed
        ),
        JSON.stringify({ modal390, modal700, modalClosed })
      )

      // 19g. Preview modal at 390 px is full-screen 100dvh, square corners, NO grab handle
      await page.locator('.file-table tbody tr .fname-btn').first().dblclick()
      await page.locator('.preview-modal').waitFor()
      await settle(page)
      const preview390 = await readTrayShape(page, '.preview-modal', '.modal-backdrop')
      await page.keyboard.press('Escape')
      await page.locator('.preview-modal').waitFor({ state: 'detached' })
      check(
        `Phone trays (${theme} 390): Preview modal fills viewport with 0px corners and NO grab handle`,
        Boolean(
          preview390 &&
            preview390.grabs === 0 &&
            preview390.corners === '0px 0px 0px 0px' &&
            preview390.edges === '0 0 0'
        ),
        JSON.stringify(preview390)
      )

      // 19h. Settings: Language select flush tray + focus-revealing close button + a.btn:hover has no underline
      await page.locator('.header .nav-toggle').click()
      await page.locator('.sidebar.open').waitFor()
      await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
      await page.locator('#appearance .lang-select .ui-select-trigger').waitFor()
      await page.locator('#appearance .lang-select .ui-select-trigger').click()
      await page.locator('.ui-select-sheet').waitFor()
      await settle(page)
      const langCloseHidden = await page.evaluate(() => {
        const btn = document.querySelector('.ui-select-sheet [data-action="close-select"]')
        if (!btn) return null
        const r = btn.getBoundingClientRect()
        return {
          inDialog: Boolean(btn.closest('[role="dialog"][aria-modal="true"]')),
          label: btn.getAttribute('aria-label'),
          w: r.width,
          h: r.height,
        }
      })
      await page.locator('.ui-select-sheet [data-action="close-select"]').focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Shift+Tab')
      const langCloseFocused = await page.evaluate(() => {
        const btn = document.querySelector('.ui-select-sheet [data-action="close-select"]')
        if (!btn) return null
        const r = btn.getBoundingClientRect()
        return {
          active: document.activeElement === btn,
          focusVisible: btn.matches(':focus-visible'),
          w: r.width,
          h: r.height,
        }
      })
      await page.keyboard.press('Enter')
      await page.locator('.ui-select-sheet').waitFor({ state: 'detached' })
      const langClosedByKey = await page.evaluate(() =>
        Boolean(document.activeElement?.classList.contains('ui-select-trigger'))
      )
      check(
        `Tray close (${theme} 390): Language select holds visually hidden close button that reveals on keyboard focus and closes on Enter`,
        Boolean(
          langCloseHidden?.inDialog &&
            langCloseHidden.label === 'Close Language' &&
            langCloseHidden.w <= 1.5 &&
            langCloseHidden.h <= 1.5 &&
            langCloseFocused?.active &&
            langCloseFocused.focusVisible &&
            langCloseFocused.w >= 43.5 &&
            langCloseFocused.h >= 43.5 &&
            langClosedByKey
        ),
        JSON.stringify({ langCloseHidden, langCloseFocused, langClosedByKey })
      )

      await page.locator('#appearance .lang-select .ui-select-trigger').click()
      await page.locator('.ui-select-sheet').waitFor()
      await settle(page)
      const langShape = await readTrayShape(page, '.ui-select-sheet', '.sheet-backdrop')
      const langGrab = await page.evaluate(() => {
        const g = document.querySelector('.ui-select-sheet > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, langGrab, { x: langGrab.x, y: langGrab.y + 150 }, { holdMs: 400 })
      await waitReleased(page)
      const langClosed = (await page.locator('.ui-select-sheet').count()) === 0
      check(
        `Phone trays (${theme} 390): Language select is flush tray with unified .sheet-grab and closes on drag`,
        Boolean(
          langShape &&
            langShape.edges === '0 0 0' &&
            langShape.corners === '24px 24px 0px 0px' &&
            langShape.lines === '1px 0px 0px 0px' &&
            langShape.grabOk &&
            langClosed
        ),
        JSON.stringify({ langShape, langClosed })
      )

      const faucetLink = page.locator('#network a.btn').first()
      await faucetLink.scrollIntoViewIfNeeded()
      await faucetLink.hover()
      const linkUnderline = await faucetLink.evaluate((a) => ({
        hovered: a.matches(':hover'),
        line: getComputedStyle(a).textDecorationLine,
      }))
      check(
        `a.btn:hover (${theme}): anchor button never underlines on hover`,
        linkUnderline.hovered && linkUnderline.line === 'none',
        JSON.stringify(linkUnderline)
      )

      // 19i. Assistant flush tray + hidden phone close button + cross-origin iframe header drag bridge
      await page.locator('.header .nav-toggle').click()
      await page.locator('.sidebar.open').waitFor()
      await page.locator('.sidebar .nav-item.narrow-only').click()
      await page.locator('#assist-panel.open').waitFor()
      await settle(page)
      const askShape = await readTrayShape(page, '#assist-panel.open', '.assist-scrim')
      const askFrame = page.frameLocator('#assist-panel iframe')
      await askFrame.locator('header.top').waitFor()
      const askFrameCloseHidden = await askFrame.locator('header.top > .tray-close').evaluate((btn) => {
        const r = btn.getBoundingClientRect()
        return {
          layout: document.documentElement.dataset.layout,
          label: btn.getAttribute('aria-label'),
          w: r.width,
          h: r.height,
        }
      })
      const askHeaderPoint = await page.evaluate(() => {
        const iframe = document.querySelector('#assist-panel iframe').getBoundingClientRect()
        return { x: iframe.left + 80, y: iframe.top + 28 }
      })
      // Short 20 px drag on iframe .top header moves parent tray via 0ga:drag and snaps back cleanly
      const midAsk = await cdpDrag(
        cdp,
        askHeaderPoint,
        { x: askHeaderPoint.x, y: askHeaderPoint.y + 20 },
        {
          holdMs: 400,
          onHeld: async () => {
            await page.waitForTimeout(120)
            return page.evaluate(() => {
              const p = document.querySelector('#assist-panel')
              return {
                y: Math.round(new DOMMatrix(getComputedStyle(p).transform).m42),
                moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
                bridged: p?.classList.contains('sheet-bridged') ?? false,
              }
            })
          },
        }
      )
      await waitReleased(page)
      const askStayedOpenAfterShort = await page.evaluate(() => ({
        open: Boolean(document.querySelector('#assist-panel.open')),
        moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
      }))
      // Long 170 px drag on iframe .top header closes parent tray via 0ga:drag bridge
      await cdpDrag(cdp, askHeaderPoint, { x: askHeaderPoint.x, y: askHeaderPoint.y + 170 }, { holdMs: 400 })
      await page.waitForFunction(() => !document.querySelector('#assist-panel.open'), null, { timeout: 2000 }).catch(() => {})
      await waitReleased(page)
      const askClosedByHeaderDrag = (await page.locator('#assist-panel.open').count()) === 0
      check(
        `Phone trays (${theme} 390): Assistant hides × on phone, tracks and snaps back on short iframe header drag, and closes via 0ga:drag bridge`,
        Boolean(
          askShape &&
            askShape.edges === '0 0 0' &&
            askShape.corners === '24px 24px 0px 0px' &&
            askShape.lines === '1px 0px 0px 0px' &&
            askShape.grabOk &&
            askShape.scrimOk &&
            askShape.pageInert &&
            askFrameCloseHidden.layout === 'phone' &&
            askFrameCloseHidden.w <= 1.5 &&
            askFrameCloseHidden.h <= 1.5 &&
            midAsk &&
            midAsk.y >= 10 &&
            midAsk.moving === 2 &&
            midAsk.bridged &&
            askStayedOpenAfterShort.open &&
            askStayedOpenAfterShort.moving === 0 &&
            askClosedByHeaderDrag
        ),
        JSON.stringify({ askShape, askFrameCloseHidden, midAsk, askStayedOpenAfterShort, askClosedByHeaderDrag })
      )

      // 19j. Reduced motion: drag release closes immediately with moving === 0
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.locator('.header .nav-toggle').click()
      await page.locator('.sidebar.open').waitFor()
      await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
      await page.locator('.file-table tbody tr').first().waitFor()
      await rowKebab.click()
      await page.locator('.menu-anchor > .action-menu').waitFor()
      const rmGrab = await page.evaluate(() => {
        const g = document.querySelector('.menu-anchor > .action-menu > .sheet-grab').getBoundingClientRect()
        return { x: g.left + g.width / 2, y: g.top + g.height / 2 }
      })
      await cdpDrag(cdp, rmGrab, { x: rmGrab.x, y: rmGrab.y + 150 }, { holdMs: 400 })
      const rmState = await page.evaluate(async () => {
        await new Promise((done) => requestAnimationFrame(done))
        return {
          open: Boolean(document.querySelector('.menu-anchor > .action-menu')),
          moving: document.querySelectorAll('.sheet-moving, .scrim-moving').length,
        }
      })
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      check(
        `Swipe-down-to-close (${theme} 390): prefers-reduced-motion closes immediately with moving === 0`,
        !rmState.open && rmState.moving === 0,
        JSON.stringify(rmState)
      )

      // 19k. Share step 1 keeps paired Cancel visible; step 2 hides Done (.tray-close), fills Copy link and close, reveals Done on Tab, and closes on Enter
      await rowKebab.click()
      await page.locator('.menu-anchor > .action-menu').waitFor()
      await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Share' }).click()
      await page.locator('.share-view').waitFor()
      await settle(page)
      const shareStep1Cancel = await page.evaluate(() => {
        const btn = document.querySelector('.share-view .modal-actions .btn:not(.primary)')
        const r = btn?.getBoundingClientRect()
        return r ? { w: Math.round(r.width), h: Math.round(r.height) } : null
      })
      await page.locator('.share-view').getByRole('button', { name: 'Create link' }).click()
      await page.locator('.share-view').getByRole('button', { name: 'Copy link and close' }).waitFor()
      await frame(page)
      const shareStep2 = await page.evaluate(() => {
        const actions = document.querySelector('.share-view .modal-actions')
        const done = actions?.querySelector('.tray-close')
        const copy = actions?.querySelector('.btn.primary')
        if (!actions || !done || !copy) return null
        const ar = actions.getBoundingClientRect()
        const dr = done.getBoundingClientRect()
        const cr = copy.getBoundingClientRect()
        return {
          inDialog: Boolean(done.closest('[role="dialog"][aria-modal="true"]')),
          doneW: dr.width,
          doneH: dr.height,
          copyFillsRow: cr.width >= ar.width - 2,
          copyW: Math.round(cr.width),
          actionsW: Math.round(ar.width),
        }
      })
      await page.locator('.share-view .share-link-box input').focus()
      await page.keyboard.press('Tab')
      const shareDoneFocused = await page.evaluate(() => {
        const done = document.querySelector('.share-view .modal-actions .tray-close')
        if (!done) return null
        const r = done.getBoundingClientRect()
        return {
          active: document.activeElement === done,
          focusVisible: done.matches(':focus-visible'),
          w: Math.round(r.width),
          h: Math.round(r.height),
        }
      })
      await page.keyboard.press('Enter')
      await page.locator('.share-view').waitFor({ state: 'detached' })
      check(
        `Tray close (${theme} 390): Share step 1 keeps Cancel visible; step 2 hides Done, expands Copy link and close, reveals Done on Tab, and closes on Enter`,
        Boolean(
          shareStep1Cancel &&
            shareStep1Cancel.w >= 44 &&
            shareStep1Cancel.h >= 44 &&
            shareStep2?.inDialog &&
            shareStep2.doneW <= 1.5 &&
            shareStep2.doneH <= 1.5 &&
            shareStep2.copyFillsRow &&
            shareDoneFocused?.active &&
            shareDoneFocused.focusVisible &&
            shareDoneFocused.w >= 44 &&
            shareDoneFocused.h >= 44
        ),
        JSON.stringify({ shareStep1Cancel, shareStep2, shareDoneFocused })
      )

      await ctx.close()
    }
  }

  // 20. Boot Gate + BootSplash: returning-session reload shows minimal brand splash and
  // settles directly to the terminal screen with zero intermediate onboarding flashes.
  {
    // 20a. First-time and explicitly disconnected visitors bypass BootSplash straight to Welcome
    for (const mode of ['fresh', 'disconnected']) {
      const state = new OfflineState()
      const wallet = ethers.Wallet.createRandom()
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
      const page = await ctx.newPage()
      watch(page)
      await attachOfflineHarness(ctx, page, wallet, state)
      await page.addInitScript(
        ({ m }) => {
          localStorage.setItem('0gdrive:theme', 'dark')
          if (m === 'disconnected') {
            localStorage.setItem('0gdrive:wallet', 'injected')
            localStorage.setItem('0gdrive:disconnected', '1')
          }
          window.__seenSplash = false
          const checkSplash = () => {
            if (document.querySelector('.boot-splash')) window.__seenSplash = true
          }
          new MutationObserver(checkSplash).observe(document, { childList: true, subtree: true })
        },
        { m: mode }
      )
      await page.goto(server.url)
      await page.locator('#welcome-title').waitFor({ timeout: 15_000 })
      const info = await page.evaluate(() => ({
        seenSplash: Boolean(window.__seenSplash),
        title: document.querySelector('#welcome-title')?.textContent?.trim() ?? '',
      }))
      check(
        `Boot Gate (${mode}): bypasses BootSplash directly to Welcome`,
        !info.seenSplash && info.title.includes('Your files'),
        JSON.stringify(info)
      )
      await ctx.close()
    }

    // 20b. Returning-session reload with matching local key settles straight to DriveWorkspace
    // with zero intermediate onboarding step flashes and no reveal animation.
    for (const cfg of [
      { theme: 'dark', width: 1280, height: 900 },
      { theme: 'light', width: 390, height: 844 },
    ]) {
      const state = new OfflineState()
      const wallet = ethers.Wallet.createRandom()
      const seeded = await seedDriveInState(wallet, state, { withFiles: true })
      const ctx = await browser.newContext({
        viewport: { width: cfg.width, height: cfg.height },
        colorScheme: cfg.theme,
      })
      const page = await ctx.newPage()
      watch(page)
      await attachOfflineHarness(ctx, page, wallet, state)
      await page.addInitScript(
        ({ addr, key, t }) => {
          localStorage.setItem('0gdrive:smart-search', 'off')
          localStorage.setItem('0gdrive:layout', 'list')
          localStorage.setItem('0gdrive:theme', t)
          localStorage.setItem('0gdrive:wallet', 'injected')
          localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
          window.__bootLog = []
          const record = () => {
            const log = window.__bootLog
            if (document.querySelector('.boot-splash') && log[log.length - 1] !== 'boot-splash') {
              log.push('boot-splash')
            }
            if (document.querySelector('#welcome-title') && !log.includes('welcome')) {
              log.push('welcome')
            }
            const stepTitle = document.querySelector('.step-card h1')?.textContent?.trim()
            if (stepTitle && !log.includes(`step:${stepTitle}`)) {
              log.push(`step:${stepTitle}`)
            }
            if (document.querySelector('.workspace-panes') && !log.includes('drive')) {
              log.push('drive')
            }
            if (document.querySelector('.drive-entering') && !log.includes('drive-entering')) {
              log.push('drive-entering')
            }
          }
          new MutationObserver(record).observe(document, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['class'],
          })
        },
        { addr: wallet.address, key: seeded.masterKeyHex, t: cfg.theme }
      )
      await page.goto(server.url)
      await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
      const bootLog = await page.evaluate(() => window.__bootLog)
      const flashedIntermediate = bootLog.some((e) => e === 'welcome' || e.startsWith('step:'))
      check(
        `Boot Gate (${cfg.theme} ${cfg.width}): returning reload lands directly on Drive with zero onboarding flashes and no reveal fade`,
        bootLog.includes('drive') && !flashedIntermediate && !bootLog.includes('drive-entering'),
        JSON.stringify(bootLog)
      )
      await ctx.close()
    }

    // 20c. Returning-session reload without local key settles straight to "Sign in to 0G Storage"
    // with zero Welcome or "Looking for your drive" flash.
    {
      const state = new OfflineState()
      const wallet = ethers.Wallet.createRandom()
      await seedDriveInState(wallet, state, { withFiles: true })
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
      const page = await ctx.newPage()
      watch(page)
      await attachOfflineHarness(ctx, page, wallet, state)
      await page.addInitScript(() => {
        localStorage.setItem('0gdrive:theme', 'dark')
        localStorage.setItem('0gdrive:wallet', 'injected')
        window.__unlockLog = []
        const record = () => {
          const log = window.__unlockLog
          if (document.querySelector('#welcome-title') && !log.includes('welcome')) log.push('welcome')
          const stepTitle = document.querySelector('.step-card h1')?.textContent?.trim()
          if (stepTitle && !log.includes(stepTitle)) log.push(stepTitle)
        }
        new MutationObserver(record).observe(document, { childList: true, subtree: true })
      })
      await page.goto(server.url)
      await page.locator('.step-card h1').waitFor({ timeout: 20_000 })
      const unlockLog = await page.evaluate(() => window.__unlockLog)
      check(
        'Boot Gate (no local key): settles directly to Sign in with zero Welcome or Looking flash',
        unlockLog.length === 1 && !unlockLog.includes('welcome') && !unlockLog.includes('Looking for your drive'),
        JSON.stringify(unlockLog)
      )
      await ctx.close()
    }

    // 20d. BootSplash stages (quiet -> status at 350 ms -> stalled at 7000 ms), centered logo with
    // 0 px shift across stages, 44x44 px Start over target, and Start over escape hatch preserving keys.
    for (const cfg of [
      { theme: 'dark', width: 1280, height: 900 },
      { theme: 'light', width: 390, height: 844 },
    ]) {
      const state = new OfflineState()
      const wallet = ethers.Wallet.createRandom()
      const seeded = await seedDriveInState(wallet, state, { withFiles: true })
      const ctx = await browser.newContext({
        viewport: { width: cfg.width, height: cfg.height },
        colorScheme: cfg.theme,
      })
      const page = await ctx.newPage()
      watch(page)
      await page.clock.install()
      await attachOfflineHarness(ctx, page, wallet, state)
      // Hold eth_accounts pending so BootSplash stays mounted across all three stages
      await page.addInitScript(
        ({ addr, key, t }) => {
          localStorage.setItem('0gdrive:smart-search', 'off')
          localStorage.setItem('0gdrive:theme', t)
          localStorage.setItem('0gdrive:wallet', 'injected')
          localStorage.setItem('0gdrive:masterkey:' + addr.toLowerCase(), key)
          const orig = window.ethereum?.request?.bind(window.ethereum)
          if (window.ethereum && orig) {
            window.ethereum.request = (args) => {
              if (args?.method === 'eth_accounts') return new Promise(() => {})
              return orig(args)
            }
          }
        },
        { addr: wallet.address, key: seeded.masterKeyHex, t: cfg.theme }
      )
      await page.goto(server.url)
      await page.locator('.boot-splash').waitFor({ timeout: 15_000 })

      const measureSplash = () =>
        page.evaluate(() => {
          const root = document.querySelector('.boot-splash')
          const logo = root?.querySelector('.boot-splash-logo')
          const mark = root?.querySelector('.logo-mark')
          const status = root?.querySelector('.boot-splash-status')
          const esc = root?.querySelector('.boot-splash-escape')
          if (!root || !logo || !mark || !status || !esc) return null
          const lr = logo.getBoundingClientRect()
          const mr = mark.getBoundingClientRect()
          const er = esc.getBoundingClientRect()
          return {
            stage: root.getAttribute('data-boot-stage'),
            hasHeader: Boolean(document.querySelector('.header')),
            hasPreview: Boolean(document.querySelector('.sample-drive')),
            h1Text: root.querySelector('h1.sr-only')?.textContent?.trim() ?? '',
            logoCenterX: lr.left + lr.width / 2,
            logoCenterY: lr.top + lr.height / 2,
            winCenterX: window.innerWidth / 2,
            winCenterY: window.innerHeight / 2,
            markH: Math.round(mr.height),
            statusText: status.textContent ?? '',
            statusOpacity: Number.parseFloat(getComputedStyle(status).opacity),
            escVisibility: getComputedStyle(esc).visibility,
            escW: Math.round(er.width),
            escH: Math.round(er.height),
          }
        })

      const finishTransitions = () =>
        page.evaluate(() => {
          for (const a of document.getAnimations()) {
            if (a.effect?.getTiming().iterations !== Number.POSITIVE_INFINITY) a.finish()
          }
        })

      const q = await measureSplash()
      await page.clock.fastForward(400)
      await finishTransitions()
      const s = await measureSplash()
      await page.clock.fastForward(6700)
      await finishTransitions()
      const st = await measureSplash()

      const logoShiftX = q && s && st ? Math.max(Math.abs(q.logoCenterX - s.logoCenterX), Math.abs(q.logoCenterX - st.logoCenterX)) : 99
      const logoShiftY = q && s && st ? Math.max(Math.abs(q.logoCenterY - s.logoCenterY), Math.abs(q.logoCenterY - st.logoCenterY)) : 99
      const centered =
        q &&
        Math.abs(q.logoCenterX - q.winCenterX) <= 1.5 &&
        Math.abs(q.logoCenterY - q.winCenterY) <= 1.5

      check(
        `BootSplash (${cfg.theme} ${cfg.width}): quiet -> status (350 ms) -> stalled (7000 ms), centered 40 px logo with 0 px shift, 44 px Start over`,
        Boolean(
          q &&
            s &&
            st &&
            !q.hasHeader &&
            !q.hasPreview &&
            q.h1Text === '0G Drive' &&
            centered &&
            q.markH >= 38 &&
            q.markH <= 42 &&
            q.stage === 'quiet' &&
            q.statusText === '' &&
            q.escVisibility === 'hidden' &&
            s.stage === 'status' &&
            s.statusText === 'Opening your drive…' &&
            s.escVisibility === 'hidden' &&
            st.stage === 'stalled' &&
            st.escVisibility === 'visible' &&
            st.escW >= 44 &&
            st.escH >= 44 &&
            logoShiftX <= 1 &&
            logoShiftY <= 1
        ),
        JSON.stringify({ q, s, st, logoShiftX, logoShiftY })
      )

      // Click Start over: lands on Welcome, sets disconnected flag, deletes no master key
      await page.locator('.boot-splash-escape').click()
      await page.locator('#welcome-title').waitFor({ timeout: 10_000 })
      const afterEscape = await page.evaluate(
        ({ addr }) => ({
          disconnected: localStorage.getItem('0gdrive:disconnected'),
          keyKept: Boolean(localStorage.getItem('0gdrive:masterkey:' + addr.toLowerCase())),
          welcome: document.querySelector('#welcome-title')?.textContent?.trim() ?? '',
        }),
        { addr: wallet.address }
      )
      check(
        `BootSplash (${cfg.theme} ${cfg.width}): Start over opens Welcome, sets disconnected flag, and deletes no data`,
        afterEscape.disconnected === '1' && afterEscape.keyKept && afterEscape.welcome.includes('Your files'),
        JSON.stringify(afterEscape)
      )

      await ctx.close()
    }

    // 20e. Returning-session loadDrive() failure exits BootSplash to the Try again recovery card
    // without looping infinitely, and recovers cleanly when Try again is clicked.
    {
      const state = new OfflineState()
      const wallet = ethers.Wallet.createRandom()
      const seeded = await seedDriveInState(wallet, state, { withFiles: true })
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
      const page = await ctx.newPage()
      watch(page)
      await attachOfflineHarness(ctx, page, wallet, state)
      // Let checkBackup's first /v1/files succeed so adoptCard runs and initDrive starts, then return
      // malformed JSON on loadDrive()'s /v1/files so loadDrive() throws without a browser 5xx log.
      let listCalls = 0
      let failLoadDrive = true
      await ctx.route('https://galileo-storage-v2-relayer.0g.ai/v1/files**', async (route) => {
        listCalls++
        if (failLoadDrive && listCalls >= 2) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{',
          })
        }
        return route.fallback()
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
      await page.locator('.step-card').getByRole('button', { name: 'Try again' }).waitFor({ timeout: 20_000 })
      const callsAtError = listCalls
      await new Promise((r) => setTimeout(r, 400))
      const callsAfterPause = listCalls
      const errorCard = await page.evaluate(() => ({
        title: document.querySelector('.step-card h1')?.textContent?.trim() ?? '',
        error: document.querySelector('#backup-check-error')?.textContent?.trim() ?? '',
        hasTryAgain: Boolean(
          Array.from(document.querySelectorAll('.step-card button')).find(
            (b) => b.textContent?.trim() === 'Try again' && !b.hasAttribute('disabled')
          )
        ),
        hasSplash: Boolean(document.querySelector('.boot-splash')),
      }))
      failLoadDrive = false
      await page.locator('.step-card').getByRole('button', { name: 'Try again' }).click()
      await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })
      const recovered = await page.evaluate(() => Boolean(document.querySelector('.workspace-panes')))
      check(
        'Boot Gate (loadDrive failure): exits splash to Try again card, does not retry-loop, and recovers on click',
        !errorCard.hasSplash &&
          errorCard.hasTryAgain &&
          errorCard.error.length > 0 &&
          callsAfterPause === callsAtError &&
          recovered,
        JSON.stringify({ errorCard, callsAtError, callsAfterPause, recovered })
      )
      await ctx.close()
    }
  }
}
