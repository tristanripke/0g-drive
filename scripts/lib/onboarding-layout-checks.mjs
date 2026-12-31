// Onboarding, setup step cards, start icon, existing-account code step, and wallet picker layout checks.

import { ethers } from 'ethers'
import { OfflineState, attachOfflineHarness, seedDriveInState } from './offline-harness.mjs'
import { measureTopBar } from './layout-audit-helpers.mjs'

function createOnboardingHelpers(check) {
  async function checkWelcomeCard(page, label, { phone = false } = {}) {
    const geom = await page.evaluate(({ phone }) => {
      const header = document.querySelector('.header')
      const stage = document.querySelector('.start-stage')
      const card = document.querySelector('.start-card.welcome')
      if (!header || !stage || !card) return { ok: false, missing: true }
      const headerR = header.getBoundingClientRect()
      const stageR = stage.getBoundingClientRect()
      const cardR = card.getBoundingClientRect()
      const cs = getComputedStyle(card)
      const radius = Number.parseFloat(cs.borderTopLeftRadius)
      const bottomRadius = Number.parseFloat(cs.borderBottomLeftRadius)
      const borderW = Number.parseFloat(cs.borderTopWidth)
      const sideBorderW = Number.parseFloat(cs.borderLeftWidth) + Number.parseFloat(cs.borderRightWidth) + Number.parseFloat(cs.borderBottomWidth)
      const vw = document.body.clientWidth
      const leftGap = cardR.left
      const rightGap = vw - cardR.right
      const bottomGap = window.innerHeight - cardR.bottom
      const centerDx = Math.abs((cardR.left + cardR.right) / 2 - (stageR.left + stageR.right) / 2)
      const centerDy = Math.abs((cardR.top + cardR.bottom) / 2 - (stageR.top + stageR.bottom) / 2)
      const ok = phone
        ? radius === 24 &&
          bottomRadius === 0 &&
          borderW > 0 &&
          sideBorderW === 0 &&
          cardR.top >= headerR.bottom + 80 &&
          Math.abs(leftGap) <= 1 &&
          Math.abs(rightGap) <= 1 &&
          Math.abs(bottomGap) <= 1 &&
          cardR.height < stageR.height - 80 &&
          !card.querySelector('.sheet-grab')
        : cardR.height < 540 &&
          cardR.width <= 601 &&
          radius > 0 &&
          borderW > 0 &&
          centerDx <= 2 &&
          centerDy <= 2
      return {
        ok,
        phone,
        cardW: Math.round(cardR.width),
        cardH: Math.round(cardR.height),
        stageH: Math.round(stageR.height),
        radius,
        bottomRadius,
        borderW,
        sideBorderW,
        leftGap: Math.round(leftGap),
        rightGap: Math.round(rightGap),
        bottomGap: Math.round(bottomGap),
        topGap: Math.round(cardR.top - headerR.bottom),
        centerDx: Math.round(centerDx),
        centerDy: Math.round(centerDy),
      }
    }, { phone })
    check(`${label}: welcome card layout`, Boolean(geom.ok), JSON.stringify(geom))
  }

  async function checkStepCardFit(page, label, { phone = false } = {}) {
    const geom = await page.evaluate(({ phone }) => {
      const header = document.querySelector('.header')
      const stage = document.querySelector('.start-stage.steps')
      const card = document.querySelector('.step-card')
      const body = document.querySelector('.step-body')
      const reason = body?.querySelector('.field-reason')
      const fieldRow = body?.querySelector('.form-field-row')
      const main = body?.querySelector('.app-main')
      const foot = body?.querySelector('.card-foot')
      if (!header || !stage || !card || !body || !main) return { ok: false, missing: true }
      const headerR = header.getBoundingClientRect()
      const stageR = stage.getBoundingClientRect()
      const cardR = card.getBoundingClientRect()
      const bodyR = body.getBoundingClientRect()
      const mainR = main.getBoundingClientRect()
      const lastR = (foot ?? main).getBoundingClientRect()
      const cs = getComputedStyle(card)
      const radius = Number.parseFloat(cs.borderTopLeftRadius)
      const bottomRadius = Number.parseFloat(cs.borderBottomLeftRadius)
      const borderW = Number.parseFloat(cs.borderTopWidth)
      const sideBorderW = Number.parseFloat(cs.borderLeftWidth) + Number.parseFloat(cs.borderRightWidth) + Number.parseFloat(cs.borderBottomWidth)
      const vw = document.body.clientWidth
      const leftGap = cardR.left
      const rightGap = vw - cardR.right
      const bottomGap = window.innerHeight - cardR.bottom
      const belowLast = Math.round(cardR.bottom - lastR.bottom)
      const statusRow = body.querySelector('.funds-balance')
      const reasonGap = reason ? Math.round((statusRow ?? fieldRow ?? main).getBoundingClientRect().top - reason.getBoundingClientRect().bottom) : 0
      const fieldToMainGap = fieldRow ? Math.round(mainR.top - fieldRow.getBoundingClientRect().bottom) : 0
      const inputEl = fieldRow ? (fieldRow.querySelector('.funds-amount') ?? fieldRow.querySelector('.key-input')) : null
      const btnEl = main.querySelector('.btn')
      const inputH = inputEl ? Math.round(inputEl.getBoundingClientRect().height) : null
      const btnH = btnEl ? Math.round(btnEl.getBoundingClientRect().height) : null
      const expectedCtlH = phone ? 44 : 40
      const ctlHeightMatch =
        !inputEl || !btnEl || (Math.abs(inputH - btnH) <= 1 && Math.abs(inputH - expectedCtlH) <= 1)
      const centerDx = Math.abs((cardR.left + cardR.right) / 2 - (stageR.left + stageR.right) / 2)
      const centerDy = Math.abs((cardR.top + cardR.bottom) / 2 - (stageR.top + stageR.bottom) / 2)
      const bodyCenterDy = Math.abs((bodyR.top + bodyR.bottom) / 2 - (cardR.top + cardR.bottom) / 2)
      const ok = phone
        ? bodyR.height < 420 &&
          cardR.height < stageR.height - 80 &&
          Math.abs(bottomGap) <= 1 &&
          reasonGap <= 36 &&
          fieldToMainGap <= 24 &&
          ctlHeightMatch &&
          radius === 24 &&
          bottomRadius === 0 &&
          borderW > 0 &&
          sideBorderW === 0 &&
          cardR.top >= headerR.bottom + 80 &&
          Math.abs(leftGap) <= 1 &&
          Math.abs(rightGap) <= 1 &&
          !card.querySelector('.sheet-grab')
        : cardR.height < 420 &&
          belowLast <= 40 &&
          reasonGap <= 36 &&
          fieldToMainGap <= 24 &&
          ctlHeightMatch &&
          centerDx <= 2 &&
          centerDy <= 2 &&
          radius > 0 &&
          borderW > 0
      return {
        ok,
        cardH: Math.round(cardR.height),
        bodyH: Math.round(bodyR.height),
        stageH: Math.round(stageR.height),
        inputH,
        btnH,
        ctlHeightMatch,
        radius,
        bottomRadius,
        borderW,
        sideBorderW,
        leftGap: Math.round(leftGap),
        rightGap: Math.round(rightGap),
        bottomGap: Math.round(bottomGap),
        belowLast,
        reasonGap,
        fieldToMainGap,
        centerDx: Math.round(centerDx),
        centerDy: Math.round(centerDy),
        bodyCenterDy: Math.round(bodyCenterDy),
      }
    }, { phone })
    check(`${label}: content-fit step card`, Boolean(geom.ok), JSON.stringify(geom))
  }

  async function checkOnboardingPreview(page, label, { phone = false } = {}) {
    const info = await page.evaluate(({ phone }) => {
      const pv = document.querySelector('.sample-drive')
      const stage = document.querySelector('.sample-drive-stage')
      const veil = document.querySelector('.sample-drive-veil')
      const headGap = document.querySelector('.sample-drive-head-gap')
      const body = document.querySelector('.sample-drive-body')
      const bar = document.querySelector('.sample-drive-bar')
      const crumb = document.querySelector('.sample-drive-crumb')
      const actions = document.querySelector('.sample-drive-actions')
      const deskBtns = document.querySelector('.sample-drive-desk-btns')
      const fab = document.querySelector('.sample-drive-fab')
      const fabUpload = document.querySelector('.sample-drive-fab-upload')
      const fabFolder = document.querySelector('.sample-drive-fab-folder')
      const header = document.querySelector('.header')
      if (!pv || !stage || !veil || !headGap || !body || !bar || !crumb || !actions || !deskBtns || !fab || !fabUpload || !fabFolder || !header) {
        return { ok: false, missing: true }
      }
      const pvCs = getComputedStyle(pv)
      const stageCs = getComputedStyle(stage)
      const veilCs = getComputedStyle(veil)
      const barR = bar.getBoundingClientRect()
      const noPill = !document.querySelector('.sample-pill') && !pv.textContent?.includes('Sample files')
      const driveTopGap = Math.round(body.getBoundingClientRect().top - headGap.getBoundingClientRect().bottom)
      const bodyPadTop = getComputedStyle(body).paddingTop
      const crumbR = crumb.getBoundingClientRect()
      const actionsR = actions.getBoundingClientRect()
      const deskBtnsCs = getComputedStyle(deskBtns)
      const fabCs = getComputedStyle(fab)
      const vw = document.body.clientWidth
      const commonOk =
        pv.getAttribute('aria-hidden') === 'true' &&
        pv.hasAttribute('inert') &&
        pvCs.pointerEvents === 'none' &&
        stageCs.filter === 'blur(1.5px)' &&
        Math.abs(Number.parseFloat(stageCs.opacity) - 0.8) < 0.02 &&
        veilCs.backgroundImage.includes('radial-gradient') &&
        veilCs.pointerEvents === 'none' &&
        noPill &&
        driveTopGap === 0 &&
        bodyPadTop === '0px'
      if (!phone) {
        const rightAligned =
          deskBtnsCs.display !== 'none' &&
          fabCs.display === 'none' &&
          actionsR.left > crumbR.right + 100 &&
          Math.abs(barR.right - actionsR.right) <= 2
        return {
          ok: commonOk && rightAligned,
          commonOk,
          rightAligned,
          filter: stageCs.filter,
          opacity: stageCs.opacity,
          veilBg: veilCs.backgroundImage.slice(0, 40),
          noPill,
          driveTopGap,
          bodyPadTop,
          crumbRight: Math.round(crumbR.right),
          actionsLeft: Math.round(actionsR.left),
          actionsRight: Math.round(actionsR.right),
          barRight: Math.round(barR.right),
        }
      }
      const fabR = fab.getBoundingClientRect()
      const upR = fabUpload.getBoundingClientRect()
      const flR = fabFolder.getBoundingClientRect()
      const headerR = header.getBoundingClientRect()
      const phoneFabOk =
        deskBtnsCs.display === 'none' &&
        fabCs.display !== 'none' &&
        vw - fabR.right >= 12 &&
        vw - fabR.right <= 24 &&
        window.innerHeight - fabR.bottom >= 12 &&
        window.innerHeight - fabR.bottom <= 24 &&
        flR.right < upR.left &&
        fabR.top > headerR.bottom + 200
      return {
        ok: commonOk && phoneFabOk,
        commonOk,
        phoneFabOk,
        filter: stageCs.filter,
        opacity: stageCs.opacity,
        veilBg: veilCs.backgroundImage.slice(0, 40),
        noPill,
        driveTopGap,
        bodyPadTop,
        deskBtnsDisplay: deskBtnsCs.display,
        fabRightGap: Math.round(vw - fabR.right),
        fabBottomGap: Math.round(window.innerHeight - fabR.bottom),
        folderRight: Math.round(flR.right),
        uploadLeft: Math.round(upR.left),
      }
    }, { phone })
    check(`${label}: faded sample-drive preview without a label, drive right below the header`, Boolean(info.ok), JSON.stringify(info))
  }

  async function checkStartIcon(page, themeLabel) {
    const iconInfo = await page.evaluate(() => {
      const svg = document.querySelector('.start-icon')
      const card = document.querySelector('.start-card.welcome')
      if (!svg || !card) return { ok: false, missing: true }
      const r = svg.getBoundingClientRect()
      const grads = [...svg.querySelectorAll('linearGradient')]
      const paths = [...svg.querySelectorAll('path')]
      const badPaths = paths.filter((p) => {
        const d = p.getAttribute('d')
        return !d || d.trim().length === 0 || p.getTotalLength() <= 0
      }).length
      const shapes = [...svg.querySelectorAll('path, rect, circle')]
      const zeroBox = shapes.filter((s) => {
        const b = s.getBBox()
        return b.width === 0 && b.height === 0
      }).length
      const gradIdsValid =
        grads.length > 0 && grads.every((g) => Boolean(g.id) && g.querySelectorAll('stop').length >= 2)
      const knockEl = svg.querySelector('path[stroke="var(--start-icon-knock)"]')
      const cardBg = getComputedStyle(card).backgroundColor
      const knockColor = knockEl ? getComputedStyle(knockEl).stroke : null
      const ok =
        r.width >= 70 &&
        r.height >= 70 &&
        gradIdsValid &&
        badPaths === 0 &&
        zeroBox === 0 &&
        knockColor === cardBg
      return {
        ok,
        width: Math.round(r.width),
        height: Math.round(r.height),
        grads: grads.length,
        badPaths,
        zeroBox,
        cardBg,
        knockColor,
      }
    })
    check(`Welcome start icon (${themeLabel})`, Boolean(iconInfo.ok), JSON.stringify(iconInfo))
  }

  return { checkWelcomeCard, checkStepCardFit, checkOnboardingPreview, checkStartIcon }
}

