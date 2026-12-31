// The scale of the visual system (sizes, weights, corners and the 4 px grid), checked in two
// places: in the stylesheets, on every value that a rule sets, and on a page, on every corner that
// the browser draws. The offline suite and the live visual-system test both call this module, so
// the two checks cannot drift apart.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// the corners that a page may draw, in px; a pill (999 px and up) and a share (50%) are free
export const CORNER_RADII = [0, 8, 16, 24]

const SPACING_PROPS = [
  'padding',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'padding-inline',
  'padding-block',
  'margin',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'margin-inline',
  'margin-block',
  'gap',
  'row-gap',
  'column-gap',
]

const read = (root, file) => readFileSync(resolve(root, file), 'utf8').replace(/\r\n/g, '\n')

// the first :root block (the dark theme), after any @property block
function rootBlock(css) {
  const start = css.search(/(^|\n):root \{/)
  const close = css.indexOf('\n}\n', start)
  const end = close >= 0 ? close + 3 : css.length
  const named = Object.fromEntries(
    [...css.slice(start, end).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()])
  )
  return { start, end, named }
}

// a corner that is a named value of the system, or one built from it by a rule of the system
function cornerOnScale(value, follow) {
  // a menu item's corner is nested inside its menu: the menu radius minus the menu padding
  if (value === 'calc(var(--menu-radius) - var(--menu-pad))') return true
  // a scrollbar thumb is round at its tips, whatever its length and its gaps
  if (value.replace(/var\(--scroll-[\w-]+\)|calc\(|[()+/\s]/g, '') === '') return true
  return value
    .split(/\s+/)
    .map(follow)
    .every(
      (x) =>
        /^var\(--r-(sm|md|lg|pill)\)$/.test(x) ||
        /^var\(--scroll-thumb-radius\)$/.test(x) ||
        x === 'var(--check-radius)' ||
        ['0', '50%', 'inherit', '/'].includes(x)
    )
}

function auditStyles({ tokens, style, sizeOk, gridExtra }) {
  const block = rootBlock(tokens)
  const rules = tokens === style ? style.slice(0, block.start) + style.slice(block.end) : style
  const body = rules.replace(/\/\*[\s\S]*?\*\//g, '')
  const follow = (v) => {
    for (let m; (m = /^var\((--[\w-]+)\)$/.exec(v)) && !/^--(fs|r)-/.test(m[1]) && m[1] !== '--check-radius' && block.named[m[1]]; ) {
      v = block.named[m[1]]
    }
    return v
  }
  const values = (prop) =>
    [...body.matchAll(new RegExp(`(?:^|[\\s;{])${prop}:\\s*([^;]+);`, 'g'))].map((m) => follow(m[1].trim()))
  const spacing = SPACING_PROPS.flatMap(values).flatMap((v) => [...v.matchAll(/(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1])))
  return {
    body,
    badSize: values('font-size').filter((v) => !sizeOk(v)),
    badWeight: values('font-weight').filter((v) => !['400', '500', '600', 'inherit', 'normal'].includes(v)),
    badRadius: values('border-radius').filter((v) => !cornerOnScale(v, follow)),
    offGrid: [...new Set(spacing.filter((n) => n > 2 && n % 4 !== 0 && n !== 10 && !gridExtra.includes(n)))],
  }
}

// the drive: tokens.css holds the named values, styles/*.css the rules (in cascade order)
const WEB_STYLESHEETS = [
  'web/src/styles/base.css',
  'web/src/styles/layout.css',
  'web/src/styles/controls.css',
  'web/src/styles/views.css',
  'web/src/styles/overlays.css',
]

export function auditWebStyles(root) {
  return auditStyles({
    tokens: read(root, 'web/src/tokens.css'),
    style: WEB_STYLESHEETS.map((file) => read(root, file)).join('\n'),
    sizeOk: (v) =>
      /^var\(--fs-(xs|sm|md|lg|xl|2xl)\)$/.test(v) ||
      /^clamp\(var\(--fs-\w+\), [\d.]+vw, var\(--fs-\w+\)\)$/.test(v) ||
      v === 'inherit' ||
      /^\d+(\.\d+)?em$/.test(v),
    gridExtra: [],
  })
}

// the assistant: one stylesheet, its named values in its first :root block
export function auditAssistantStyles(root) {
  const css = read(root, 'assistant/src/style.css')
  return auditStyles({
    tokens: css,
    style: css,
    sizeOk: (v) => /^var\(--fs-(xs|sm|md|lg|xl)\)$/.test(v) || v === 'inherit',
    gridExtra: [14],
  })
}

// Runs in the page (page.evaluate(badCorners, CORNER_RADII)), so it uses nothing from outside.
// Each corner that is off the scale, with up to 3 elements that draw it. A corner inside a
// rounded box may follow the curve of that box: the corner of its nearest rounded ancestor minus
// the distance between the two, on one of the two sides of the corner. A checkbox has
// the corner of its own named value, --check-radius, which the stylesheet check accepts too.
export function badCorners(radii) {
  const seen = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const name = (el) =>
    `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`
  const corners = [
    ['TopLeft', 'Top', 'Left'],
    ['TopRight', 'Top', 'Right'],
    ['BottomRight', 'Bottom', 'Right'],
    ['BottomLeft', 'Bottom', 'Left'],
  ]
  // the distance from the edge of the box to the edge of the element, on one side
  const gap = (side, own, box) =>
    side === 'Top' || side === 'Left' ? own[side.toLowerCase()] - box[side.toLowerCase()] : box[side.toLowerCase()] - own[side.toLowerCase()]
  const nested = (el, [corner, side1, side2], r) => {
    const own = el.getBoundingClientRect()
    for (let box = el.parentElement; box; box = box.parentElement) {
      const cs = getComputedStyle(box)
      const outer = Number.parseFloat(cs[`border${corner}Radius`])
      if (!outer) continue
      const rect = box.getBoundingClientRect()
      // the curve of the box at the element's edge, measured from the outer or the inner edge
      // of the box's border
      return [side1, side2].some((side) => {
        const inner = outer - gap(side, own, rect)
        return [inner, inner + Number.parseFloat(cs[`border${side}Width`])].some((fit) => Math.abs(fit - r) < 0.5)
      })
    }
    return false
  }
  const checkbox = (el, cs, r) =>
    el.matches('input[type="checkbox"]') && Math.abs(Number.parseFloat(cs.getPropertyValue('--check-radius')) - r) < 0.5
  const out = {}
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg, iframe, .assist-panel, .preview-body, .md-page') || !seen(el)) continue
    const cs = getComputedStyle(el)
    for (const corner of corners) {
      const value = cs[`border${corner[0]}Radius`]
      if (value.endsWith('%')) continue
      const r = Number.parseFloat(value)
      if (radii.includes(r) || r >= 999 || checkbox(el, cs, r) || nested(el, corner, r)) continue
      const names = (out[value] ??= [])
      if (names.length < 3 && !names.includes(name(el))) names.push(name(el))
    }
  }
  return out
}
