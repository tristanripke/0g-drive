// Shared static style/i18n audits, page geometry auditors, assistant route fixtures,
// menu keyboard/shape checks, and color contrast utilities for test-layout-offline.mjs.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { extname, resolve } from 'node:path'
import { auditAssistantStyles, auditWebStyles } from './visual-system.mjs'

export function runStaticStyleAndCopyChecks({ root, check }) {
  {
    const { body, badSize, badWeight, badRadius, offGrid } = auditWebStyles(root)
    check('tokens.css + style.css: font sizes only from scale', badSize.length === 0, JSON.stringify(badSize))
    check('tokens.css + style.css: weights only 400, 500, 600', badWeight.length === 0, JSON.stringify(badWeight))
    check('tokens.css + style.css: corners only 8, 16, 24 px or pill', badRadius.length === 0, JSON.stringify(badRadius))
    check('tokens.css + style.css: spacing on 4 px grid', offGrid.length === 0, JSON.stringify(offGrid))
    check('style.css: html reserves stable scrollbar gutter', /html\s*\{[^}]*scrollbar-gutter:\s*stable\s*;/.test(body))
  }

  {
    const { body, badSize, badWeight, badRadius, offGrid } = auditAssistantStyles(root)
    const bodyNoTheme = body
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/:root\[data-theme='light'\]\s*\{[^}]*\}/g, '')
      .replace(/:root\[data-layout='phone'\]\s*\{[^}]*\}/g, '')
    const literalColor = [...bodyNoTheme.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g)].map((m) => m[0])
    check('assistant/style.css: font sizes only from scale', badSize.length === 0, JSON.stringify(badSize))
    check('assistant/style.css: weights only 400, 500, 600', badWeight.length === 0, JSON.stringify(badWeight))
    check('assistant/style.css: corners only 8, 16, 24 px, pill, or 50%', badRadius.length === 0, JSON.stringify(badRadius))
    check('assistant/style.css: spacing on 4 px grid', offGrid.length === 0, JSON.stringify(offGrid))
    check('assistant/style.css: zero literal colors in component rules', literalColor.length === 0, JSON.stringify(literalColor))

    const assistCatalog = JSON.parse(readFileSync(resolve(root, 'assistant/src/i18n/en.json'), 'utf8'))
    const badAssistCopy = []
    for (const [k, v] of Object.entries(assistCatalog)) {
      const texts = typeof v === 'string' ? [v] : [v.one, v.other].filter(Boolean)
      if (texts.some((s) => /[\u2014\u2013;]/.test(s))) badAssistCopy.push(k)
    }
    check('assistant UI copy (i18n en.json): zero em-dash, en-dash, or semicolon', badAssistCopy.length === 0, JSON.stringify(badAssistCopy))
  }

  {
    const catalogRaw = readFileSync(resolve(root, 'web/src/i18n/en.json'), 'utf8')
    const catalog = JSON.parse(catalogRaw)
    const keys = Object.keys(catalog)
    const badPunct = []
    const badShape = []
    for (const [k, v] of Object.entries(catalog)) {
      const texts = typeof v === 'string' ? [v] : v && typeof v === 'object' && typeof v.one === 'string' && typeof v.other === 'string' ? [v.one, v.other] : null
      if (!texts) {
        badShape.push(k)
        continue
      }
      for (const s of texts) {
        if (!s.trim()) badShape.push(k)
        if (/[\u2014\u2013;]/.test(s)) badPunct.push(k)
      }
    }
    const collectSrc = (dir) => {
      const out = []
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = resolve(dir, entry.name)
        if (entry.isDirectory()) out.push(...collectSrc(full))
        else if (/\.(ts|tsx)$/.test(entry.name)) out.push(readFileSync(full, 'utf8'))
      }
      return out
    }
    const allSrc = collectSrc(resolve(root, 'web/src')).join('\n')
    const orphanKeys = keys.filter((k) => !allSrc.includes(`'${k}'`) && !allSrc.includes(`"${k}"`))
    check(`i18n en.json: valid catalog (${keys.length} keys)`, keys.length > 0 && badShape.length === 0, JSON.stringify(badShape))
    check('i18n en.json: zero em-dash, en-dash, or semicolon', badPunct.length === 0, JSON.stringify(badPunct))
    check('i18n en.json: zero unused orphan keys', orphanKeys.length === 0, JSON.stringify(orphanKeys))
  }
}