export async function runOnboardingLayoutChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
  checkFundsAmountPill,
  shot,
  setupTopBar,
}) {
  const { checkWelcomeCard, checkStepCardFit, checkOnboardingPreview, checkStartIcon } = createOnboardingHelpers(check)

  for (const themeLabel of ['dark', 'light']) {
    const state = new OfflineState()
    state.verdict = 'stop'
    state.stopReason = 'no_funds'
    const wallet = ethers.Wallet.createRandom()
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: themeLabel })
    const page = await context.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(context, page, wallet, state)
    await page.addInitScript((t) => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', t)
    }, themeLabel)

    await page.goto(server.url)
    await page.getByRole('heading', { name: 'Your files, for your eyes only' }).waitFor()
    await checkStartIcon(page, themeLabel)
    if (themeLabel === 'dark') {
      const font = await page.evaluate(async () => {
        await document.fonts.ready
        const faces = [...document.fonts].filter((f) => f.family.replace(/"/g, '') === 'Albert Sans Variable')
        return { family: getComputedStyle(document.body).fontFamily, loaded: faces.some((f) => f.status === 'loaded') }
      })
      check('Albert Sans font bundled and loaded', /^"?Albert Sans Variable"?/.test(font.family) && font.loaded, JSON.stringify(font))
    }
    await auditPage(page, `Welcome 1280 ${themeLabel}`)
    await checkWelcomeCard(page, `Welcome 1280 ${themeLabel}`)
    await checkOnboardingPreview(page, `Welcome 1280 ${themeLabel}`)
    await shot(page, `01-welcome-1280-${themeLabel}`)

    await page.setViewportSize({ width: 800, height: 800 })
    await auditPage(page, `Welcome 800 ${themeLabel}`)
    await checkWelcomeCard(page, `Welcome 800 ${themeLabel}`)
    if (themeLabel === 'dark') {
      const m800 = await measureTopBar(page)
      check(
        'Setup .standalone-view 800px keeps 24 px side margins',
        Boolean(m800 && Math.abs(m800.headerLeft - 24) <= 0.5 && Math.abs(m800.headerRightGap - 24) <= 0.5),
        JSON.stringify(m800)
      )
      await page.setViewportSize({ width: 1024, height: 768 })
      const m1024 = await measureTopBar(page)
      setupTopBar['1024x768'] = m1024
      check(
        'Setup .standalone-view 1024px keeps 24 px side margins',
        Boolean(m1024 && Math.abs(m1024.headerLeft - 24) <= 0.5 && Math.abs(m1024.headerRightGap - 24) <= 0.5),
        JSON.stringify(m1024)
      )
      await page.setViewportSize({ width: 1280, height: 800 })
      setupTopBar['1280x800'] = await measureTopBar(page)
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await checkStartIcon(page, `${themeLabel} 390`)
    await auditPage(page, `Welcome 390 ${themeLabel}`, { phone: true })
    await checkWelcomeCard(page, `Welcome 390 ${themeLabel}`, { phone: true })
    await checkOnboardingPreview(page, `Welcome 390 ${themeLabel}`, { phone: true })
    if (themeLabel === 'dark') {
      const standalonePhoneTheme = await page.evaluate(() => {
        const btn = document.querySelector('.standalone-view .header .theme-switch')
        return Boolean(btn && getComputedStyle(btn).display !== 'none')
      })
      check('Standalone onboarding keeps theme toggle visible on Phone 390', standalonePhoneTheme)
    }
    await shot(page, `01-welcome-390-${themeLabel}`)
    await page.setViewportSize({ width: 1280, height: 900 })

    await page.getByRole('button', { name: 'Get started' }).click()
    await page.getByRole('heading', { name: 'Sign in to 0G Storage' }).waitFor()
    if (themeLabel === 'dark') {
      check(
        'Onboarding header omits .wallet-pill and Wallet menu',
        (await page.locator('.header .wallet-pill').count()) === 0 &&
          (await page.getByRole('button', { name: 'Wallet menu' }).count()) === 0
      )
      check('Onboarding header exposes theme toggle', (await page.locator('.header .theme-switch').count()) === 1)
      const gutter = await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter)
      check('Runtime desktop .standalone-view html scrollbar-gutter is auto (viewport-locked)', gutter === 'auto', String(gutter))
      const emailField = page.getByLabel('Email address')
      await emailField.focus()
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations({ subtree: true })
            .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined))
        )
      )
      const emailFocus = await page.evaluate(() => {
        const el = document.querySelector('#step-email')
        if (!el) return { ok: false, missing: true }
        const cs = getComputedStyle(el)
        const probe = document.createElement('span')
        probe.style.color = 'var(--accent)'
        document.body.append(probe)
        const accent = getComputedStyle(probe).color
        probe.remove()
        return {
          ok: cs.outlineStyle === 'none' && cs.borderTopColor === accent && cs.boxShadow !== 'none',
          outlineStyle: cs.outlineStyle,
          borderTopColor: cs.borderTopColor,
          accent,
          boxShadow: cs.boxShadow,
        }
      })
      check('Single-border focus on email text field', Boolean(emailFocus.ok), JSON.stringify(emailFocus))
    }
    await auditPage(page, `Sign-in email 1280 ${themeLabel}`)
    await checkStepCardFit(page, `Sign-in email 1280 ${themeLabel}`)
    await shot(page, `02-signin-1280-${themeLabel}`)

    await page.getByLabel('Email address').fill('ana@example.com')
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.getByRole('heading', { name: 'Enter the code' }).waitFor()
    if (themeLabel === 'dark') {
      check('Code step has Send a new code', (await page.getByRole('button', { name: 'Send a new code' }).count()) === 1)
      await page.getByRole('button', { name: 'Back' }).click()
      check('Back preserves email in field', (await page.getByLabel('Email address').inputValue()) === 'ana@example.com')
      const backFocus = await page.evaluate(() => {
        const active = document.activeElement
        return active ? `${active.tagName.toLowerCase()}#${active.id}` : null
      })
      check('Back moves focus into the email step, not onto its Back button', backFocus === 'input#step-email' || backFocus === 'h1#step-title', String(backFocus))
      await page.getByRole('button', { name: 'Send code' }).click()
      await page.getByRole('heading', { name: 'Enter the code' }).waitFor()
    }
    await auditPage(page, `Code step 1280 ${themeLabel}`)
    await checkStepCardFit(page, `Code step 1280 ${themeLabel}`)
    await shot(page, `03-code-1280-${themeLabel}`)

    await page.setViewportSize({ width: 390, height: 844 })
    await auditPage(page, `Code step 390 ${themeLabel}`, { phone: true })
    await checkStepCardFit(page, `Code step 390 ${themeLabel}`, { phone: true })
    const headerNoOverlap = await page.evaluate(() => {
      const brand = document.querySelector('.header .brand')
      const pills = document.querySelector('.header .status-pills')
      if (!brand || !pills) return { ok: false, missing: true }
      const br = brand.getBoundingClientRect()
      const pr = pills.getBoundingClientRect()
      return { ok: br.right <= pr.left - 4, brandRight: Math.round(br.right), pillsLeft: Math.round(pr.left) }
    })
    check(`Code step 390 ${themeLabel}: onboarding header brand and controls do not overlap`, Boolean(headerNoOverlap.ok), JSON.stringify(headerNoOverlap))
    await shot(page, `03-code-390-${themeLabel}`)
    await page.setViewportSize({ width: 1280, height: 900 })

    await page.getByLabel('Verification code').fill('123456')
    await page.getByRole('button', { name: 'Continue' }).click()
    const stepFocus = async (label) =>
      page.evaluate((label) => {
        const card = document.querySelector('.step-card')
        const active = document.activeElement
        return { label, inCard: Boolean(card && active && card.contains(active)), active: active ? `${active.tagName.toLowerCase()}#${active.id}` : null }
      }, label)
    await page.getByRole('heading', { name: 'Add funds' }).waitFor()
    if (themeLabel === 'dark') {
      const fundsFocus = await stepFocus('Add funds')
      check('Start flow moves focus to the Add funds step title after Continue', fundsFocus.active === 'h1#step-title', JSON.stringify(fundsFocus))
      check(
        'Add funds setup footer exposes Switch wallet',
        (await page.locator('.card-foot').getByRole('button', { name: 'Switch wallet' }).count()) === 1
      )
    }
    await auditPage(page, `Add funds step 1280 ${themeLabel}`)
    await checkStepCardFit(page, `Add funds step 1280 ${themeLabel}`)
    await checkFundsAmountPill(page, `Add funds step 1280 ${themeLabel}`, { expectAlignedButton: true })
    await shot(page, `04-funds-1280-${themeLabel}`)

    await page.setViewportSize({ width: 800, height: 800 })
    await auditPage(page, `Add funds step 800 ${themeLabel}`)
    await checkStepCardFit(page, `Add funds step 800 ${themeLabel}`)
    await checkFundsAmountPill(page, `Add funds step 800 ${themeLabel}`, { expectAlignedButton: true })

    await page.setViewportSize({ width: 390, height: 844 })
    await auditPage(page, `Add funds step 390 ${themeLabel}`, { phone: true })
    await checkStepCardFit(page, `Add funds step 390 ${themeLabel}`, { phone: true })
    await checkOnboardingPreview(page, `Add funds step 390 ${themeLabel}`, { phone: true })
    await checkFundsAmountPill(page, `Add funds step 390 ${themeLabel}`, { expectAlignedButton: true })
    await shot(page, `04-funds-390-${themeLabel}`)
    await page.setViewportSize({ width: 1280, height: 900 })

    state.verdict = 'serve'
    state.stopReason = undefined
    await page.reload()
    await page.getByRole('heading', { name: 'Sign in to 0G Storage' }).waitFor()
    await page.getByLabel('Email address').fill('ana@example.com')
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.getByLabel('Verification code').fill('123456')
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.getByRole('heading', { name: 'Create your drive' }).waitFor()
    if (themeLabel === 'dark') {
      const createFocus = await stepFocus('Create your drive')
      check('Start flow moves focus to the Create your drive step title', createFocus.active === 'h1#step-title', JSON.stringify(createFocus))
      check('Create drive foot has Import a key file', (await page.getByRole('button', { name: 'Import a key file' }).count()) === 1)
      check(
        'Create drive foot has Switch wallet',
        (await page.locator('.card-foot').getByRole('button', { name: 'Switch wallet' }).count()) === 1
      )
    }
    await auditPage(page, `Create drive step 1280 ${themeLabel}`)
    await checkStepCardFit(page, `Create drive step 1280 ${themeLabel}`)
    await shot(page, `05-create-1280-${themeLabel}`)

    await context.close()
  }
}

