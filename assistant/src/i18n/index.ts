// Isolated localisation module for the assistant iframe (separate origin from web/).
// Supports full CLDR plural categories, named placeholders, slot rendering for
// link-embedded sentences, and locale-aware number/USD formatting.
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from 'react'
import en from './en.json'

export const SUPPORTED_LOCALES = [{ code: 'en', label: 'English' }] as const

export type LocaleCode = (typeof SUPPORTED_LOCALES)[number]['code']

type Catalog = typeof en
export type MessageKey = keyof Catalog
export type PluralEntry = Partial<Record<Intl.LDMLPluralRule, string>> & { readonly other: string }
export type PlainMessageKey = { [K in MessageKey]: Catalog[K] extends string ? K : never }[MessageKey]
export type PluralMessageKey = { [K in MessageKey]: Catalog[K] extends PluralEntry ? K : never }[MessageKey]
export type MessageParams = Record<string, string | number>

const CATALOGS: Record<LocaleCode, Catalog> = { en }
const SUPPORTED_CODES = new Set<string>(SUPPORTED_LOCALES.map((l) => l.code))
const RTL_LOCALES = new Set(['ar', 'he', 'fa', 'ur'])

const PSEUDO_MAP: Record<string, string> = {
  a: 'á',
  e: 'é',
  i: 'í',
  o: 'ó',
  u: 'ú',
  A: 'Á',
  E: 'É',
  I: 'Í',
  O: 'Ó',
  U: 'Ú',
}

const PSEUDO_PAD = 'áéíóúñçü'

function isSupportedLocale(code: string | null | undefined): code is LocaleCode {
  return Boolean(code && SUPPORTED_CODES.has(code))
}

function resolveLocaleFromTag(raw: string | null | undefined): LocaleCode | null {
  if (!raw) return null
  const lower = raw.toLowerCase()
  if (isSupportedLocale(lower)) return lower
  const base = lower.split('-')[0]
  return isSupportedLocale(base) ? base : null
}

function resolveInitialState(): { lang: LocaleCode; pseudo: boolean } {
  if (typeof window !== 'undefined') {
    try {
      const fromQuery = new URLSearchParams(window.location.search).get('lang')?.toLowerCase()
      if (fromQuery === 'pseudo') return { lang: 'en', pseudo: true }
      const matched = resolveLocaleFromTag(fromQuery)
      if (matched) return { lang: matched, pseudo: false }
    } catch {
      // malformed query string: fall through to browser languages
    }
  }
  if (typeof navigator !== 'undefined') {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language]
    for (const raw of candidates) {
      const matched = resolveLocaleFromTag(raw)
      if (matched) return { lang: matched, pseudo: false }
    }
  }
  return { lang: 'en', pseudo: false }
}

const initial = resolveInitialState()
let currentLanguage: LocaleCode = initial.lang
let pseudoActive: boolean = initial.pseudo
let snapshotKey = `${currentLanguage}:${pseudoActive ? '1' : '0'}`
const listeners = new Set<() => void>()

interface LocaleFormatters {
  plural: Intl.PluralRules
  number: Intl.NumberFormat
  customNumber: Map<string, Intl.NumberFormat>
  usd: Map<number, Intl.NumberFormat>
}

function makeFormatters(lang: LocaleCode): LocaleFormatters {
  return {
    plural: new Intl.PluralRules(lang),
    number: new Intl.NumberFormat(lang),
    customNumber: new Map(),
    usd: new Map(),
  }
}

let formatters = makeFormatters(currentLanguage)

function syncDocumentLang(code: LocaleCode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code
    document.documentElement.dir = RTL_LOCALES.has(code) ? 'rtl' : 'ltr'
    document.title = t('app.title')
  }
}

export function getLanguage(): LocaleCode {
  return currentLanguage
}