export // waits for time-based animations that will end. A scroll-driven one (animation-timeline: scroll()) never finishes.
async function settleAnimations(page) {
  await page.waitForFunction(
    () =>
      document
        .getAnimations()
        .every(
          (a) =>
            !(a.timeline instanceof DocumentTimeline) ||
            a.effect?.getComputedTiming().iterations === Infinity ||
            a.playState !== 'running'
        ),
    null,
    { timeout: 10_000 }
  )
}

export async function dismissToasts(page) {
  while ((await page.locator('.toast-stack .toast-close').count()) > 0) {
    await page.locator('.toast-stack .toast-close').first().click()
  }
  await page.locator('.toast-stack .toast').waitFor({ state: 'detached' })
}

export const consoleEntry = (m) => {
  const source = m.location()?.url
  return source ? `${m.text()} (${source})` : m.text()
}

// The shape and colours of an open menu, its first item and the item with the keyboard focus.
// Every menu reads one shared token set, so these values must agree across menus.
export const readMenuShape = ({ menu, item }) => {
  const box = document.querySelector(menu)
  const items = box ? [...box.querySelectorAll(item)].filter((el) => el.getClientRects().length > 0) : []
  if (!box || items.length === 0) return { ok: false, found: Boolean(box), items: items.length }
  const m = getComputedStyle(box)
  const i = getComputedStyle(items[0])
  const active = document.activeElement
  const focused = active && box.contains(active) && active !== box ? getComputedStyle(active) : null
  return {
    ok: true,
    radius: Number.parseFloat(m.borderTopLeftRadius),
    pad: Number.parseFloat(m.paddingTop),
    padX: Number.parseFloat(m.paddingLeft),
    itemRadius: Number.parseFloat(i.borderTopLeftRadius),
    itemH: Math.round(items[0].getBoundingClientRect().height),
    itemPadX: i.paddingLeft,
    gap: getComputedStyle(items[0].parentElement).rowGap,
    bg: m.backgroundColor,
    line: m.borderTopColor,
    shadow: m.boxShadow,
    focus: focused
      ? {
          visible: active.matches(':focus-visible'),
          bg: focused.backgroundColor,
          ring: focused.outlineStyle !== 'none' && Number.parseFloat(focused.outlineWidth) > 0,
          ringWidth: focused.outlineWidth,
          ringColor: focused.outlineColor,
          ringOffset: focused.outlineOffset,
          shadow: focused.boxShadow,
        }
      : null,
  }
}
export const luminance = (rgb) => {
  const [r, g, b] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => {
    const c = Number(v) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100
}

export const measureTopBar = (page) =>
  page.evaluate(() => {
    const header = document.querySelector('.header')
    const logo = document.querySelector('.header .logo-mark')
    const brand = document.querySelector('.header .brand')
    const pills = document.querySelector('.header .status-pills')
    if (!header || !logo || !brand || !pills) return null
    const hr = header.getBoundingClientRect()
    const lr = logo.getBoundingClientRect()
    const br = brand.getBoundingClientRect()
    const pr = pills.getBoundingClientRect()
    const vw = document.body.clientWidth
    return {
      headerTop: hr.top,
      headerBottom: hr.bottom,
      headerLeft: hr.left,
      headerRightGap: vw - hr.right,
      logoLeft: lr.left,
      logoTop: lr.top,
      brandLeft: br.left,
      pillsRightGap: vw - pr.right,
    }
  })

export function createLayoutHelpers({ root, shotDir, saveShots, check, consoleErrors, pageErrors }) {
  async function auditPage(page, label, { phone = false } = {}) {
    await settleAnimations(page)
    const res = await page.evaluate(({ phone }) => {
      const seen = (el) => {
        const rects = el.getClientRects()
        if (rects.length === 0) return false
        const cs = getComputedStyle(el)
        if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
        if (el.closest('.sr-only')) return false
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.height > 0
      }
      const rgba = (c) => {
        const m = /rgba?\(([^)]+)\)/.exec(c)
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
      const behind = (el) => {
        const layers = []
        for (let e = el; e; e = e.parentElement) {
          const c = rgba(getComputedStyle(e).backgroundColor)
          if (c && c.a > 0) layers.push(c)
          if (c && c.a >= 1) break
        }
        return layers.reverse().reduce((under, top) => over(top, under), { r: 255, g: 255, b: 255, a: 1 })
      }
      const faded = (el) => {
        for (let e = el; e; e = e.parentElement) {
          if (Number(getComputedStyle(e).opacity) < 1 || e.disabled || e.getAttribute('aria-disabled') === 'true') return true
        }
        return false
      }

      const contrast = []
      const smallTargets = []
      for (const el of document.querySelectorAll('body *')) {
        if (el.closest('svg, iframe, .assist-panel, .preview-body, .md-page') || !seen(el)) continue
        const cs = getComputedStyle(el)
        const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
        if (hasText && !faded(el) && cs.backgroundImage === 'none') {
          const bg = behind(el)
          const fgRaw = rgba(cs.color)
          if (fgRaw) {
            const fg = over(fgRaw, bg)
            const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a)
            const ratio = (hi + 0.05) / (lo + 0.05)
            const fs = Number.parseFloat(cs.fontSize)
            const large = fs >= 24 || (fs >= 18.66 && Number(cs.fontWeight) >= 600)
            if (ratio < (large ? 3 : 4.5) && contrast.length < 6) {
              contrast.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${el.textContent.trim().slice(0, 24)}" ${ratio.toFixed(2)}`)
            }
          }
        }
        if (phone && el.matches('button, a[href], input:not([type="checkbox"]), [role="radio"], [role="option"], [role="menuitem"]')) {
          if (!el.matches('.link.in-text') && !el.closest('.sidebar:not(.open)')) {
            const r = el.getBoundingClientRect()
            const visuallyHidden = cs.clipPath === 'inset(50%)' && r.width <= 1.5 && r.height <= 1.5
            if (!visuallyHidden && (r.width < 43.5 || r.height < 43.5) && smallTargets.length < 6) {
              smallTargets.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} ${Math.round(r.width)}x${Math.round(r.height)} "${el.textContent.trim().slice(0, 20)}"`)
            }
          }
        }
      }

      const floatRects = ['.selection-bar', '.upload-drawer', '.toast-stack', '.drive-actions']
        .map((sel) => {
          const el = document.querySelector(sel)
          if (!el || !seen(el)) return null
          return { sel, r: el.getBoundingClientRect() }
        })
        .filter(Boolean)
      const overlaps = []
      for (let i = 0; i < floatRects.length; i++) {
        for (let j = i + 1; j < floatRects.length; j++) {
          const a = floatRects[i].r
          const b = floatRects[j].r
          const hit = !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)
          if (hit) overlaps.push(`${floatRects[i].sel} overlaps ${floatRects[j].sel}`)
        }
      }
      const toastWrap = document.querySelector('.toast-stack')
      if (toastWrap && seen(toastWrap)) {
        const tr = toastWrap.getBoundingClientRect()
        if (tr.top < 0 || tr.left < 0 || tr.bottom > window.innerHeight || tr.right > window.innerWidth) {
          overlaps.push(`.toast-stack out of viewport (${Math.round(tr.top)},${Math.round(tr.bottom)})`)
        }
        for (const toastEl of toastWrap.querySelectorAll('.toast')) {
          if (!seen(toastEl)) {
            overlaps.push('.toast hidden')
            continue
          }
          const itemR = toastEl.getBoundingClientRect()
          if (
            itemR.top < 0 ||
            itemR.left < 0 ||
            itemR.bottom > window.innerHeight ||
            itemR.right > window.innerWidth ||
            toastEl.scrollWidth > toastEl.clientWidth + 1 ||
            toastEl.scrollHeight > toastEl.clientHeight + 1
          ) {
            overlaps.push('.toast clipped or out of viewport')
          }
        }
        for (const barSel of ['.header', '.action-bar']) {
          const barEl = document.querySelector(barSel)
          if (!barEl || !seen(barEl)) continue
          const br = barEl.getBoundingClientRect()
          const hit = !(tr.right <= br.left || br.right <= tr.left || tr.bottom <= br.top || br.bottom <= tr.top)
          if (hit) overlaps.push(`.toast-stack overlaps ${barSel}`)
        }
      }

      const brokenBorders = []
      for (const tr of document.querySelectorAll('table tbody tr')) {
        const fname = tr.querySelector('td.fname')
        const sibling = tr.querySelector('td.td-check')
        if (!fname || !sibling || !seen(fname)) continue
        const cs = getComputedStyle(fname)
        const fb = fname.getBoundingClientRect().bottom
        const sb = sibling.getBoundingClientRect().bottom
        if (cs.display !== 'table-cell' || Math.abs(fb - sb) > 1.5) {
          brokenBorders.push(`display=${cs.display} diff=${(fb - sb).toFixed(1)}`)
        }
      }

      const sharpFocus = []
      for (const el of document.querySelectorAll(
        'a, button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role="button"], [role="option"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="switch"]'
      )) {
        if (el.closest('[inert], .assist-panel, .preview-body, .md-page') || !seen(el)) continue
        if (el.matches('.searchbox input, .funds-amount .key-input, .tag-fieldbox input, .tag-field input, .as-field textarea')) continue
        const cs = getComputedStyle(el)
        const radii = [
          cs.borderTopLeftRadius,
          cs.borderTopRightRadius,
          cs.borderBottomRightRadius,
          cs.borderBottomLeftRadius,
        ]
        if (radii.some((r) => Number.parseFloat(r) <= 0) && sharpFocus.length < 8) {
          sharpFocus.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} [${radii.join(' ')}]`)
        }
      }

      return {
        scroll: document.documentElement.scrollWidth - window.innerWidth,
        contrast,
        smallTargets,
        overlaps,
        brokenBorders,
        sharpFocus,
      }
    }, { phone })

    const ok =
      res.scroll <= 0 &&
      res.contrast.length === 0 &&
      res.smallTargets.length === 0 &&
      res.overlaps.length === 0 &&
      res.brokenBorders.length === 0 &&
      res.sharpFocus.length === 0
    check(label, ok, ok ? '' : JSON.stringify(res))
  }

  async function checkFundsAmountPill(page, label, { expectAlignedButton = false } = {}) {
    const input = page.locator('.funds-amount input')
    await input.focus()
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations({ subtree: true })
          .filter((a) => a.timeline instanceof DocumentTimeline && a.effect?.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => undefined))
      )
    )
    const geom = await page.evaluate((checkAligned) => {
      const pill = document.querySelector('.funds-amount')
      const prefix = pill?.querySelector('span')
      const field = pill?.querySelector('input')
      const form = pill?.closest('form')
      const btn = form?.querySelector('button[type="submit"]')
      if (!pill || !prefix || !field) return { ok: false, missing: true }
      const pillR = pill.getBoundingClientRect()
      const prefixR = prefix.getBoundingClientRect()
      const fieldR = field.getBoundingClientRect()
      const pillCs = getComputedStyle(pill)
      const fieldCs = getComputedStyle(field)
      const pillBorder = Number.parseFloat(pillCs.borderTopWidth)
      const pillRadius = Number.parseFloat(pillCs.borderTopLeftRadius)
      const fieldBorder = Number.parseFloat(fieldCs.borderTopWidth)
      const accentProbe = document.createElement('span')
      accentProbe.style.color = 'var(--accent)'
      document.body.append(accentProbe)
      const accentColor = getComputedStyle(accentProbe).color
      accentProbe.remove()
      const singleBorderFocus =
        pillCs.outlineStyle === 'none' &&
        pillCs.borderTopColor === accentColor &&
        pillCs.boxShadow !== 'none' &&
        fieldCs.outlineStyle === 'none' &&
        fieldCs.boxShadow === 'none'
      const insidePill =
        prefix.textContent?.trim() === '$' &&
        prefixR.left >= pillR.left + 1 &&
        prefixR.right <= fieldR.left + 1 &&
        fieldR.right <= pillR.right - 1 &&
        prefixR.top >= pillR.top &&
        prefixR.bottom <= pillR.bottom
      const btnR = btn?.getBoundingClientRect() ?? null
      const aligned =
        !checkAligned ||
        Boolean(btnR && Math.abs(pillR.left - btnR.left) <= 2 && Math.abs(pillR.right - btnR.right) <= 2)
      const ok = insidePill && pillBorder > 0 && pillRadius > 0 && fieldBorder === 0 && singleBorderFocus && aligned
      return {
        ok,
        insidePill,
        pillBorder,
        pillRadius,
        fieldBorder,
        singleBorderFocus,
        outlineStyle: pillCs.outlineStyle,
        borderTopColor: pillCs.borderTopColor,
        accentColor,
        boxShadow: pillCs.boxShadow,
        aligned,
        pillLeft: Math.round(pillR.left),
        prefixLeft: Math.round(prefixR.left),
        prefixRight: Math.round(prefixR.right),
        fieldLeft: Math.round(fieldR.left),
        fieldRight: Math.round(fieldR.right),
        pillRight: Math.round(pillR.right),
      }
    }, expectAlignedButton)
    check(`${label}: $ currency prefix inside pill with single-border focus`, Boolean(geom.ok), JSON.stringify(geom))
  }

  async function attachAssistantRoutes(context, driveOrigin = '') {
    const distDir = resolve(root, 'assistant/dist')
    const mimeOf = (file) => {
      const ext = extname(file).toLowerCase()
      if (ext === '.html') return 'text/html; charset=utf-8'
      if (ext === '.js') return 'application/javascript; charset=utf-8'
      if (ext === '.css') return 'text/css; charset=utf-8'
      if (ext === '.woff2') return 'font/woff2'
      if (ext === '.json') return 'application/json; charset=utf-8'
      if (ext === '.svg') return 'image/svg+xml'
      return 'application/octet-stream'
    }
    await context.route('http://localhost:3000/**', async (route) => {
      const url = new URL(route.request().url())
      const rel = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '')
      const full = resolve(distDir, rel)
      if (full.startsWith(distDir) && existsSync(full)) {
        const contentType = mimeOf(full)
        let body = readFileSync(full)
        if (driveOrigin && extname(full).toLowerCase() === '.js') {
          body = Buffer.from(body.toString('utf8').replaceAll('http://localhost:5173', driveOrigin), 'utf8')
        }
        return route.fulfill({ status: 200, contentType, body })
      }
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })
    })
    await context.route('https://router-api.0g.ai/v1/models', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: [
            {
              id: 'glm-5.3',
              pricing: { prompt: '10000000000000', completion: '20000000000000' },
              pricing_usd: { prompt: '0.000001', completion: '0.000002' },
            },
          ],
        }),
      })
    )
    let holdToolReply = null
    const pauseNextToolReply = () => {
      let release
      holdToolReply = new Promise((r) => {
        release = r
      })
      return () => {
        holdToolReply = null
        release()
      }
    }
    await context.route('https://router-api.0g.ai/v1/chat/completions', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}')
      const msgs = body.messages || []
      const lastMsg = msgs[msgs.length - 1]
      const sse = (chunks) =>
        route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n',
        })
      if (lastMsg?.role === 'user' && lastMsg.content === 'Reply with OK.') {
        return sse([
          { choices: [{ delta: { content: 'OK' }, finish_reason: 'stop' }] },
          { usage: { prompt_tokens: 12, completion_tokens: 2 } },
        ])
      }
      if (lastMsg?.role === 'user' && lastMsg.content.includes('scroll-test')) {
        const longBody = Array.from(
          { length: 14 },
          (_, i) => `Paragraph ${i + 1}: Files are encrypted in your browser with AES-256 before upload to 0G Storage.`
        ).join('\n\n')
        return sse([
          { choices: [{ delta: { content: longBody }, finish_reason: 'stop' }] },
          { usage: { prompt_tokens: 80, completion_tokens: 140 } },
        ])
      }
      if (lastMsg?.role === 'user') {
        return sse([
          {
            choices: [
              {
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      id: 'call_show_1',
                      type: 'function',
                      function: { name: 'show_in_drive', arguments: JSON.stringify({ target: 'upload' }) },
                    },
                  ],
                },
                finish_reason: 'tool_calls',
              },
            ],
          },
          { usage: { prompt_tokens: 120, completion_tokens: 24 } },
        ])
      }
      if (holdToolReply) await holdToolReply
      return sse([
        {
          choices: [
            {
              delta: {
                content:
                  'Choose **Upload** to encrypt and store files on 0G Storage. [User guide, lines 1 to 10](0gdrive:docs/user-guide.md#L1-L10)\n\n- Files are encrypted in your browser before upload.\n- Only you hold the drive key.',
              },
              finish_reason: 'stop',
            },
          ],
        },
        { usage: { prompt_tokens: 240, completion_tokens: 48 } },
      ])
    })
    return { pauseNextToolReply }
  }

  async function shot(page, name) {
    if (!saveShots) return
    await page.screenshot({ path: resolve(shotDir, `${name}.png`), fullPage: false })
  }

  // The keys of a menu, the same for every menu: Enter and Space on its button open it on the first item,
  // ArrowDown and ArrowUp move and wrap, Home and End go to the ends, a letter goes to the next item that
  // starts with it, Escape closes and puts the focus back on the button, and Tab closes and moves on.
  // An item that is off takes no focus. ctx is the page or the frame that holds the menu.
  async function checkMenuKeys(page, ctx, label, buttonSel, menuSel) {
    const btn = ctx.locator(buttonSel).first()
    const menu = ctx.locator(menuSel)
    const state = () =>
      ctx.evaluate(
        ({ buttonSel, menuSel }) => {
          const el = document.querySelector(menuSel)
          const open = !!el && el.getClientRects().length > 0
          const items = open ? [...el.querySelectorAll('[role="menuitem"]')].filter((i) => i.getClientRects().length > 0) : []
          const usable = items.filter((i) => !i.disabled && i.getAttribute('aria-disabled') !== 'true')
          const a = document.activeElement
          return {
            open,
            at: usable.indexOf(a),
            names: usable.map((i) => (i.textContent ?? '').trim()),
            onOff: items.includes(a) && !usable.includes(a),
            onButton: a === document.querySelector(buttonSel),
            inMenu: !!el && el.contains(a),
            expanded: document.querySelector(buttonSel)?.getAttribute('aria-expanded'),
          }
        },
        { buttonSel, menuSel }
      )
    const steps = {}
    await btn.focus()
    await page.keyboard.press('Enter')
    await menu.waitFor({ timeout: 5_000 })
    steps.enter = await state()
    const n = steps.enter.names.length
    for (const key of ['ArrowUp', 'ArrowDown', 'End', 'Home']) {
      await page.keyboard.press(key)
      steps[key] = await state()
    }
    const firstLetter = (name) => name.charAt(0).toLocaleLowerCase()
    const jump = steps.enter.names.findIndex((name, i) => i > 0 && !steps.enter.names.slice(0, i).some((m) => firstLetter(m) === firstLetter(name)))
    if (jump > 0) {
      await page.keyboard.press(firstLetter(steps.enter.names[jump]))
      steps.letter = await state()
    }
    await page.keyboard.press('Escape')
    await menu.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => undefined)
    steps.escape = await state()
    await page.keyboard.press(' ')
    await menu.waitFor({ timeout: 5_000 })
    steps.space = await state()
    await page.keyboard.press('Tab')
    await menu.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => undefined)
    steps.tab = await state()
    const all = Object.values(steps)
    check(
      `${label} menu keys: Enter and Space open on the first item, the arrows wrap, Home and End, a letter jumps, Escape returns to the button, Tab closes and moves on, and items that are off take no focus`,
      n > 1 &&
        steps.enter.open &&
        steps.enter.at === 0 &&
        steps.enter.expanded === 'true' &&
        steps.ArrowUp.at === n - 1 &&
        steps.ArrowDown.at === 0 &&
        steps.End.at === n - 1 &&
        steps.Home.at === 0 &&
        (jump < 0 || steps.letter.at === jump) &&
        !steps.escape.open &&
        steps.escape.onButton &&
        steps.escape.expanded === 'false' &&
        steps.space.open &&
        steps.space.at === 0 &&
        !steps.tab.open &&
        !steps.tab.onButton &&
        !steps.tab.inMenu &&
        all.every((st) => !st.onOff),
      JSON.stringify({ names: steps.enter.names, jump, steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, { open: v.open, at: v.at, onButton: v.onButton }])) })
    )
  }

  const watch = (page) => {
    page.on('console', (m) => m.type() === 'error' && consoleErrors.push(consoleEntry(m)))
    page.on('pageerror', (e) => pageErrors.push(e.message))
  }

  return {
    settleAnimations,
    auditPage,
    checkFundsAmountPill,
    attachAssistantRoutes,
    shot,
    dismissToasts,
    checkMenuKeys,
    consoleEntry,
    watch,
    readMenuShape,
    luminance,
    contrast,
    measureTopBar,
  }
}