export async function runExistingAccountCodeStepCheck({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
}) {
  {
    // the email's account already holds the drive of another wallet: the first Continue on the code step moves on
    const state = new OfflineState()
    const owner = ethers.Wallet.createRandom()
    await seedDriveInState(owner, state, { withFiles: false })
    const wallet = ethers.Wallet.createRandom()
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: 'dark' })
    const page = await context.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(context, page, wallet, state)
    await page.addInitScript(() => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', 'dark')
    })
    await page.goto(server.url)
    await page.getByRole('button', { name: 'Get started' }).click()
    await page.getByRole('heading', { name: 'Sign in to 0G Storage' }).waitFor()
    await page.getByLabel('Email address').fill('ana@example.com')
    await page.getByRole('button', { name: 'Send code' }).click()
    await page.getByLabel('Verification code').fill('123456')
    await page.getByRole('button', { name: 'Continue' }).click()
    const otherWalletStep = await page
      .getByRole('heading', { name: 'This account belongs to another wallet' })
      .waitFor({ timeout: 15_000 })
      .then(
        () => true,
        () => false
      )
    const otherWalletScreen = {
      otherWalletStep,
      codeField: await page.getByLabel('Verification code').count(),
      emailField: await page.getByLabel('Email address').count(),
      connectOther: await page.getByRole('button', { name: 'Connect the other wallet' }).count(),
    }
    check(
      'Code step: when the account holds another wallet\'s drive, the first Continue opens that step on its email screen',
      otherWalletScreen.otherWalletStep &&
        otherWalletScreen.codeField === 0 &&
        otherWalletScreen.emailField === 1 &&
        otherWalletScreen.connectOther === 1,
      JSON.stringify(otherWalletScreen)
    )
    await context.close()
  }
}

