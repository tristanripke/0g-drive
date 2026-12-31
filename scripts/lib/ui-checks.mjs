// Offline verification for the 0g.ai web UI: layout widths, hairline tiers,
// file-type badges, icon strokes, row actions, Trash desktop layout, wallet
// picker, row/tile interactions, internal drag-and-drop, and WAI-ARIA keyboard contracts.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'

const frame = (page) =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))

export async function runUiChecks({ browser, server, check, watch, attachAssistantRoutes }) {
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

  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openDrive({ width: 1280, height: 900 }, { theme, assistant: true })

    // 1. Hairline tiers: --border-soft on Testnet badge, search bar at rest (keeping --panel bg),
    // main card, and phone nav-toggle; --border on sidebar dividers and floating menus.
    const hairlines = await page.evaluate(() => {
      const resolveColor = (expr) => {
        const probe = document.createElement('span')
        probe.style.color = expr
        document.body.append(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
      }
      const soft = resolveColor('var(--border-soft)')
      const base = resolveColor('var(--border)')
      const panel = resolveColor('var(--panel)')
      const testnet = document.querySelector('.status-pills .status-pill')
      const search = document.querySelector('.header .searchbox')
      const card = document.querySelector('.content')
      const newRule = document.querySelector('.nav-rule')
      const navEndBefore = getComputedStyle(document.querySelector('.nav-end'), '::before').borderTopColor
      return {
        soft,
        base,
        panel,
        testnetBorder: testnet ? getComputedStyle(testnet).borderTopColor : null,
        searchBorder: search ? getComputedStyle(search).borderTopColor : null,
        searchBg: search ? getComputedStyle(search).backgroundColor : null,
        cardBorder: card ? getComputedStyle(card).borderTopColor : null,
        newRuleBorder: newRule ? getComputedStyle(newRule).borderTopColor : null,
        navEndBorder: navEndBefore,
      }
    })
    check(
      `Hairline tiers (${theme} 1280): --border-soft on Testnet, search bar (keeping --panel bg), main card; --border on sidebar dividers`,
      hairlines.testnetBorder === hairlines.soft &&
        hairlines.searchBorder === hairlines.soft &&
        hairlines.searchBg === hairlines.panel &&
        hairlines.cardBorder === hairlines.soft &&
        hairlines.newRuleBorder === hairlines.base &&
        hairlines.navEndBorder === hairlines.base,
      JSON.stringify(hairlines)
    )

    // 2. High-contrast 28 px file-type badges & 28 px row folder icons + stroke weights + updated icons
    const badgesAndIcons = await page.evaluate(() => {
      const parse = (s) => {
        const m = /rgba?\(([^)]+)\)/.exec(s || '')
        if (!m) return null
        const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
        return { r, g, b, a }
      }
      const over = (top, under) => ({
        r: top.r * top.a + under.r * (1 - top.a),
        g: top.g * top.a + under.g * (1 - top.a),
        b: top.b * top.a + under.b * (1 - top.a),
        a: 1,
      })
      const lum = (c) =>
        [c.r, c.g, c.b]
          .map((raw) => {
            const v = raw / 255
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
          })
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
      const ratio = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
        return (hi + 0.05) / (lo + 0.05)
      }
      const panelBg = parse(getComputedStyle(document.querySelector('.content')).backgroundColor)
      const badges = [...document.querySelectorAll('.item-name > .ficon[data-family]')].map((svg) => {
        const rect = svg.querySelector('.ficon-bg')
        const path = svg.querySelector('.ficon-glyph')
        const fill = parse(getComputedStyle(rect).fill)
        const opacity = Number.parseFloat(getComputedStyle(rect).fillOpacity)
        const bg = over({ ...fill, a: opacity }, panelBg)
        const ink = parse(getComputedStyle(path).stroke)
        const scs = getComputedStyle(svg)
        const sw = getComputedStyle(path).strokeWidth.replace(/^calc\(/, '')
        return {
          family: svg.dataset.family,
          w: Math.round(Number.parseFloat(scs.width)),
          h: Math.round(Number.parseFloat(scs.height)),
          stroke: Number.parseFloat(sw),
          ratio: Number(ratio(ink, bg).toFixed(2)),
        }
      })
      const folderSvg = document.querySelector('.folder-row .folder-open > svg')
      const folderCs = folderSvg ? getComputedStyle(folderSvg) : null
      const askPath = document.querySelector('.header .ask-btn svg path')?.getAttribute('d') ?? ''
      const askStroke = Number.parseFloat(getComputedStyle(document.querySelector('.header .ask-btn svg')).strokeWidth)
      const actBtn = [...document.querySelectorAll('.sidebar .nav-item')].find((b) => /Activity/.test(b.textContent || ''))
      const actPath = actBtn?.querySelector('svg path')?.getAttribute('d') ?? ''
      const actStroke = actBtn ? Number.parseFloat(getComputedStyle(actBtn.querySelector('svg')).strokeWidth) : 0
      const shareBtn = document.querySelector('.file-table tbody tr .row-act-icons button[aria-label="Share"]')
      const sharePath = shareBtn?.querySelector('svg path')?.getAttribute('d') ?? ''
      const shareStroke = shareBtn ? Number.parseFloat(getComputedStyle(shareBtn.querySelector('svg')).strokeWidth) : 0
      const kebabCircles = [...document.querySelectorAll('.file-table tbody tr .row-more-btn .more-btn svg circle')].slice(0, 3).map((c) => [
        c.getAttribute('cx'),
        c.getAttribute('cy'),
      ])
      return {
        badges,
        folderW: folderCs ? Math.round(Number.parseFloat(folderCs.width)) : 0,
        folderH: folderCs ? Math.round(Number.parseFloat(folderCs.height)) : 0,
        askPath,
        askStroke,
        actPath,
        actStroke,
        sharePath,
        shareStroke,
        kebabCircles,
      }
    })
    const minRatio = theme === 'light' ? 5.11 : 6.44
    check(
      `Badges & icons (${theme}): 28 px badges & row folders, glyph contrast >= ${minRatio}, 1.5 stroke, updated Ask/Activity/Share/kebab`,
      badgesAndIcons.badges.length > 0 &&
        badgesAndIcons.badges.every((b) => b.w === 28 && b.h === 28 && Math.abs(b.stroke - 1.25 / 0.6) < 0.05 && b.ratio >= minRatio) &&
        badgesAndIcons.folderW === 28 &&
        badgesAndIcons.folderH === 28 &&
        badgesAndIcons.askPath === 'M4 5h16v11H9l-5 4z' &&
        badgesAndIcons.askStroke === 1.5 &&
        badgesAndIcons.actPath === 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 7v5l3 2' &&
        badgesAndIcons.actStroke === 1.5 &&
        badgesAndIcons.sharePath.startsWith('M10 11a3.5 3.5') &&
        badgesAndIcons.shareStroke === 1.5 &&
        JSON.stringify(badgesAndIcons.kebabCircles) === JSON.stringify([['12', '5'], ['12', '12'], ['12', '19']]),
      JSON.stringify(badgesAndIcons)
    )

    // 3. Row actions at rest (opacity: 0, pointer-events: none, NOT visibility: hidden),
    // hover reveal (4 actions + kebab, no inline Move to trash), focus-within reveal, and width tiers
    await page.mouse.move(1, 1)
    await frame(page)
    const restState = await page.evaluate(() => {
      const row = document.querySelector('.file-table tbody tr')
      const icons = row?.querySelector('.row-act-icons')
      const more = row?.querySelector('.row-more-btn')
      const ics = icons ? getComputedStyle(icons) : null
      const mcs = more ? getComputedStyle(more) : null
      const labels = [...(icons?.querySelectorAll('button') ?? [])].map((b) => b.getAttribute('aria-label'))
      const folderLabels = [...document.querySelectorAll('.folder-row .row-act-icons button')].slice(0, 5).map((b) => b.getAttribute('aria-label'))
      return {
        opacity: ics?.opacity,
        pointerEvents: ics?.pointerEvents,
        visibility: ics?.visibility,
        moreDisplay: mcs?.display,
        labels,
        folderLabels: [...new Set(folderLabels)],
      }
    })
    const firstRow = page.locator('.file-table tbody tr').first()
    await firstRow.hover()
    await frame(page)
    const hoverState = await firstRow.locator('.row-act-icons').evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      pointerEvents: getComputedStyle(el).pointerEvents,
      visibleCount: [...el.querySelectorAll('button')].filter((b) => getComputedStyle(b).display !== 'none').length,
    }))
    await page.mouse.move(1, 1)
    await firstRow.locator('.row-act-icons button').first().focus()
    await frame(page)
    const focusState = await firstRow.locator('.row-act-icons').evaluate((el) => ({
      opacity: getComputedStyle(el).opacity,
      pointerEvents: getComputedStyle(el).pointerEvents,
    }))
    // Test 660..819px tier (files container ~740px at viewport 1020px) and <660px tier (viewport 860px)
    await page.setViewportSize({ width: 1020, height: 900 })
    await frame(page)
    const tierMid = await page.evaluate(() => {
      const filesW = Math.round(document.querySelector('.files-pane')?.getBoundingClientRect().width ?? 0)
      const btns = [...document.querySelectorAll('.file-table tbody tr:first-child .row-act-icons button')].filter(
        (b) => getComputedStyle(b).display !== 'none'
      )
      return { filesW, visibleCount: btns.length, labels: btns.map((b) => b.getAttribute('aria-label')) }
    })
    await page.setViewportSize({ width: 860, height: 900 })
    await frame(page)
    const tierNarrow = await page.evaluate(() => {
      const filesW = Math.round(document.querySelector('.files-pane')?.getBoundingClientRect().width ?? 0)
      const iconsDisplay = getComputedStyle(document.querySelector('.file-table tbody tr .row-act-icons')).display
      const moreDisplay = getComputedStyle(document.querySelector('.file-table tbody tr .row-more-btn')).display
      return { filesW, iconsDisplay, moreDisplay }
    })
    await page.setViewportSize({ width: 1280, height: 900 })
    await frame(page)
    check(
      `Row actions (${theme}): rest opacity 0 + pointer-events none, hover & focus-within reveal 4 actions (no inline trash), tiers step 4 -> 2 -> 0`,
      restState.opacity === '0' &&
        restState.pointerEvents === 'none' &&
        restState.visibility !== 'hidden' &&
        restState.moreDisplay !== 'none' &&
        JSON.stringify(restState.labels) === JSON.stringify(['Download', 'Share', 'Move to…', 'Rename']) &&
        !restState.labels.includes('Move to trash') &&
        !restState.folderLabels.includes('Move to trash') &&
        hoverState.opacity === '1' &&
        hoverState.pointerEvents === 'auto' &&
        hoverState.visibleCount === 4 &&
        focusState.opacity === '1' &&
        focusState.pointerEvents === 'auto' &&
        tierMid.filesW >= 660 &&
        tierMid.filesW < 820 &&
        tierMid.visibleCount === 2 &&
        JSON.stringify(tierMid.labels) === JSON.stringify(['Download', 'Share']) &&
        tierNarrow.filesW < 660 &&
        tierNarrow.iconsDisplay === 'none' &&
        tierNarrow.moreDisplay !== 'none',
      JSON.stringify({ restState, hoverState, focusState, tierMid, tierNarrow })
    )

    // 4. Desktop Trash (>= 660 px fine pointer): two actions only (Restore, Delete forever), NO kebab overflow menu
    await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await page.locator('.files-pane.trash-view tbody tr').first().waitFor()
    const trashDesk = await page.evaluate(() => {
      const row = document.querySelector('.files-pane.trash-view tbody tr')
      const labels = [...(row?.querySelectorAll('.row-act-icons button') ?? [])].map((b) => b.getAttribute('aria-label'))
      const moreDisplay = row ? getComputedStyle(row.querySelector('.row-more-btn')).display : null
      return { labels, moreDisplay }
    })
    await page.setViewportSize({ width: 860, height: 900 })
    await frame(page)
    const trashNarrow = await page.evaluate(() => {
      const row = document.querySelector('.files-pane.trash-view tbody tr')
      const iconsDisplay = row ? getComputedStyle(row.querySelector('.row-act-icons')).display : null
      const moreDisplay = row ? getComputedStyle(row.querySelector('.row-more-btn')).display : null
      return { iconsDisplay, moreDisplay }
    })
    await page.setViewportSize({ width: 1280, height: 900 })
    await frame(page)
    check(
      `Trash layout (${theme}): desktop >= 660 px shows Restore + Delete forever with no kebab; narrow < 660 px shows kebab`,
      JSON.stringify(trashDesk.labels) === JSON.stringify(['Restore', 'Delete forever']) &&
        trashDesk.moreDisplay === 'none' &&
        trashNarrow.iconsDisplay === 'none' &&
        trashNarrow.moreDisplay !== 'none',
      JSON.stringify({ trashDesk, trashNarrow })
    )

    // 5. Return to My drive: row overflow menu multi-char typeahead ("re" -> Rename, "mo" -> Move to…) & Escape restore
    await page.locator('.sidebar').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('.file-table tbody tr').first().waitFor()
    const rowKebab = page.locator('.file-table tbody tr').first().locator('.row-more-btn .more-btn')
    const kebabLabel = await rowKebab.getAttribute('aria-label')
    await rowKebab.focus()
    await page.keyboard.press('ArrowDown')
    await page.locator('.menu-anchor > .action-menu').waitFor()
    const menuAria = await page.evaluate(() => {
      const btn = document.querySelector('.file-table tbody tr:first-child .row-more-btn .more-btn')
      const id = btn?.getAttribute('aria-controls')
      return {
        expanded: btn?.getAttribute('aria-expanded'),
        hasControls: Boolean(id && document.getElementById(id)),
        firstFocused: document.activeElement?.textContent?.trim(),
        hasMenuOpen: Boolean(document.querySelector('.file-table tbody tr.menu-open')),
      }
    })
    await page.keyboard.type('re')
    const typedRe = await page.evaluate(() => document.activeElement?.textContent?.trim())
    await page.keyboard.press('Escape')
    await page.locator('.menu-anchor > .action-menu').waitFor({ state: 'detached' })
    const afterEsc = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
    await page.keyboard.press('ArrowUp')
    await page.locator('.menu-anchor > .action-menu').waitFor()
    const openedLast = await page.evaluate(() => document.activeElement?.textContent?.trim())
    await page.keyboard.type('mo')
    const typedMo = await page.evaluate(() => document.activeElement?.textContent?.trim())
    await page.keyboard.press('Escape')
    await page.locator('.menu-anchor > .action-menu').waitFor({ state: 'detached' })
    check(
      `WAI-ARIA row overflow menu (${theme}): aria-expanded/controls, ArrowDown/Up open, 600ms multi-char typeahead, Escape focus restore`,
      menuAria.expanded === 'true' &&
        menuAria.hasControls &&
        menuAria.hasMenuOpen &&
        menuAria.firstFocused === 'Download' &&
        typedRe === 'Rename' &&
        afterEsc === kebabLabel &&
        openedLast === 'Move to trash' &&
        /^Move to/i.test(typedMo ?? ''),
      JSON.stringify({ menuAria, typedRe, afterEsc, openedLast, typedMo })
    )

    // 6. Tooltip Escape dismissal
    const tipBtn = page.locator('.file-table tbody tr').first().locator('.row-act-icons .tooltip-trigger').first()
    await tipBtn.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await frame(page)
    await page.keyboard.press('Escape')
    const tipDismissed = await tipBtn.evaluate((el) => el.classList.contains('tip-dismissed'))
    await page.keyboard.press('Tab')
    const tipCleared = await tipBtn.evaluate((el) => !el.classList.contains('tip-dismissed'))
    check(
      `WAI-ARIA tooltip Escape dismissal (${theme}): Escape adds .tip-dismissed, focusout clears it`,
      tipDismissed && tipCleared,
      JSON.stringify({ tipDismissed, tipCleared })
    )

    // 7. Move dialog listbox multi-char typeahead ("ph" -> Photos)
    await page.locator('.file-table tbody tr').first().hover()
    await page.locator('.file-table tbody tr').first().getByRole('button', { name: 'Move to…' }).click()
    await page.locator('.move-modal').waitFor()
    await page.locator('.move-modal .move-opt[tabindex="0"]').focus()
    await page.keyboard.type('ph')
    const moveTyped = await page.evaluate(() => ({
      name: document.activeElement?.querySelector('.move-name')?.textContent?.trim(),
      selected: document.activeElement?.getAttribute('aria-selected'),
    }))
    await page.keyboard.press('Escape')
    await page.locator('.move-modal').waitFor({ state: 'detached' })
    check(
      `WAI-ARIA Move dialog listbox (${theme}): multi-char typeahead "ph" selects & focuses Photos`,
      moveTyped.name === 'Photos' && moveTyped.selected === 'true',
      JSON.stringify(moveTyped)
    )

    // 8. Tag picker combobox Home/End + mixed-state description
    const rows = page.locator('.file-table tbody tr')
    await rows.nth(0).locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await page.locator('.categorize-modal').waitFor()
    const tagInput = page.locator('.categorize-modal input[role="combobox"]')
    await tagInput.fill('MixedTag')
    await page.keyboard.press('Enter')
    await page.locator('.categorize-modal').getByRole('button', { name: 'Apply' }).click()
    await page.locator('.categorize-modal').waitFor({ state: 'detached' })
    await rows.nth(0).locator('input[type="checkbox"]').check()
    await rows.nth(1).locator('input[type="checkbox"]').check()
    await page.locator('.selection-bar').getByRole('button', { name: 'Add tag' }).click()
    await page.locator('.categorize-modal').waitFor()
    const tagCount = await page.locator('.categorize-modal [role="option"]').count()
    await page.locator('.categorize-modal input[role="combobox"]').focus()
    await page.keyboard.press('End')
    const tagEnd = await page.locator('.categorize-modal input[role="combobox"]').getAttribute('aria-activedescendant')
    await page.keyboard.press('Home')
    const tagHome = await page.locator('.categorize-modal input[role="combobox"]').getAttribute('aria-activedescendant')
    const mixedAttr = await page.locator('.categorize-modal [role="option"]', { hasText: 'MixedTag' }).evaluate((el) => ({
      state: el.getAttribute('data-state'),
      checked: el.getAttribute('aria-checked'),
      desc: el.getAttribute('aria-description'),
    }))
    await page.keyboard.press('Escape')
    await page.locator('.categorize-modal').waitFor({ state: 'detached' })
    await page.locator('.selection-bar').getByRole('button', { name: 'Clear selection' }).click()
    check(
      `WAI-ARIA Tag picker combobox (${theme}): Home/End move active descendant and mixed-state exposes data-state + aria-description`,
      tagCount >= 2 &&
        Boolean(tagEnd && tagEnd.endsWith(`-opt-${tagCount - 1}`)) &&
        Boolean(tagHome && tagHome.endsWith('-opt-0')) &&
        mixedAttr.state === 'mixed' &&
        mixedAttr.checked === 'mixed' &&
        mixedAttr.desc === 'Partially applied',
      JSON.stringify({ tagCount, tagEnd, tagHome, mixedAttr })
    )

    // 9. Settings Theme radiogroup Home/End + Custom Select id/aria-controls/aria-labelledby
    await page.locator('.sidebar').getByRole('button', { name: 'Settings' }).click()
    await page.locator('#appearance').waitFor()
    await page.locator('#appearance [role="radio"][aria-checked="true"]').focus()
    await page.keyboard.press('End')
    const segEnd = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
      zeroCount: [...document.querySelectorAll('#appearance [role="radio"]')].filter((r) => r.getAttribute('tabindex') === '0').length,
    }))
    await page.keyboard.press('Home')
    const segHome = await page.evaluate(() => ({
      text: document.activeElement?.textContent?.trim(),
      checked: document.activeElement?.getAttribute('aria-checked'),
    }))
    // restore theme
    await page.locator('#appearance [role="radio"]', { hasText: theme === 'dark' ? 'Dark' : 'Light' }).click()
    const selectTrigger = page.locator('#appearance .lang-select .ui-select-trigger')
    await selectTrigger.click()
    await page.locator('.ui-select-menu').waitFor()
    const selectAria = await page.evaluate(() => {
      const btn = document.querySelector('#appearance .lang-select .ui-select-trigger')
      const controls = btn?.getAttribute('aria-controls')
      return {
        id: btn?.id,
        label: btn?.getAttribute('aria-label'),
        labelledby: btn?.getAttribute('aria-labelledby'),
        expanded: btn?.getAttribute('aria-expanded'),
        controlsMatches: Boolean(controls && document.getElementById(controls)),
      }
    })
    await page.keyboard.press('Escape')
    await page.locator('.ui-select-menu').waitFor({ state: 'detached' })
    check(
      `WAI-ARIA Settings radiogroup Home/End & Select id/aria-controls/labelledby (${theme})`,
      segEnd.text === 'Light' &&
        segEnd.checked === 'true' &&
        segEnd.zeroCount === 1 &&
        segHome.text === 'Dark' &&
        segHome.checked === 'true' &&
        Boolean(selectAria.id) &&
        Boolean(selectAria.label) &&
        Boolean(selectAria.labelledby) &&
        selectAria.expanded === 'true' &&
        selectAria.controlsMatches,
      JSON.stringify({ segEnd, segHome, selectAria })
    )

    // 10. Phone 390: --border-soft on nav-toggle, inert background on Select & Type bottom sheets, Ask sheet role="dialog" aria-modal="true", live-region
    await page.setViewportSize({ width: 390, height: 844 })
    await frame(page)
    const phoneNavLine = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--border-soft)'
      document.body.append(probe)
      const soft = getComputedStyle(probe).color
      probe.remove()
      const btn = document.querySelector('.header .nav-toggle')
      return { border: btn ? getComputedStyle(btn).borderTopColor : null, soft }
    })
    await page.locator('#appearance .lang-select .ui-select-trigger').click()
    await page.locator('.ui-select-sheet').waitFor()
    const selectSheetInert = await page.evaluate(() => ({
      headerInert: Boolean(document.querySelector('.header')?.closest('[inert]')),
      mainInert: Boolean(document.querySelector('.main')?.closest('[inert]')),
      sheetInert: Boolean(document.querySelector('.ui-select-sheet')?.closest('[inert]')),
      role: document.querySelector('.ui-select-sheet')?.getAttribute('role'),
      modal: document.querySelector('.ui-select-sheet')?.getAttribute('aria-modal'),
    }))
    await page.keyboard.press('Escape')
    await page.locator('.ui-select-sheet').waitFor({ state: 'detached' })

    await page.locator('.header .nav-toggle').click()
    await page.locator('.sidebar.open').getByRole('button', { name: 'My drive', exact: true }).click()
    await page.locator('.file-table tbody tr').first().waitFor()
    await page.locator('.type-filter-trigger').click()
    await page.locator('.type-filter-sheet').waitFor()
    const typeSheetInert = await page.evaluate(() => ({
      headerInert: Boolean(document.querySelector('.header')?.closest('[inert]')),
      mainInert: Boolean(document.querySelector('.main')?.closest('[inert]')),
      sheetInert: Boolean(document.querySelector('.type-filter-sheet')?.closest('[inert]')),
      role: document.querySelector('.type-filter-sheet')?.getAttribute('role'),
      modal: document.querySelector('.type-filter-sheet')?.getAttribute('aria-modal'),
    }))
    await page.keyboard.press('Escape')
    await page.locator('.type-filter-sheet').waitFor({ state: 'detached' })

    // Open phone Ask sheet via sidebar drawer and verify role="dialog" aria-modal="true" + live region
    await page.locator('.header .nav-toggle').click()
    await page.locator('.sidebar.open').getByRole('button', { name: 'Ask the assistant' }).click()
    await page.locator('#assist-panel.open').waitFor()
    const phoneAskAndLive = await page.evaluate(() => ({
      askRole: document.querySelector('#assist-panel')?.getAttribute('role'),
      askModal: document.querySelector('#assist-panel')?.getAttribute('aria-modal'),
      hasLiveRegion: Boolean(document.querySelector('.sr-only.live-region[role="status"]')),
    }))
    await page.keyboard.press('Escape')
    check(
      `Phone 390 (${theme}): nav-toggle --border-soft, Select & Type bottom sheets set inert background, Ask sheet dialog+modal, unconditional live region`,
      phoneNavLine.border === phoneNavLine.soft &&
        selectSheetInert.headerInert &&
        selectSheetInert.mainInert &&
        !selectSheetInert.sheetInert &&
        selectSheetInert.role === 'dialog' &&
        selectSheetInert.modal === 'true' &&
        typeSheetInert.headerInert &&
        typeSheetInert.mainInert &&
        !typeSheetInert.sheetInert &&
        typeSheetInert.role === 'dialog' &&
        typeSheetInert.modal === 'true' &&
        phoneAskAndLive.askRole === 'dialog' &&
        phoneAskAndLive.askModal === 'true' &&
        phoneAskAndLive.hasLiveRegion,
      JSON.stringify({ phoneNavLine, selectSheetInert, typeSheetInert, phoneAskAndLive })
    )

    // 11. Toast non-nested live regions (single role="status" / role="alert" on .toast-stack-region, no duplicate role on .toast)
    await page.setViewportSize({ width: 1280, height: 900 })
    await frame(page)
    await page.locator('.file-table tbody tr').first().locator('.row-more-btn .more-btn').click()
    await page.locator('.menu-anchor > .action-menu').getByRole('menuitem', { name: 'Move to trash' }).click()
    await page.locator('.toast-stack .toast').first().waitFor({ timeout: 10_000 })
    const toastLive = await page.evaluate(() => {
      const politeRegion = document.querySelector('.toast-stack-region[role="status"][aria-live="polite"]')
      const alertRegion = document.querySelector('.toast-stack-region[role="alert"][aria-live="assertive"]')
      const politeToast = politeRegion?.querySelector('.toast:not(.error)')
      return {
        hasPoliteRegion: Boolean(politeRegion),
        hasAlertRegion: Boolean(alertRegion),
        hasPoliteToast: Boolean(politeToast),
        toastRole: politeToast?.getAttribute('role') ?? null,
        nestedLive: Boolean(politeRegion?.querySelector('[role="status"], [role="alert"], [aria-live]')),
      }
    })
    check(
      `WAI-ARIA Toast (${theme}): persistent status/alert regions with zero nested live regions`,
      toastLive.hasPoliteRegion && toastLive.hasAlertRegion && toastLive.hasPoliteToast && toastLive.toastRole === null && !toastLive.nestedLive,
      JSON.stringify(toastLive)
    )

    await ctx.close()
  }

  // 12. Start screen mounts unconditional .sr-only.live-region and OnboardingPreview matches desktop rest state
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state)
    await page.goto(server.url)
    await page.locator('.start-card.welcome').waitFor({ timeout: 20_000 })
    const startCheck = await page.evaluate(() => {
      const hasLive = Boolean(document.querySelector('.sr-only.live-region[role="status"]'))
      const pvFicon = document.querySelector('.sample-drive-mark > .ficon')
      const pvFiconW = pvFicon ? Math.round(Number.parseFloat(getComputedStyle(pvFicon).width)) : 0
      const pvActs = document.querySelector('.sample-drive-acts')
      const pvMore = document.querySelector('.sample-drive-more')
      const hasTrashAct = Boolean(document.querySelector('.sample-drive-act-danger'))
      return {
        hasLive,
        pvFiconW,
        pvActsDisplay: pvActs ? getComputedStyle(pvActs).display : null,
        pvMoreDisplay: pvMore ? getComputedStyle(pvMore).display : null,
        hasTrashAct,
      }
    })
    check(
      'WAI-ARIA Start screen mounts unconditional .sr-only.live-region and OnboardingPreview matches desktop rest state',
      startCheck.hasLive &&
        startCheck.pvFiconW === 28 &&
        startCheck.pvActsDisplay === 'none' &&
        startCheck.pvMoreDisplay !== 'none' &&
        !startCheck.hasTrashAct,
      JSON.stringify(startCheck)
    )
    await ctx.close()
  }

  // 13. Wallet picker replaces start card in place inside .start-stage, renders all 4 wallets (MetaMask,
  // Phantom, Rabby, WalletConnect) with neutral hairline borders at rest and zero option focused on open,
  // hover shows --accent border, Tab focuses MetaMask with single crisp focus border, Back & Escape return
  // cleanly to Start screen.
  for (const theme of ['dark', 'light']) {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: true })
    await page.addInitScript((t) => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', t)
    }, theme)
    await page.goto(server.url)
    const cta = page.locator('.welcome-cta')
    await cta.waitFor({ timeout: 20_000 })
    await cta.focus()
    await page.keyboard.press('Enter')
    await page.locator('.start-stage .wallet-picker .wallet-option').first().waitFor()
    await page.mouse.move(1, 1)
    await frame(page)

    const atRest = await page.evaluate(() => {
      const resolveColor = (expr) => {
        const probe = document.createElement('span')
        probe.style.color = expr
        document.body.append(probe)
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
      }
      const borderColor = resolveColor('var(--border)')
      const accentColor = resolveColor('var(--accent)')
      const picker = document.querySelector('.start-stage .wallet-picker')
      const options = [...document.querySelectorAll('.wallet-picker .wallet-option')]
      const items = options.map((opt) => {
        const cs = getComputedStyle(opt)
        const img = opt.querySelector('img.wallet-icon')
        return {
          name: opt.querySelector('.wallet-name')?.textContent?.trim() ?? '',
          borderTopColor: cs.borderTopColor,
          borderTopWidth: cs.borderTopWidth,
          boxShadow: cs.boxShadow,
          outlineStyle: cs.outlineStyle,
          iconSrc: img?.getAttribute('src') ?? '',
          isActive: document.activeElement === opt,
        }
      })
      return {
        borderColor,
        accentColor,
        inStage: Boolean(picker?.closest('.main.start-stage')),
        hasPreview: Boolean(document.querySelector('.sample-drive')),
        backdropCount: document.querySelectorAll('.modal-backdrop').length,
        welcomeCount: document.querySelectorAll('.welcome.start-card').length,
        hasBack: Boolean(picker?.querySelector('.step-back button')),
        anyOptionFocused: options.some((o) => o === document.activeElement || o.contains(document.activeElement)),
        items,
      }
    })
    const expectedNames = ['MetaMask', 'Phantom', 'Rabby', 'WalletConnect']
    const phantomItem = atRest.items.find((i) => i.name === 'Phantom')
    const wcItem = atRest.items.find((i) => i.name === 'WalletConnect')
    const wcSvg = wcItem ? decodeURIComponent(wcItem.iconSrc) : ''
    const allNeutralRest =
      atRest.items.length === 4 &&
      JSON.stringify(atRest.items.map((i) => i.name)) === JSON.stringify(expectedNames) &&
      atRest.items.every(
        (i) =>
          i.borderTopColor === atRest.borderColor &&
          i.borderTopWidth === '1px' &&
          i.boxShadow === 'none' &&
          !i.isActive &&
          i.iconSrc.startsWith('data:image/svg+xml,')
      ) &&
      Boolean(phantomItem && decodeURIComponent(phantomItem.iconSrc).includes('#AB9FF2') && decodeURIComponent(phantomItem.iconSrc).includes('M55.6416')) &&
      wcSvg.includes('viewBox="0 0 400 400"') &&
      wcSvg.includes('#3396ff') &&
      wcSvg.includes('m122.519') &&
      !wcSvg.includes('xmlns:xlink')

    check(
      `Wallet picker (${theme}): replaces Start card in place inside .start-stage with zero modal backdrop, all 4 wallets (including Phantom and WalletConnect SVGs), neutral hairline borders at rest, and zero option focused on open`,
      atRest.inStage &&
        atRest.hasPreview &&
        atRest.backdropCount === 0 &&
        atRest.welcomeCount === 0 &&
        atRest.hasBack &&
        !atRest.anyOptionFocused &&
        allNeutralRest,
      JSON.stringify({
        inStage: atRest.inStage,
        backdropCount: atRest.backdropCount,
        welcomeCount: atRest.welcomeCount,
        anyOptionFocused: atRest.anyOptionFocused,
        names: atRest.items.map((i) => i.name),
        borders: atRest.items.map((i) => i.borderTopColor),
        expectedBorder: atRest.borderColor,
      })
    )

    // Mouse hover shows 1 px --accent border
    const phantomBtn = page.locator('.wallet-picker .wallet-option', { hasText: 'Phantom' })
    await phantomBtn.hover()
    await frame(page)
    const hoverCheck = await phantomBtn.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      const cs = getComputedStyle(el)
      return {
        ok: cs.borderTopColor === accent && cs.borderTopWidth === '1px' && cs.boxShadow === 'none',
        borderTopColor: cs.borderTopColor,
        accent,
        borderTopWidth: cs.borderTopWidth,
        boxShadow: cs.boxShadow,
      }
    })
    check(
      `Wallet picker (${theme}): mouse hover on wallet option shows 1 px --accent border`,
      Boolean(hoverCheck.ok),
      JSON.stringify(hoverCheck)
    )

    // Keyboard Tab focuses MetaMask with single crisp focus border (outline: none + inset shadow)
    await page.mouse.move(1, 1)
    await page.keyboard.press('Tab')
    await frame(page)
    const walletFocus = await page.evaluate(() => {
      const opt = document.activeElement
      if (!opt?.classList.contains('wallet-option')) {
        return { ok: false, activeTag: opt?.tagName ?? null, activeClass: opt?.className ?? null }
      }
      const probe = document.createElement('span')
      probe.style.color = 'var(--accent)'
      document.body.append(probe)
      const accent = getComputedStyle(probe).color
      probe.remove()
      const cs = getComputedStyle(opt)
      const name = opt.querySelector('.wallet-name')?.textContent?.trim() ?? ''
      return {
        ok:
          name === 'MetaMask' &&
          opt.matches(':focus-visible') &&
          cs.outlineStyle === 'none' &&
          cs.borderTopColor === accent &&
          cs.boxShadow.includes('inset') &&
          cs.boxShadow.includes(accent),
        name,
        focusVisible: opt.matches(':focus-visible'),
        outlineStyle: cs.outlineStyle,
        borderTopColor: cs.borderTopColor,
        accent,
        boxShadow: cs.boxShadow,
      }
    })
    check(
      `Wallet picker (${theme}): Tab focuses MetaMask with single-border focus (outline: none + inset shadow)`,
      Boolean(walletFocus.ok),
      JSON.stringify(walletFocus)
    )

    // Back button returns cleanly to Start screen, and Escape also returns cleanly
    await page.locator('.wallet-picker .step-back button').click()
    await page.locator('.welcome.start-card').waitFor()
    const afterBack = (await page.locator('.wallet-picker').count()) === 0
    await page.locator('.welcome-cta').click()
    await page.locator('.start-stage .wallet-picker').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('.welcome.start-card').waitFor()
    const afterEsc = await page.evaluate(() => ({
      pickerCount: document.querySelectorAll('.wallet-picker').length,
      welcomeVisible: Boolean(document.querySelector('.welcome.start-card')),
      ctaFocused: Boolean(document.activeElement?.classList.contains('welcome-cta')),
    }))
    check(
      `Wallet picker (${theme}): Back and Escape return cleanly to Start screen`,
      afterBack && afterEsc.pickerCount === 0 && afterEsc.welcomeVisible && afterEsc.ctaFocused,
      JSON.stringify({ afterBack, afterEsc })
    )
    await ctx.close()
  }

  // 14. Phantom window.phantom.ethereum fallback (without EIP-6963 announcement)
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: 'phantom-fallback' })
    await page.addInitScript(() => localStorage.setItem('0gdrive:smart-search', 'off'))
    await page.goto(server.url)
    await page.locator('.welcome-cta').click()
    await page.locator('.start-stage .wallet-picker .wallet-option').first().waitFor()
    const fallbackInfo = await page.evaluate(() => {
      const opts = [...document.querySelectorAll('.wallet-picker .wallet-option')]
      const names = opts.map((o) => o.querySelector('.wallet-name')?.textContent?.trim() ?? '')
      const phantomOpt = opts.find((o) => o.querySelector('.wallet-name')?.textContent?.trim() === 'Phantom')
      const src = phantomOpt?.querySelector('img.wallet-icon')?.getAttribute('src') ?? ''
      return { names, hasPhantomSvg: src.startsWith('data:image/svg+xml,') && decodeURIComponent(src).includes('#AB9FF2') }
    })
    check(
      'Wallet picker: window.phantom.ethereum fallback discovers Phantom with official SVG icon when EIP-6963 is absent',
      JSON.stringify(fallbackInfo.names) === JSON.stringify(['MetaMask', 'Phantom', 'Rabby', 'WalletConnect']) &&
        fallbackInfo.hasPhantomSvg,
      JSON.stringify(fallbackInfo)
    )
    await ctx.close()
  }

  // 14b. Iconless wallet generic outline fallback (dark & light)
  for (const theme of ['dark', 'light']) {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: theme })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: 'iconless' })
    await page.addInitScript((t) => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', t)
    }, theme)
    await page.goto(server.url)
    await page.locator('.welcome-cta').click()
    await page.locator('.start-stage .wallet-picker .wallet-option').first().waitFor()
    await frame(page)
    const fallback = await page.evaluate(() => {
      const parse = (s) => {
        const m = /rgba?\(([^)]+)\)/.exec(s || '')
        if (!m) return null
        const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
        return { r, g, b, a }
      }
      const lum = (c) =>
        [c.r, c.g, c.b]
          .map((raw) => {
            const v = raw / 255
            return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
          })
          .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
      const ratio = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
        return (hi + 0.05) / (lo + 0.05)
      }
      const opts = [...document.querySelectorAll('.wallet-picker .wallet-option')]
      const blankCount = document.querySelectorAll('.wallet-picker .wallet-icon-blank').length
      const rabby = opts.find((o) => o.querySelector('.wallet-name')?.textContent?.trim() === 'Rabby')
      const box = rabby?.querySelector('.wallet-icon-fallback')
      const svg = box?.querySelector('svg.wallet-icon-glyph')
      const bcs = box ? getComputedStyle(box) : null
      const scs = svg ? getComputedStyle(svg) : null
      const bg = bcs ? parse(bcs.backgroundColor) : null
      const fg = scs ? parse(scs.color) : null
      const otherImgs = opts
        .filter((o) => o !== rabby)
        .every((o) => o.querySelector('img.wallet-icon')?.getAttribute('src')?.startsWith('data:image/svg+xml,'))
      return {
        blankCount,
        hasImgOnIconless: Boolean(rabby?.querySelector('img')),
        ariaHidden: box?.getAttribute('aria-hidden'),
        hasSvg: Boolean(svg),
        w: bcs ? Math.round(Number.parseFloat(bcs.width)) : 0,
        h: bcs ? Math.round(Number.parseFloat(bcs.height)) : 0,
        strokeWidth: scs ? Number.parseFloat(scs.strokeWidth) : 0,
        contrast: bg && fg ? Number(ratio(fg, bg).toFixed(2)) : 0,
        otherImgs,
      }
    })
    check(
      `Wallet picker (${theme}): iconless wallet renders 32x32 themed wallet outline fallback SVG (>= 3:1 contrast) without overriding extension icons`,
      fallback.blankCount === 0 &&
        !fallback.hasImgOnIconless &&
        fallback.ariaHidden === 'true' &&
        fallback.hasSvg &&
        fallback.w === 32 &&
        fallback.h === 32 &&
        fallback.strokeWidth === 1.5 &&
        fallback.contrast >= 3 &&
        fallback.otherImgs,
      JSON.stringify(fallback)
    )
    await ctx.close()
  }

  // 15. 2026-12-25 folder and file row/tile interaction contract (dark & light, list & grid, Trash, keyboard, touch)
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openDrive({ width: 1280, height: 900 }, { theme, assistant: true })

    // Hover on file and folder names: no purple accent color and no underline
    const firstFileName = page.locator('.file-table tbody tr').first().locator('.fname-btn')
    await firstFileName.hover()
    await frame(page)
    const fileHover = await firstFileName.evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--text)'
      document.body.append(probe)
      const textCol = getComputedStyle(probe).color
      probe.style.color = 'var(--accent)'
      const accentCol = getComputedStyle(probe).color
      probe.remove()
      const cs = getComputedStyle(el)
      return { color: cs.color, textCol, accentCol, deco: cs.textDecorationLine }
    })

    const firstFolderBtn = page.locator('.folder-list tbody tr').first().locator('.folder-open')
    await firstFolderBtn.hover()
    await frame(page)
    const folderHover = await firstFolderBtn.locator('.folder-name').evaluate((el) => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--text)'
      document.body.append(probe)
      const textCol = getComputedStyle(probe).color
      probe.style.color = 'var(--accent)'
      const accentCol = getComputedStyle(probe).color
      probe.remove()
      const cs = getComputedStyle(el)
      return { color: cs.color, textCol, accentCol, deco: cs.textDecorationLine }
    })

    // user-select: none and cursor: default on rows vs cursor: pointer on checkbox and right-hand buttons
    await page.locator('.file-table tbody tr').first().hover()
    await frame(page)
    const listCursors = await page.evaluate(() => {
      const fileRow = document.querySelector('.file-table tbody tr')
      const folderRow = document.querySelector('.folder-list tbody tr')
      const us = (el) => (el ? getComputedStyle(el).userSelect : null)
      const cur = (el) => (el ? getComputedStyle(el).cursor : null)
      return {
        fileRowUS: us(fileRow),
        fileFnameUS: us(fileRow?.querySelector('td.fname')),
        fileSizeUS: us(fileRow?.querySelector('td.col-size')),
        fileDateUS: us(fileRow?.querySelector('td.col-date')),
        folderRowUS: us(folderRow),
        folderMetaUS: us(folderRow?.querySelector('.folder-meta')),
        fileRowCur: cur(fileRow),
        fnameBtnCur: cur(fileRow?.querySelector('.fname-btn')),
        fileSizeCur: cur(fileRow?.querySelector('td.col-size')),
        fileDateCur: cur(fileRow?.querySelector('td.col-date')),
        folderRowCur: cur(folderRow),
        folderBtnCur: cur(folderRow?.querySelector('.folder-open')),
        checkLabelCur: cur(fileRow?.querySelector('.item-check')),
        checkInputCur: cur(fileRow?.querySelector('input[type="checkbox"]')),
        actBtnCur: cur(fileRow?.querySelector('.row-act-icons button')),
        moreBtnCur: cur(fileRow?.querySelector('.row-more-btn .more-btn')),
      }
    })
    check(
      `Row interactions (${theme} list): no purple/underline on hover, user-select: none, cursor: default on rows vs pointer on checkbox/buttons`,
      fileHover.color === fileHover.textCol &&
        fileHover.color !== fileHover.accentCol &&
        fileHover.deco === 'none' &&
        folderHover.color === folderHover.textCol &&
        folderHover.color !== folderHover.accentCol &&
        folderHover.deco === 'none' &&
        listCursors.fileRowUS === 'none' &&
        listCursors.fileFnameUS === 'none' &&
        listCursors.fileSizeUS === 'none' &&
        listCursors.fileDateUS === 'none' &&
        listCursors.folderRowUS === 'none' &&
        listCursors.folderMetaUS === 'none' &&
        listCursors.fileRowCur === 'default' &&
        listCursors.fnameBtnCur === 'default' &&
        listCursors.fileSizeCur === 'default' &&
        listCursors.fileDateCur === 'default' &&
        listCursors.folderRowCur === 'default' &&
        listCursors.folderBtnCur === 'default' &&
        listCursors.checkLabelCur === 'pointer' &&
        listCursors.checkInputCur === 'pointer' &&
        listCursors.actBtnCur === 'pointer' &&
        listCursors.moreBtnCur === 'pointer',
      JSON.stringify({ fileHover, folderHover, listCursors })
    )

    // Desktop list clicks: folder single-click does nothing, full-row double-click opens folder
    const contractsRow = page.locator('.folder-row', { hasText: 'Contracts' })
    await contractsRow.locator('.folder-open').click()
    await frame(page)
    const afterFolderSingle = await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent()
    await contractsRow.locator('td.col-date').dblclick()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    const afterFolderDbl = await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent()
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await page.locator('.file-table tbody tr').first().waitFor()

    // Desktop list clicks: file single-click selects (replaces), checkbox toggles multi-select, full-row dblclick opens preview
    const fileRows = page.locator('.file-table tbody tr')
    await fileRows.nth(0).locator('td.col-size').click()
    await page.locator('.selection-bar').waitFor()
    const selAfter0 = await page.evaluate(() => ({
      selected: [...document.querySelectorAll('.file-table tbody tr')].map((r, i) => (r.classList.contains('row-selected') ? i : -1)).filter((i) => i >= 0),
      previews: document.querySelectorAll('.preview-modal').length,
      selBar: document.querySelector('.selection-bar .sel-count')?.textContent?.trim(),
    }))
    await fileRows.nth(1).locator('.fname-btn').click()
    const selAfter1 = await page.evaluate(() =>
      [...document.querySelectorAll('.file-table tbody tr')].map((r, i) => (r.classList.contains('row-selected') ? i : -1)).filter((i) => i >= 0)
    )
    await fileRows.nth(0).locator('input[type="checkbox"]').click()
    const selAfterCheck = await page.evaluate(() =>
      [...document.querySelectorAll('.file-table tbody tr')].map((r, i) => (r.classList.contains('row-selected') ? i : -1)).filter((i) => i >= 0)
    )
    // Rapid Ctrl/Cmd double-click toggles selection without misfiring preview open
    await fileRows.nth(0).locator('td.col-size').dblclick({ modifiers: ['ControlOrMeta'] })
    await frame(page)
    const modDblNoPreview = (await page.locator('.preview-modal').count()) === 0
    await fileRows.nth(0).locator('td.col-size').dblclick()
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const previewOpenedList = (await page.locator('.preview-modal').count()) === 1
    await page.keyboard.press('Escape')
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    // Keyboard Enter on focused folder row and file row still opens
    await page.locator('.folder-open[data-folder-path="Contracts"]').focus()
    await page.keyboard.press('Enter')
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    const enterFolderOk = (await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent())?.trim() === 'Contracts'
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await page.locator('.file-table tbody tr').first().waitFor()
    await page.locator('.file-table tbody tr').first().locator('.fname-btn').focus()
    await page.keyboard.press('Enter')
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const enterFileOk = (await page.locator('.preview-modal').count()) === 1
    await page.keyboard.press('Escape')
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    check(
      `Row interactions (${theme} list): folder single-click no-op & full-row dblclick opens; file click selects/replaces, checkbox multi-toggles, modifier-dblclick no-preview, full-row dblclick & Enter open`,
      afterFolderSingle?.trim() === 'My drive' &&
        afterFolderDbl?.trim() === 'Contracts' &&
        JSON.stringify(selAfter0.selected) === '[0]' &&
        selAfter0.previews === 0 &&
        selAfter0.selBar === '1 selected' &&
        JSON.stringify(selAfter1) === '[1]' &&
        JSON.stringify(selAfterCheck) === '[0,1]' &&
        modDblNoPreview &&
        previewOpenedList &&
        enterFolderOk &&
        enterFileOk,
      JSON.stringify({ afterFolderSingle, afterFolderDbl, selAfter0, selAfter1, selAfterCheck, modDblNoPreview, previewOpenedList, enterFolderOk, enterFileOk })
    )

    // Grid view checks: hover, user-select, cursors, single-click, double-click, keyboard Enter
    await page.getByRole('button', { name: 'Grid view' }).click()
    await page.locator('.tile.v1').first().waitFor()
    await page.locator('.tile.v1').first().locator('.tile-name').hover()
    await frame(page)
    const gridStyle = await page.evaluate(() => {
      const probe = document.createElement('span')
      probe.style.color = 'var(--text)'
      document.body.append(probe)
      const textCol = getComputedStyle(probe).color
      probe.remove()
      const tile = document.querySelector('.tile.v1')
      const fTile = document.querySelector('.folder-tile')
      const tileName = tile?.querySelector('.tile-name')
      const csName = tileName ? getComputedStyle(tileName) : null
      return {
        textCol,
        nameColor: csName?.color,
        nameDeco: csName?.textDecorationLine,
        tileUS: tile ? getComputedStyle(tile).userSelect : null,
        fTileUS: fTile ? getComputedStyle(fTile).userSelect : null,
        tileCur: tile ? getComputedStyle(tile).cursor : null,
        mediaCur: tile ? getComputedStyle(tile.querySelector('.tile-media')).cursor : null,
        nameCur: csName?.cursor,
        fTileCur: fTile ? getComputedStyle(fTile).cursor : null,
        fBtnCur: fTile ? getComputedStyle(fTile.querySelector('.folder-open')).cursor : null,
        checkTargetCur: tile ? getComputedStyle(tile.querySelector('.tile-check-target')).cursor : null,
        checkCur: tile ? getComputedStyle(tile.querySelector('.tile-check')).cursor : null,
        moreCur: tile ? getComputedStyle(tile.querySelector('.more-btn')).cursor : null,
      }
    })
    await page.locator('.folder-tile', { hasText: 'Contracts' }).click()
    await frame(page)
    const gridFolderSingle = await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent()
    await page.locator('.folder-tile', { hasText: 'Contracts' }).dblclick()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    const gridFolderDbl = await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent()
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).click()
    await page.locator('.tile.v1').first().waitFor()

    const tiles = page.locator('.tile.v1')
    await tiles.nth(0).locator('.tile-media').click()
    await page.locator('.selection-bar').waitFor()
    const gridSel0 = await page.evaluate(() => ({
      selected: [...document.querySelectorAll('.tile.v1')].map((el, i) => (el.classList.contains('tile-selected') ? i : -1)).filter((i) => i >= 0),
      previews: document.querySelectorAll('.preview-modal').length,
    }))
    await tiles.nth(1).locator('.tile-meta').click()
    const gridSel1 = await page.evaluate(() =>
      [...document.querySelectorAll('.tile.v1')].map((el, i) => (el.classList.contains('tile-selected') ? i : -1)).filter((i) => i >= 0)
    )
    await tiles.nth(0).locator('.tile-meta').dblclick()
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const gridDblPreview = (await page.locator('.preview-modal').count()) === 1
    await page.keyboard.press('Escape')
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    await tiles.nth(0).locator('.tile-media').focus()
    await page.keyboard.press('Enter')
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const gridEnterPreview = (await page.locator('.preview-modal').count()) === 1
    await page.keyboard.press('Escape')
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    check(
      `Tile interactions (${theme} grid): no purple/underline, user-select: none, cursors, folder no-op/dblclick, file click selects & dblclick/Enter open`,
      gridStyle.nameColor === gridStyle.textCol &&
        gridStyle.nameDeco === 'none' &&
        gridStyle.tileUS === 'none' &&
        gridStyle.fTileUS === 'none' &&
        gridStyle.tileCur === 'default' &&
        gridStyle.mediaCur === 'default' &&
        gridStyle.nameCur === 'default' &&
        gridStyle.fTileCur === 'default' &&
        gridStyle.fBtnCur === 'default' &&
        gridStyle.checkTargetCur === 'pointer' &&
        gridStyle.checkCur === 'pointer' &&
        gridStyle.moreCur === 'pointer' &&
        gridFolderSingle?.trim() === 'My drive' &&
        gridFolderDbl?.trim() === 'Contracts' &&
        JSON.stringify(gridSel0.selected) === '[0]' &&
        gridSel0.previews === 0 &&
        JSON.stringify(gridSel1) === '[1]' &&
        gridDblPreview &&
        gridEnterPreview,
      JSON.stringify({ gridStyle, gridFolderSingle, gridFolderDbl, gridSel0, gridSel1, gridDblPreview, gridEnterPreview })
    )

    // Trash files: single-click selects, double-click and Enter stay non-previewable (no-op)
    await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await page.locator('.tile.v1').first().waitFor()
    await page.locator('.tile.v1').first().locator('.tile-media').click()
    await page.locator('.selection-bar').waitFor()
    await page.locator('.tile.v1').first().locator('.tile-media').dblclick()
    await frame(page)
    const trashGridPreviews = await page.locator('.preview-modal').count()
    await page.getByRole('button', { name: 'List view' }).click()
    await page.locator('.file-table tbody tr').first().waitFor()
    await page.locator('.file-table tbody tr').first().locator('.fname-btn').dblclick()
    await frame(page)
    const trashListPreviews = await page.locator('.preview-modal').count()
    await page.locator('.file-table tbody tr').first().locator('.fname-btn').focus()
    await page.keyboard.press('Enter')
    await frame(page)
    const trashEnterPreviews = await page.locator('.preview-modal').count()
    check(
      `Trash interactions (${theme}): files stay non-previewable on double-click and Enter in list and grid`,
      trashGridPreviews === 0 && trashListPreviews === 0 && trashEnterPreviews === 0,
      JSON.stringify({ trashGridPreviews, trashListPreviews, trashEnterPreviews })
    )

    // Tags view: single-click selects, full-row double-click opens preview, inline folder link keeps pointer cursor
    await page.locator('.sidebar').getByRole('button', { name: 'Tags' }).click()
    const tagRow = page.locator('.categories tbody.tag-group tr:has(td.td-check)').first()
    await tagRow.waitFor({ timeout: 5_000 })
    const tagFolderCursor = await tagRow.locator('.crumb.result-folder').evaluate((el) => getComputedStyle(el).cursor)
    await tagRow.locator('td.col-size').click()
    await page.locator('.selection-bar').waitFor()
    const tagSingleSelected = await tagRow.evaluate((el) => el.classList.contains('row-selected'))
    const tagSinglePreviews = await page.locator('.preview-modal').count()
    await tagRow.locator('td.col-size').dblclick()
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const tagDblPreview = (await page.locator('.preview-modal').count()) === 1
    await page.keyboard.press('Escape')
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    // Search view: inline folder link keeps pointer cursor and navigates cleanly without opening preview
    await page.getByPlaceholder('Search your drive', { exact: true }).fill('notes')
    const searchRow = page.locator('.file-table tbody tr.result').first()
    await searchRow.waitFor({ timeout: 5_000 })
    const searchFolderCursor = await searchRow.locator('.crumb.result-folder').evaluate((el) => getComputedStyle(el).cursor)
    await searchRow.locator('.crumb.result-folder').click()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'My drive' }).waitFor({ timeout: 5_000 })
    const searchLinkPreviews = await page.locator('.preview-modal').count()

    check(
      `Tags & Search interactions (${theme}): Tags single-click selects & full-row dblclick opens; inline folder links keep pointer cursor`,
      tagFolderCursor === 'pointer' &&
        tagSingleSelected &&
        tagSinglePreviews === 0 &&
        tagDblPreview &&
        searchFolderCursor === 'pointer' &&
        searchLinkPreviews === 0,
      JSON.stringify({ tagFolderCursor, tagSingleSelected, tagSinglePreviews, tagDblPreview, searchFolderCursor, searchLinkPreviews })
    )

    await ctx.close()
  }

  // 16. Touch single-tap opens folders and previews files in both list and grid views
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const seeded = await seedDriveInState(wallet, state, { withFiles: true, withTrash: true })
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state)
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

    await page.locator('.folder-row', { hasText: 'Contracts' }).tap()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    const touchListFolder = (await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent())?.trim() === 'Contracts'
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).tap()
    await page.locator('.file-table tbody tr').first().waitFor()

    await page.locator('.file-table tbody tr').first().locator('.fname-btn').tap()
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const touchListFile = (await page.locator('.preview-modal').count()) === 1
    await page.getByRole('button', { name: 'Close preview' }).tap()
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    await page.getByRole('button', { name: 'Grid view' }).tap()
    await page.locator('.tile.v1').first().waitFor()
    await page.locator('.folder-tile', { hasText: 'Contracts' }).tap()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    const touchGridFolder = (await page.locator('.breadcrumb .crumb[aria-current="page"]').textContent())?.trim() === 'Contracts'
    await page.locator('.breadcrumb').getByRole('button', { name: 'My drive' }).tap()
    await page.locator('.tile.v1').first().waitFor()

    await page.locator('.tile.v1').first().locator('.tile-media').tap()
    await page.locator('.preview-modal').waitFor({ timeout: 5_000 })
    const touchGridFile = (await page.locator('.preview-modal').count()) === 1
    await page.getByRole('button', { name: 'Close preview' }).tap()
    await page.locator('.preview-modal').waitFor({ state: 'detached' })

    check(
      'Touch interactions (phone 390): single tap opens folders and previews files in list and grid views',
      touchListFolder && touchListFile && touchGridFolder && touchGridFile,
      JSON.stringify({ touchListFolder, touchListFile, touchGridFolder, touchGridFile })
    )
    await ctx.close()
  }

  // 17. 2026-12-25 internal drag-and-drop reorganisation (dark & light):
  // single file, multi-file selection, folder drag, all 4 drop target types (folder row,
  // folder tile, parent breadcrumb, sidebar tree + My drive root), invalid target rejection
  // (current parent, self, descendant), internal vs external .drop-overlay isolation,
  // WCAG >= 4.5:1 contrast inside hovered .is-drop-target elements, Escape/blur cleanup,
  // child control exclusion, and disabled dragging in Trash and read-only mode.
  for (const theme of ['dark', 'light']) {
    const { ctx, page } = await openDrive({ width: 1280, height: 900 }, { theme, assistant: true })

    const measureDropContrast = (targetSelector) =>
      page.evaluate((sel) => {
        const el = document.querySelector(sel)
        if (!el) return { ok: false, missing: sel }
        const parse = (c) => {
          const m = /rgba?\(([^)]+)\)/.exec(c || '')
          if (!m) return null
          const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
          return { r, g, b, a }
        }
        const over = (top, under) => ({
          r: top.r * top.a + under.r * (1 - top.a),
          g: top.g * top.a + under.g * (1 - top.a),
          b: top.b * top.a + under.b * (1 - top.a),
          a: 1,
        })
        const lum = (c) =>
          [c.r, c.g, c.b]
            .map((raw) => {
              const v = raw / 255
              return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
            })
            .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
        const behind = (node) => {
          const layers = []
          for (let cur = node; cur; cur = cur.parentElement) {
            const c = parse(getComputedStyle(cur).backgroundColor)
            if (c && c.a > 0) layers.push(c)
            if (c && c.a >= 1) break
          }
          return layers.reverse().reduce((under, top) => over(top, under), { r: 255, g: 255, b: 255, a: 1 })
        }
        const nodes = [el, ...el.querySelectorAll('*')].filter((node) => {
          if (node.closest('.sr-only, svg, .row-actions')) return false
          const cs = getComputedStyle(node)
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false
          return [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0)
        })
        const samples = nodes.map((node) => {
          const cs = getComputedStyle(node)
          const bg = behind(node)
          const fg = over(parse(cs.color), bg)
          const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a)
          return {
            cls: node.className || node.tagName.toLowerCase(),
            text: node.textContent.trim().slice(0, 24),
            ratio: Number(((hi + 0.05) / (lo + 0.05)).toFixed(2)),
          }
        })
        return {
          ok: samples.length > 0 && samples.every((s) => s.ratio >= 4.5),
          hasHighlight: el.classList.contains('is-drop-target'),
          minRatio: samples.length ? Math.min(...samples.map((s) => s.ratio)) : 0,
          samples,
        }
      }, targetSelector)

    // Helper: start an internal drag, hover a target (returning dropEffect & state), optionally drop or cancel
    const startAndOver = (sourceSelector, targetSelector) =>
      page.evaluate(
        ({ srcSel, tgtSel }) => {
          const src = document.querySelector(srcSel)
          const tgt = document.querySelector(tgtSel)
          if (!src || !tgt) return { missing: { src: Boolean(src), tgt: Boolean(tgt) } }
          const dt = new DataTransfer()
          let assignedDropEffect = 'none'
          Object.defineProperty(dt, 'dropEffect', {
            configurable: true,
            get: () => assignedDropEffect,
            set: (v) => {
              assignedDropEffect = String(v)
            },
          })
          window.__dndDt = dt
          window.__dndSrc = src
          src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }))
          const overEvt = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })
          tgt.dispatchEvent(overEvt)
          return {
            types: [...dt.types],
            dropEffect: assignedDropEffect,
            defaultPrevented: overEvt.defaultPrevented,
            hasOverlay: Boolean(document.querySelector('.drop-overlay')),
          }
        },
        { srcSel: sourceSelector, tgtSel: targetSelector }
      )

    const finishDrop = (targetSelector) =>
      page.evaluate((tgtSel) => {
        const tgt = document.querySelector(tgtSel)
        const dt = window.__dndDt ?? new DataTransfer()
        const src = window.__dndSrc
        if (tgt) tgt.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
        if (src) src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }))
        window.__dndDt = null
        window.__dndSrc = null
      }, targetSelector)

    const waitChangesDone = () =>
      page.waitForFunction(() => !document.querySelector('.progress-line.on'), null, { timeout: 10_000 })

    // 17a. Single file drag onto folder row + contrast + Undo toast + live region + no .drop-overlay
    const rowOver = await startAndOver('.file-table tbody tr:first-child', '.folder-row[data-folder-path="Contracts"]')
    await frame(page)
    const rowHighlightState = await page.evaluate(() => ({
      srcDragging: Boolean(document.querySelector('.file-table tbody tr:first-child.is-dragging')),
      tgtHighlighted: Boolean(document.querySelector('.folder-row[data-folder-path="Contracts"].is-drop-target')),
      hasOverlay: Boolean(document.querySelector('.drop-overlay')),
    }))
    const rowContrast = await measureDropContrast('.folder-row[data-folder-path="Contracts"]')
    const movedFileName = (await page.locator('.file-table tbody tr:first-child .fname-btn').textContent())?.trim() ?? ''
    await finishDrop('.folder-row[data-folder-path="Contracts"]')
    await page.locator('.toast-stack .toast').first().waitFor({ timeout: 5_000 })
    await waitChangesDone()
    await frame(page)
    const afterRowDrop = await page.evaluate((name) => ({
      remaining: [...document.querySelectorAll('.file-table tbody tr .fname-btn')].map((e) => e.textContent?.trim()),
      toastText: document.querySelector('.toast-stack .toast .toast-text')?.textContent?.trim() ?? '',
      hasUndo: Boolean(document.querySelector('.toast-stack .toast .toast-btn')),
      liveText: document.querySelector('.sr-only.live-region')?.textContent?.trim() ?? '',
      removedFromRoot: ![...document.querySelectorAll('.file-table tbody tr .fname-btn')].some(
        (e) => e.textContent?.trim() === name
      ),
    }), movedFileName)
    // Click Undo on the drag-drop toast and verify the file returns to My drive, then drop again for 17b
    await page.locator('.toast-stack .toast .toast-btn').first().click()
    await page.locator('.file-table tbody tr .fname-btn', { hasText: movedFileName }).waitFor({ timeout: 5_000 })
    await waitChangesDone()
    const fileUndoRestored =
      (await page.locator('.file-table tbody tr .fname-btn', { hasText: movedFileName }).count()) === 1
    await startAndOver('.file-table tbody tr:first-child', '.folder-row[data-folder-path="Contracts"]')
    await finishDrop('.folder-row[data-folder-path="Contracts"]')
    await waitChangesDone()
    check(
      `Drag-and-drop (${theme}): single file onto folder row moves file with Undo toast + Undo click restore, live region, no .drop-overlay, and WCAG >= 4.5:1 contrast`,
      rowOver.types.includes('application/x-0gdrive-items') &&
        rowOver.dropEffect === 'move' &&
        rowOver.defaultPrevented &&
        !rowOver.hasOverlay &&
        rowHighlightState.srcDragging &&
        rowHighlightState.tgtHighlighted &&
        !rowHighlightState.hasOverlay &&
        rowContrast.ok &&
        afterRowDrop.removedFromRoot &&
        afterRowDrop.toastText.includes('Contracts') &&
        afterRowDrop.hasUndo &&
        afterRowDrop.liveText.includes('Contracts') &&
        fileUndoRestored,
      JSON.stringify({ rowOver, rowHighlightState, rowContrast, afterRowDrop, fileUndoRestored })
    )

    // 17b. Single file drag onto parent breadcrumb (My drive) + WCAG >= 4.5:1 contrast
    await page.locator('.folder-row[data-folder-path="Contracts"]').dblclick()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor({ timeout: 5_000 })
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 5_000 })
    const crumbOver = await startAndOver('.file-table tbody tr:first-child', '.breadcrumb .crumb[data-drop-path=""]')
    await frame(page)
    const crumbContrast = await measureDropContrast('.breadcrumb .crumb[data-drop-path=""]')
    await finishDrop('.breadcrumb .crumb[data-drop-path=""]')
    await waitChangesDone()
    await page.locator('.breadcrumb .crumb[data-drop-path=""]').click()
    await page.locator('.file-table tbody tr', { hasText: movedFileName }).waitFor({ timeout: 5_000 })
    check(
      `Drag-and-drop (${theme}): single file onto parent breadcrumb moves file back to My drive with WCAG >= 4.5:1 contrast`,
      crumbOver.dropEffect === 'move' &&
        crumbOver.defaultPrevented &&
        !crumbOver.hasOverlay &&
        crumbContrast.ok &&
        crumbContrast.hasHighlight &&
        (await page.locator('.file-table tbody tr', { hasText: movedFileName }).count()) === 1,
      JSON.stringify({ crumbOver, crumbContrast })
    )

    // 17c. Single file drag onto folder tile in Grid view + WCAG >= 4.5:1 contrast
    await page.getByRole('button', { name: 'Grid view' }).click()
    await page.locator('.tile.v1').first().waitFor()
    const tileFileName = (await page.locator('.tile.v1').first().locator('.tile-name').textContent())?.trim() ?? ''
    const tileOver = await startAndOver('.tile.v1:first-child', '.folder-tile[data-folder-path="Contracts"]')
    await frame(page)
    const tileContrast = await measureDropContrast('.folder-tile[data-folder-path="Contracts"]')
    await finishDrop('.folder-tile[data-folder-path="Contracts"]')
    await waitChangesDone()
    const tileRemoved = (await page.locator('.tile.v1 .tile-name', { hasText: tileFileName }).count()) === 0
    // Move it back via breadcrumb in grid view so root has all 3 files again
    await page.locator('.folder-tile[data-folder-path="Contracts"]').dblclick()
    await page.locator('.tile.v1').first().waitFor()
    await startAndOver('.tile.v1:first-child', '.breadcrumb .crumb[data-drop-path=""]')
    await finishDrop('.breadcrumb .crumb[data-drop-path=""]')
    await waitChangesDone()
    await page.locator('.breadcrumb .crumb[data-drop-path=""]').click()
    await page.getByRole('button', { name: 'List view' }).click()
    await page.locator('.file-table tbody tr').nth(2).waitFor()
    check(
      `Drag-and-drop (${theme}): single file onto folder tile in grid view moves file with WCAG >= 4.5:1 contrast`,
      tileOver.dropEffect === 'move' &&
        tileOver.defaultPrevented &&
        !tileOver.hasOverlay &&
        tileContrast.ok &&
        tileContrast.hasHighlight &&
        tileRemoved,
      JSON.stringify({ tileOver, tileContrast, tileRemoved })
    )

    // 17d. Multi-file selection drag onto Sidebar folder + unselected single drag onto Sidebar My drive root + WCAG >= 4.5:1 contrast
    const rows = page.locator('.file-table tbody tr')
    await rows.nth(0).locator('input[type="checkbox"]').check()
    await rows.nth(1).locator('input[type="checkbox"]').check()
    const multiOver = await startAndOver(
      '.file-table tbody tr:first-child',
      '.sidebar .tree-row[data-drop-path="Photos"]'
    )
    await frame(page)
    const multiDraggingCount = await page.locator('.file-table tbody tr.is-dragging').count()
    const sidebarFolderContrast = await measureDropContrast('.sidebar .tree-row[data-drop-path="Photos"]')
    await finishDrop('.sidebar .tree-row[data-drop-path="Photos"]')
    await waitChangesDone()
    const rootCountAfterMulti = await page.locator('.file-table tbody tr').count()
    const multiToast = (await page.locator('.toast-stack .toast .toast-text').first().textContent())?.trim() ?? ''

    // Open Photos, select 1 file, drag the OTHER unselected file to Sidebar "My drive" root -> only 1 file moves
    await page.locator('.sidebar .tree-row[data-drop-path="Photos"] .tree-label').click()
    await page.locator('.file-table tbody tr').nth(1).waitFor({ timeout: 5_000 })
    await page.locator('.file-table tbody tr').nth(0).locator('input[type="checkbox"]').check()
    const rootOver = await startAndOver(
      '.file-table tbody tr:nth-child(2)',
      '.sidebar .nav-item[data-drop-path=""]'
    )
    await frame(page)
    const rootDraggingCount = await page.locator('.file-table tbody tr.is-dragging').count()
    const sidebarRootContrast = await measureDropContrast('.sidebar .nav-item[data-drop-path=""]')
    await finishDrop('.sidebar .nav-item[data-drop-path=""]')
    await waitChangesDone()
    const photosRemainingAfterUnselected = await page.locator('.file-table tbody tr').count()
    check(
      `Drag-and-drop (${theme}): multi-select drags all selected onto sidebar folder, unselected drags only itself onto My drive root, WCAG >= 4.5:1 contrast`,
      multiOver.dropEffect === 'move' &&
        multiDraggingCount === 2 &&
        sidebarFolderContrast.ok &&
        sidebarFolderContrast.hasHighlight &&
        rootCountAfterMulti === 1 &&
        /2 files/.test(multiToast) &&
        rootOver.dropEffect === 'move' &&
        rootDraggingCount === 1 &&
        sidebarRootContrast.ok &&
        sidebarRootContrast.hasHighlight &&
        photosRemainingAfterUnselected === 1,
      JSON.stringify({
        multiOver,
        multiDraggingCount,
        sidebarFolderContrast,
        rootCountAfterMulti,
        multiToast,
        rootOver,
        rootDraggingCount,
        sidebarRootContrast,
        photosRemainingAfterUnselected,
      })
    )

    // 17e. Folder drag onto another folder + rejection of self, descendant, and current-parent targets
    await page.locator('.sidebar .tree-row[data-drop-path="Contracts"] .tree-label').click()
    await page.locator('.breadcrumb .crumb[aria-current="page"]', { hasText: 'Contracts' }).waitFor()
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
    await page.locator('.new-folder-modal input').fill('Archive')
    await page.locator('.new-folder-modal').getByRole('button', { name: 'Create' }).click()
    await page.locator('.folder-row[data-folder-path="Contracts/Archive"]').waitFor({ timeout: 5_000 })
    await waitChangesDone()
    await page.locator('.sidebar .nav-item[data-drop-path=""]').click()
    await page.locator('.folder-row[data-folder-path="Contracts"]').waitFor()
    // Create sibling folder "Contracts2" to verify prefix-boundary matching (Contracts -> Contracts2 allowed vs Contracts/Archive rejected)
    await page.getByRole('button', { name: 'New', exact: true }).click()
    await page.getByRole('menuitem', { name: 'New folder', exact: true }).click()
    await page.locator('.new-folder-modal input').fill('Contracts2')
    await page.locator('.new-folder-modal').getByRole('button', { name: 'Create' }).click()
    await page.locator('.folder-row[data-folder-path="Contracts2"]').waitFor({ timeout: 5_000 })
    await waitChangesDone()
    // Expand Contracts if it rendered with a caret (or find chained segment directly)
    const contractsCaret = page.locator('.sidebar .tree-row[data-drop-path="Contracts"] .tree-caret')
    if ((await contractsCaret.count()) > 0 && (await contractsCaret.getAttribute('aria-expanded')) !== 'true') {
      await contractsCaret.click()
    }
    await page.locator('.sidebar [data-drop-path="Contracts/Archive"]').waitFor()

    const invalidFolderDrops = await page.evaluate(() => {
      const src = document.querySelector('.folder-row[data-folder-path="Contracts"]')
      const selfRow = src
      const selfSide = document.querySelector('.sidebar [data-drop-path="Contracts"]')
      const descSide = document.querySelector('.sidebar [data-drop-path="Contracts/Archive"]')
      const parentSide = document.querySelector('.sidebar .nav-item[data-drop-path=""]')
      const siblingPrefixRow = document.querySelector('.folder-row[data-folder-path="Contracts2"]')
      const dt = new DataTransfer()
      let assignedDropEffect = 'move'
      Object.defineProperty(dt, 'dropEffect', {
        configurable: true,
        get: () => assignedDropEffect,
        set: (v) => {
          assignedDropEffect = String(v)
        },
      })
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }))
      const probe = (el) => {
        assignedDropEffect = 'move'
        const evt = new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt })
        el.dispatchEvent(evt)
        return {
          dropEffect: assignedDropEffect,
          defaultPrevented: evt.defaultPrevented,
          highlighted: el.classList.contains('is-drop-target'),
        }
      }
      const res = {
        selfRow: probe(selfRow),
        selfSide: probe(selfSide),
        descSide: probe(descSide),
        parentSide: probe(parentSide),
        siblingPrefixRow: probe(siblingPrefixRow),
      }
      // Also dispatch drop on descendant to prove no move executes
      descSide.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }))
      src.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: dt }))
      return res
    })
    await frame(page)
    const contractsStillAtRoot = (await page.locator('.folder-row[data-folder-path="Contracts"]').count()) === 1

    // Valid folder drop: Contracts onto Photos folder row -> Photos/Contracts, then verify Undo toast & Undo restore
    const validFolderOver = await startAndOver(
      '.folder-row[data-folder-path="Contracts"]',
      '.folder-row[data-folder-path="Photos"]'
    )
    await frame(page)
    await finishDrop('.folder-row[data-folder-path="Photos"]')
    await page.locator('.sidebar [data-drop-path="Photos/Contracts"]').waitFor({ timeout: 10_000 })
    await waitChangesDone()
    const folderMovedOk =
      (await page.locator('.folder-row[data-folder-path="Contracts"]').count()) === 0 &&
      (await page.locator('.sidebar [data-drop-path="Photos/Contracts"]').count()) === 1
    const folderToastText = (await page.locator('.toast-stack .toast .toast-text').first().textContent())?.trim() ?? ''
    await page.locator('.toast-stack .toast .toast-btn').first().click()
    await page.locator('.folder-row[data-folder-path="Contracts"]').waitFor({ timeout: 10_000 })
    await waitChangesDone()
    const folderUndoOk = (await page.locator('.folder-row[data-folder-path="Contracts"]').count()) === 1
    check(
      `Drag-and-drop (${theme}): folder rejects self/descendant/current-parent, allows sibling prefix Contracts2, moves cleanly onto Photos, and Undo restores`,
      !invalidFolderDrops.selfRow.highlighted &&
        !invalidFolderDrops.selfRow.defaultPrevented &&
        invalidFolderDrops.selfRow.dropEffect === 'none' &&
        !invalidFolderDrops.selfSide.highlighted &&
        !invalidFolderDrops.selfSide.defaultPrevented &&
        !invalidFolderDrops.descSide.highlighted &&
        !invalidFolderDrops.descSide.defaultPrevented &&
        !invalidFolderDrops.parentSide.highlighted &&
        !invalidFolderDrops.parentSide.defaultPrevented &&
        invalidFolderDrops.siblingPrefixRow.defaultPrevented &&
        invalidFolderDrops.siblingPrefixRow.dropEffect === 'move' &&
        contractsStillAtRoot &&
        validFolderOver.dropEffect === 'move' &&
        validFolderOver.defaultPrevented &&
        folderMovedOk &&
        folderToastText.includes('Photos') &&
        folderUndoOk,
      JSON.stringify({ invalidFolderDrops, contractsStillAtRoot, validFolderOver, folderMovedOk, folderToastText, folderUndoOk })
    )

    // 17f. Cleanup on Escape (preserving Ask/search and suppressing stray row selection) and window blur + interactive child controls excluded + external Files drag still triggers .drop-overlay
    await page.locator('.file-table tbody tr').first().waitFor()
    // Open Ask panel (wait for iframe to finish loading so initial focus delegation settles)
    // and verify Escape during drag cancels drag without closing Ask or selecting a stray clicked row
    await page.locator('.header .ask-btn').click()
    await page.locator('#assist-panel.open').waitFor({ timeout: 5_000 })
    await page.frameLocator('#assist-panel iframe').locator('button').first().waitFor({ timeout: 5_000 })
    await frame(page)
    await startAndOver('.file-table tbody tr:first-child', '.folder-row[data-folder-path="Photos"]')
    await frame(page)
    await page.evaluate(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      const cell = document.querySelector('.file-table tbody tr:first-child td.fname')
      cell?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }))
    })
    await frame(page)
    const afterEscAsk = await page.evaluate(() => ({
      dragging: document.querySelectorAll('.is-dragging').length,
      targets: document.querySelectorAll('.is-drop-target').length,
      selected: document.querySelectorAll('.file-table tbody tr.row-selected').length,
      askStillOpen: Boolean(document.querySelector('#assist-panel.open')),
    }))
    await page.evaluate(() =>
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    )
    await page.locator('#assist-panel.open').waitFor({ state: 'detached', timeout: 5_000 })

    // Keep Search query open on Escape during active drag of a search result
    const searchInput = page.getByPlaceholder('Search your drive', { exact: true })
    await searchInput.fill('notes')
    await page.locator('.file-table tbody tr.result').first().waitFor({ timeout: 5_000 })
    await startAndOver('.file-table tbody tr.result:first-child', '.sidebar [data-drop-path="Photos"]')
    await frame(page)
    await searchInput.focus()
    await page.keyboard.press('Escape')
    await frame(page)
    const afterEscSearch = {
      query: await searchInput.inputValue(),
      dragging: await page.locator('.is-dragging').count(),
      targets: await page.locator('.is-drop-target').count(),
    }
    await page.keyboard.press('Escape')
    await page.locator('.folder-row[data-folder-path="Photos"]').waitFor({ timeout: 5_000 })
    await page.locator('.file-table tbody tr').first().waitFor()
    await startAndOver('.file-table tbody tr:first-child', '.folder-row[data-folder-path="Photos"]')
    await frame(page)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await frame(page)
    const afterBlurCancel = await page.evaluate(() => ({
      dragging: document.querySelectorAll('.is-dragging').length,
      targets: document.querySelectorAll('.is-drop-target').length,
    }))
    const childDragBlocked = await page.evaluate(() => {
      const row = document.querySelector('.file-table tbody tr')
      const cb = row?.querySelector('input[type="checkbox"]')
      if (!row || !cb) return false
      cb.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))
      const dt = new DataTransfer()
      const evt = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt })
      row.dispatchEvent(evt)
      const blocked = evt.defaultPrevented && !row.classList.contains('is-dragging')
      row.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      return blocked
    })
    await page.evaluate(() => {
      const dt = new DataTransfer()
      dt.items.add(new File(['hello'], 'ext.txt', { type: 'text/plain' }))
      window.__extDt = dt
      window.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }))
    })
    await page.locator('.drop-overlay').waitFor({ timeout: 5_000 })
    const externalOverlayWorks = (await page.locator('.drop-overlay').count()) === 1
    await page.evaluate(() => {
      window.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, dataTransfer: window.__extDt }))
      window.__extDt = null
    })
    await page.locator('.drop-overlay').waitFor({ state: 'detached', timeout: 5_000 })
    const externalOverlayClosed = (await page.locator('.drop-overlay').count()) === 0

    // 17g. On-screen .drag-ghost pill across single file (long name), folder, and multi-file drag:
    // 1x1 transparent canvas suppresses OS drag fade, identical pill geometry, ellipsis truncation,
    // cursor tracking + viewport clamping + dragleave hide, WCAG >= 4.5:1 text contrast, and
    // clean removal on dragend, drop, window blur, and Escape.
    {
      const longFileName = 'quarterly-financial-summary-report-2026-final.pdf'
      const firstFileRow = page.locator('.file-table tbody tr').first()
      await firstFileRow.hover()
      await firstFileRow.getByRole('button', { name: 'Rename' }).click()
      await page.locator('.rename-modal').waitFor({ timeout: 5_000 })
      await page.locator('.rename-modal #rename-name').fill(longFileName)
      await page.locator('.rename-modal').getByRole('button', { name: 'Rename' }).click()
      await page.locator('.rename-modal').waitFor({ state: 'detached', timeout: 5_000 })
      await page.locator('.file-table tbody tr .fname-btn', { hasText: longFileName }).waitFor({ timeout: 5_000 })
      await waitChangesDone()

      const inspectGhost = () =>
        page.evaluate(() => {
          const ghosts = document.querySelectorAll('.drag-ghost')
          const el = ghosts[0]
          if (!el) return { count: 0 }
          const cs = getComputedStyle(el)
          const rect = el.getBoundingClientRect()
          const ico = el.querySelector('.drag-ghost-ico')
          const icoCs = ico ? getComputedStyle(ico) : null
          const label = el.querySelector('.drag-ghost-label')
          const labelCs = label ? getComputedStyle(label) : null

          const parse = (c) => {
            const m = /rgba?\(([^)]+)\)/.exec(c || '')
            if (!m) return null
            const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
            return { r, g, b, a }
          }
          const over = (top, under) => ({
            r: top.r * top.a + under.r * (1 - top.a),
            g: top.g * top.a + under.g * (1 - top.a),
            b: top.b * top.a + under.b * (1 - top.a),
            a: 1,
          })
          const lum = (c) =>
            [c.r, c.g, c.b]
              .map((raw) => {
                const v = raw / 255
                return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
              })
              .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
          const bodyBg = parse(getComputedStyle(document.body).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 }
          const pillBg = over(parse(cs.backgroundColor) ?? bodyBg, bodyBg)
          const fg = over(parse(labelCs?.color || cs.color) ?? { r: 0, g: 0, b: 0, a: 1 }, pillBg)
          const [hi, lo] = [lum(fg), lum(pillBg)].sort((a, b) => b - a)
          const contrast = Number(((hi + 0.05) / (lo + 0.05)).toFixed(2))

          const probe = document.createElement('span')
          probe.style.color = 'var(--accent)'
          document.body.append(probe)
          const accentColor = getComputedStyle(probe).color
          probe.remove()

          return {
            count: ghosts.length,
            kind: el.dataset.kind ?? '',
            hidden: el.hidden,
            ariaHidden: el.getAttribute('aria-hidden'),
            position: cs.position,
            pointerEvents: cs.pointerEvents,
            width: Math.round(rect.width),
            height: Math.round(rect.height),
            left: Math.round(rect.left),
            top: Math.round(rect.top),
            right: Math.round(rect.right),
            bottom: Math.round(rect.bottom),
            onScreen:
              rect.width > 0 &&
              rect.height > 0 &&
              rect.left >= 0 &&
              rect.top >= 0 &&
              rect.right <= window.innerWidth &&
              rect.bottom <= window.innerHeight,
            borderRadius: Number.parseFloat(cs.borderTopLeftRadius),
            padding: `${cs.paddingTop} ${cs.paddingRight} ${cs.paddingBottom} ${cs.paddingLeft}`,
            borderWidth: cs.borderTopWidth,
            borderColor: cs.borderTopColor,
            accentColor,
            backgroundColor: cs.backgroundColor,
            color: cs.color,
            boxShadow: cs.boxShadow,
            fontSize: cs.fontSize,
            fontWeight: cs.fontWeight,
            lineHeight: cs.lineHeight,
            icoW: icoCs ? Math.round(Number.parseFloat(icoCs.width)) : 0,
            icoH: icoCs ? Math.round(Number.parseFloat(icoCs.height)) : 0,
            icoStroke: icoCs ? Number.parseFloat(icoCs.strokeWidth) : 0,
            icoColor: icoCs?.color ?? '',
            icoPath: ico?.querySelector('path')?.getAttribute('d') ?? '',
            labelText: label?.textContent ?? '',
            labelOverflow: labelCs?.overflow ?? '',
            labelEllipsis: labelCs?.textOverflow ?? '',
            labelWhiteSpace: labelCs?.whiteSpace ?? '',
            labelTruncated: Boolean(label && label.scrollWidth > label.clientWidth),
            contrast,
          }
        })

      const startGhostDrag = (srcSel, clientX, clientY) =>
        page.evaluate(
          ({ sel, x, y }) => {
            const src = document.querySelector(sel)
            if (!src) return { ok: false, missing: sel }
            const dt = new DataTransfer()
            let dragImg = null
            dt.setDragImage = (img, ox, oy) => {
              dragImg = {
                tag: img?.tagName ?? null,
                width: img?.width ?? null,
                height: img?.height ?? null,
                ox,
                oy,
              }
            }
            window.__ghostDt = dt
            window.__ghostSrc = src
            src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }))
            return { ok: true, dragImg }
          },
          { sel: srcSel, x: clientX, y: clientY }
        )

      const samePillShape = (a, b) =>
        a.height === b.height &&
        a.borderRadius >= 999 &&
        b.borderRadius >= 999 &&
        a.padding === b.padding &&
        a.borderWidth === b.borderWidth &&
        a.borderColor === b.borderColor &&
        a.backgroundColor === b.backgroundColor &&
        a.color === b.color &&
        a.boxShadow === b.boxShadow &&
        a.fontSize === b.fontSize &&
        a.fontWeight === b.fontWeight &&
        a.lineHeight === b.lineHeight

      // 1. Single long file: canvas suppression, truncation, cursor tracking, edge clamping, dragleave hide, dragend removal
      const singleStart = await startGhostDrag('.file-table tbody tr:first-child', 200, 300)
      await frame(page)
      const singleGhost = await inspectGhost()
      await page.evaluate(() => {
        document.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: 420, clientY: 360 }))
      })
      const movedGhost = await inspectGhost()
      await page.evaluate(() => {
        document.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: 1270, clientY: 890 }))
      })
      const clampedGhost = await inspectGhost()
      await page.evaluate(() => {
        document.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 }))
      })
      const zeroIgnoredGhost = await inspectGhost()
      await page.evaluate(() => {
        document.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, relatedTarget: null }))
      })
      const hiddenOnLeave = await page.evaluate(() => Boolean(document.querySelector('.drag-ghost')?.hidden))
      await page.evaluate(() => {
        document.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: 300, clientY: 260 }))
      })
      const shownAgain = await page.evaluate(() => {
        const el = document.querySelector('.drag-ghost')
        return Boolean(el && !el.hidden)
      })
      await page.evaluate(() => {
        window.__ghostSrc?.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: window.__ghostDt }))
      })
      await frame(page)
      const removedOnDragEnd = (await page.locator('.drag-ghost').count()) === 0

      // 2. Folder drag: identical pill geometry + Escape removal
      const folderStart = await startGhostDrag('.folder-row[data-folder-path="Contracts"]', 220, 240)
      await frame(page)
      const folderGhost = await inspectGhost()
      await page.evaluate(() => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })
      await frame(page)
      const removedOnEsc = (await page.locator('.drag-ghost').count()) === 0

      // 3. Multi-file drag: identical pill geometry + window blur removal
      await page.locator('.file-table tbody tr').nth(0).locator('input[type="checkbox"]').check()
      await page.locator('.file-table tbody tr').nth(1).locator('input[type="checkbox"]').check()
      const multiStart = await startGhostDrag('.file-table tbody tr:first-child', 260, 320)
      await frame(page)
      const multiGhost = await inspectGhost()
      await page.evaluate(() => window.dispatchEvent(new Event('blur')))
      await frame(page)
      const removedOnBlur = (await page.locator('.drag-ghost').count()) === 0
      await page.locator('.selection-bar').getByRole('button', { name: 'Clear selection' }).click()

      // 4. Clean removal directly on drop (without dispatching dragend)
      await startGhostDrag('.file-table tbody tr:first-child', 240, 280)
      await frame(page)
      const presentBeforeDrop = (await page.locator('.drag-ghost').count()) === 1
      await page.evaluate(() => {
        const tgt = document.querySelector('.folder-row[data-folder-path="Contracts"]')
        tgt?.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: window.__ghostDt }))
        tgt?.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: window.__ghostDt }))
        window.__ghostDt = null
        window.__ghostSrc = null
      })
      await frame(page)
      const removedOnDrop = (await page.locator('.drag-ghost').count()) === 0
      await waitChangesDone()

      check(
        `Drag ghost pill (${theme}): 1x1 canvas suppresses OS fade; single file, folder, and multi-file share identical pill geometry, ellipsis truncation, viewport clamping, WCAG >= 4.5:1 contrast, and clean removal on dragend/drop/blur/Escape`,
        singleStart.dragImg?.tag === 'CANVAS' &&
          singleStart.dragImg?.width === 1 &&
          singleStart.dragImg?.height === 1 &&
          folderStart.dragImg?.tag === 'CANVAS' &&
          multiStart.dragImg?.tag === 'CANVAS' &&
          singleGhost.count === 1 &&
          singleGhost.kind === 'file' &&
          singleGhost.ariaHidden === 'true' &&
          singleGhost.position === 'fixed' &&
          singleGhost.pointerEvents === 'none' &&
          singleGhost.onScreen &&
          singleGhost.width <= 200 &&
          singleGhost.labelOverflow === 'hidden' &&
          singleGhost.labelEllipsis === 'ellipsis' &&
          singleGhost.labelWhiteSpace === 'nowrap' &&
          singleGhost.labelTruncated &&
          singleGhost.icoW === 16 &&
          singleGhost.icoH === 16 &&
          singleGhost.icoStroke === 1.5 &&
          singleGhost.icoColor === singleGhost.accentColor &&
          singleGhost.contrast >= 4.5 &&
          movedGhost.left === 434 &&
          movedGhost.top === 374 &&
          clampedGhost.onScreen &&
          clampedGhost.right <= 1280 &&
          clampedGhost.bottom <= 900 &&
          zeroIgnoredGhost.left === clampedGhost.left &&
          zeroIgnoredGhost.top === clampedGhost.top &&
          hiddenOnLeave &&
          shownAgain &&
          removedOnDragEnd &&
          folderGhost.count === 1 &&
          folderGhost.kind === 'folder' &&
          folderGhost.onScreen &&
          folderGhost.icoW === 16 &&
          folderGhost.icoH === 16 &&
          folderGhost.icoStroke === 1.5 &&
          folderGhost.contrast >= 4.5 &&
          samePillShape(singleGhost, folderGhost) &&
          removedOnEsc &&
          multiGhost.count === 1 &&
          multiGhost.kind === 'multi' &&
          multiGhost.onScreen &&
          multiGhost.icoW === 16 &&
          multiGhost.icoH === 16 &&
          multiGhost.icoStroke === 1.5 &&
          multiGhost.contrast >= 4.5 &&
          samePillShape(singleGhost, multiGhost) &&
          removedOnBlur &&
          presentBeforeDrop &&
          removedOnDrop,
        JSON.stringify({
          singleStart,
          singleGhost,
          movedGhost: { left: movedGhost.left, top: movedGhost.top },
          clampedGhost: { left: clampedGhost.left, top: clampedGhost.top, right: clampedGhost.right, bottom: clampedGhost.bottom, onScreen: clampedGhost.onScreen },
          zeroIgnoredGhost: { left: zeroIgnoredGhost.left, top: zeroIgnoredGhost.top },
          hiddenOnLeave,
          shownAgain,
          removedOnDragEnd,
          folderGhost,
          removedOnEsc,
          multiGhost,
          removedOnBlur,
          presentBeforeDrop,
          removedOnDrop,
        })
      )
    }

    // 17h. Disabled dragging in Trash
    await page.locator('.sidebar').getByRole('button', { name: /Trash/ }).click()
    await page.locator('.files-pane.trash-view tbody tr').first().waitFor()
    const trashListDraggable = await page
      .locator('.files-pane.trash-view tbody tr')
      .first()
      .evaluate((el) => el.draggable)
    await page.getByRole('button', { name: 'Grid view' }).click()
    await page.locator('.tile.v1').first().waitFor()
    const trashGridDraggable = await page.locator('.tile.v1').first().evaluate((el) => el.draggable)

    check(
      `Drag-and-drop (${theme}): Escape keeps Ask/search open without stray selection, blur cleans up, child controls excluded, external Files overlay works, Trash disables dragging`,
      afterEscAsk.dragging === 0 &&
        afterEscAsk.targets === 0 &&
        afterEscAsk.selected === 0 &&
        afterEscAsk.askStillOpen &&
        afterEscSearch.query === 'notes' &&
        afterEscSearch.dragging === 0 &&
        afterEscSearch.targets === 0 &&
        afterBlurCancel.dragging === 0 &&
        afterBlurCancel.targets === 0 &&
        childDragBlocked &&
        externalOverlayWorks &&
        externalOverlayClosed &&
        trashListDraggable === false &&
        trashGridDraggable === false,
      JSON.stringify({
        afterEscAsk,
        afterEscSearch,
        afterBlurCancel,
        childDragBlocked,
        externalOverlayWorks,
        externalOverlayClosed,
        trashListDraggable,
        trashGridDraggable,
      })
    )

    await ctx.close()
  }

  // 18. Dragging disabled in read-only (recovery password) mode
  {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    await seedDriveInState(wallet, state, {
      withFiles: true,
      withTrash: true,
      password: 'correct horse battery staple',
    })
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await ctx.newPage()
    watch(page)
    await attachOfflineHarness(ctx, page, wallet, state)
    await page.addInitScript(() => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:layout', 'list')
      localStorage.setItem('0gdrive:theme', 'dark')
    })
    await page.goto(server.url)
    await page.getByRole('button', { name: 'Lost access to your wallet?' }).click()
    await page.getByLabel('Email address').fill('ana@example.com')
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.getByLabel('Verification code').fill('123456')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('textbox', { name: 'Wallet address' }).fill(wallet.address)
    await page.getByLabel('Recovery password', { exact: true }).fill('correct horse battery staple')
    await page.getByRole('button', { name: 'Open drive' }).click()
    await page.locator('.file-table tbody tr').first().waitFor({ timeout: 20_000 })

    const roList = await page.evaluate(() => ({
      fileDraggable: document.querySelector('.file-table tbody tr')?.draggable,
      folderDraggable: document.querySelector('.folder-row')?.draggable,
    }))
    await page.getByRole('button', { name: 'Grid view' }).click()
    await page.locator('.tile.v1').first().waitFor()
    const roGrid = await page.evaluate(() => ({
      tileDraggable: document.querySelector('.tile.v1')?.draggable,
      folderTileDraggable: document.querySelector('.folder-tile')?.draggable,
    }))
    check(
      'Drag-and-drop: read-only mode disables dragging on all file and folder rows and tiles',
      roList.fileDraggable === false &&
        roList.folderDraggable === false &&
        roGrid.tileDraggable === false &&
        roGrid.folderTileDraggable === false,
      JSON.stringify({ roList, roGrid })
    )
    await ctx.close()
  }
}