/** Update active locale from the parent drive bridge (or fall back to supported base tag). */
export function setLanguage(raw: string): void {
  const lower = raw.toLowerCase()
  const nextPseudo = lower === 'pseudo'
  const nextLang = nextPseudo ? 'en' : (resolveLocaleFromTag(lower) ?? currentLanguage)
  if (nextLang === currentLanguage && nextPseudo === pseudoActive) return
  if (nextLang !== currentLanguage) formatters = makeFormatters(nextLang)
  currentLanguage = nextLang
  pseudoActive = nextPseudo
  snapshotKey = `${currentLanguage}:${pseudoActive ? '1' : '0'}`
  syncDocumentLang(currentLanguage)
  listeners.forEach((fn) => {
    fn()
  })
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function accentSegment(segment: string): string {
  let out = ''
  for (const ch of segment) {
    out += PSEUDO_MAP[ch] ?? ch
  }
  return out
}

function pseudoGrowthSuffix(literalChars: number): string {
  if (literalChars <= 0) return ''
  const extra = Math.max(1, Math.round(literalChars * 0.35))
  let pad = ' '
  for (let i = 0; i < extra; i++) {
    pad += PSEUDO_PAD[i % PSEUDO_PAD.length]
  }
  return pad
}

function formatTemplate(template: string, params?: MessageParams): string {
  const parts = template.split(/(\{[a-zA-Z0-9_]+\})/g)
  let result = ''
  let literalChars = 0
  for (const part of parts) {
    const match = /^\{([a-zA-Z0-9_]+)\}$/.exec(part)
    if (match) {
      const key = match[1]
      result += params && Object.hasOwn(params, key) ? String(params[key]) : part
    } else {
      literalChars += part.length
      result += pseudoActive ? accentSegment(part) : part
    }
  }
  return pseudoActive ? `⟦${result}${pseudoGrowthSuffix(literalChars)}⟧` : result
}

export function t(key: PlainMessageKey, params?: MessageParams): string {
  const catalog = CATALOGS[currentLanguage] ?? en
  const template = catalog[key] as string
  return formatTemplate(template, params)
}

export function tp(key: PluralMessageKey, count: number, params?: MessageParams): string {
  const catalog = CATALOGS[currentLanguage] ?? en
  const entry = catalog[key] as PluralEntry
  const category = formatters.plural.select(count)
  const template = entry[category] ?? entry.other
  return formatTemplate(template, { count: formatNumber(count), ...params })
}

function sanitizeSlotParams(params?: MessageParams): MessageParams | undefined {
  if (!params) return undefined
  const clean: MessageParams = {}
  for (const [key, value] of Object.entries(params)) {
    clean[key] = typeof value === 'string' ? value.replace(/[\uE000\uE001]/g, '') : value
  }
  return clean
}

function buildSlotNodes(rendered: string, markerToNode: Map<string, ReactNode>): ReactNode {
  const chunks = rendered.split(/(\uE000\d+\uE001)/g)
  return chunks.map((chunk, i) => {
    const node = markerToNode.get(chunk)
    return node !== undefined ? createElement(Fragment, { key: i }, node) : chunk
  })
}

/** Interpolate React elements into named placeholders of a full translated sentence. */
export function renderWithSlots(
  key: PlainMessageKey,
  slots: Record<string, ReactNode>,
  params?: MessageParams
): ReactNode {
  const markers: Record<string, string> = {}
  const markerToNode = new Map<string, ReactNode>()
  let idx = 0
  for (const [name, node] of Object.entries(slots)) {
    const token = `\uE000${idx++}\uE001`
    markers[name] = token
    markerToNode.set(token, node)
  }
  const rendered = t(key, { ...sanitizeSlotParams(params), ...markers })
  return buildSlotNodes(rendered, markerToNode)
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  if (!options) return formatters.number.format(value)
  const key = JSON.stringify(options)
  let fmt = formatters.customNumber.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(currentLanguage, options)
    formatters.customNumber.set(key, fmt)
  }
  return fmt.format(value)
}

export function formatUsd(amountUsd: number, fractionDigits = 4): string {
  let fmt = formatters.usd.get(fractionDigits)
  if (!fmt) {
    fmt = new Intl.NumberFormat(currentLanguage, {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    })
    formatters.usd.set(fractionDigits, fmt)
  }
  return fmt.format(amountUsd)
}

syncDocumentLang(currentLanguage)

const i18nCache = new Map<
  string,
  {
    lang: LocaleCode
    t: typeof t
    tp: typeof tp
    renderWithSlots: typeof renderWithSlots
    formatNumber: typeof formatNumber
    formatUsd: typeof formatUsd
  }
>()

export function useI18n() {
  const snap = useSyncExternalStore(subscribeLanguage, () => snapshotKey, () => snapshotKey)
  let cached = i18nCache.get(snap)
  if (!cached) {
    cached = {
      lang: currentLanguage,
      t,
      tp,
      renderWithSlots,
      formatNumber,
      formatUsd,
    }
    i18nCache.set(snap, cached)
  }
  return cached
}