export async function runWalletPickerLayoutChecks({
  browser,
  server,
  check,
  consoleErrors,
  pageErrors,
  consoleEntry,
  auditPage,
  shot,
}) {
  for (const themeLabel of ['dark', 'light']) {
    const state = new OfflineState()
    const wallet = ethers.Wallet.createRandom()
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: themeLabel })
    const page = await ctx.newPage()
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
    await attachOfflineHarness(ctx, page, wallet, state, { walletPicker: true })
    await page.addInitScript((t) => {
      localStorage.setItem('0gdrive:smart-search', 'off')
      localStorage.setItem('0gdrive:theme', t)
    }, themeLabel)
    await page.goto(server.url)
    await page.locator('.welcome-cta').waitFor()
    await page.locator('.welcome-cta').click()
    await page.locator('.start-stage .wallet-picker .wallet-option').first().waitFor()
    const pickerState = await page.evaluate(() => {
      const names = [...document.querySelectorAll('.wallet-picker .wallet-name')].map((el) => el.textContent?.trim())
      return {
        inStage: Boolean(document.querySelector('.main.start-stage .wallet-picker')),
        backdropCount: document.querySelectorAll('.modal-backdrop').length,
        welcomeCount: document.querySelectorAll('.welcome.start-card').length,
        anyOptionFocused: Boolean(document.activeElement?.closest('.wallet-option')),
        names,
      }
    })
    check(
      `Choose a wallet 1280 ${themeLabel}: in-place inside .start-stage with MetaMask, Phantom, Rabby, WalletConnect and no auto-focused option`,
      pickerState.inStage &&
        pickerState.backdropCount === 0 &&
        pickerState.welcomeCount === 0 &&
        !pickerState.anyOptionFocused &&
        JSON.stringify(pickerState.names) === JSON.stringify(['MetaMask', 'Phantom', 'Rabby', 'WalletConnect']),
      JSON.stringify(pickerState)
    )
    await auditPage(page, `Choose a wallet 1280 ${themeLabel}`)
    await shot(page, `01b-wallet-picker-1280-${themeLabel}`)
    await page.setViewportSize({ width: 390, height: 844 })
    await auditPage(page, `Choose a wallet 390 ${themeLabel}`, { phone: true })
    await shot(page, `01b-wallet-picker-390-${themeLabel}`)
    await page.locator('.wallet-picker .step-back button').click()
    await page.locator('.welcome.start-card').waitFor()
    await ctx.close()
  }
}
