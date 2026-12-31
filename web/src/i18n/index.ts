// Localisation runtime and formatters.
// Every user-facing string comes from en.json (and future locale catalogs) with
// CLDR plural rules via Intl.PluralRules. Append ?lang=pseudo to verify that no
// visible string bypasses the catalog and layouts absorb ~35% text expansion.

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

const STORAGE_KEY = '0gdrive:lang'
const CATALOGS: Record<LocaleCode, Catalog> = { en }
const SUPPORTED_CODES = new Set<string>(SUPPORTED_LOCALES.map((l) => l.code))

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

function detectPseudoActive(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return new URLSearchParams(window.location.search).get('lang') === 'pseudo'
  } catch {
    return false
  }
}

// Read once at startup instead of re-parsing location.search on every string lookup.
const PSEUDO_ACTIVE = detectPseudoActive()

function resolveInitialLanguage(): LocaleCode {
  if (typeof window !== 'undefined') {
    try {
      const fromQuery = new URLSearchParams(window.location.search).get('lang')?.toLowerCase()
      if (isSupportedLocale(fromQuery)) return fromQuery
    } catch {
      // location.search unavailable in restricted contexts
    }
    try {
      const stored = localStorage.getItem(STORAGE_KEY)?.toLowerCase()
      if (isSupportedLocale(stored)) return stored
    } catch {
      // localStorage unavailable (private browsing / sandboxed context)
    }
  }
  if (typeof navigator !== 'undefined') {
    const candidates = navigator.languages?.length ? navigator.languages : [navigator.language]
    for (const raw of candidates) {
      if (!raw) continue
      const base = raw.toLowerCase().split('-')[0]
      if (isSupportedLocale(base)) return base
    }
  }
  return 'en'
}

let currentLanguage: LocaleCode = resolveInitialLanguage()
const listeners = new Set<() => void>()

const DEFAULT_TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }

interface LocaleFormatters {
  plural: Intl.PluralRules
  number: Intl.NumberFormat
  number1: Intl.NumberFormat
  number2: Intl.NumberFormat
  currencyUsd: Intl.NumberFormat
  date: Intl.DateTimeFormat
  time: Intl.DateTimeFormat
  customNumber: Map<string, Intl.NumberFormat>
  customDate: Map<string, Intl.DateTimeFormat>
}

function makeFormatters(lang: LocaleCode): LocaleFormatters {
  return {
    plural: new Intl.PluralRules(lang),
    number: new Intl.NumberFormat(lang),
    number1: new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    number2: new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    currencyUsd: new Intl.NumberFormat(lang, { style: 'currency', currency: 'USD' }),
    date: new Intl.DateTimeFormat(lang),
    time: new Intl.DateTimeFormat(lang, DEFAULT_TIME_OPTIONS),
    customNumber: new Map(),
    customDate: new Map(),
  }
}

let formatters = makeFormatters(currentLanguage)

function syncDocumentLang(code: LocaleCode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code
  }
}

syncDocumentLang(currentLanguage)

export function getLanguage(): LocaleCode {
  return currentLanguage
}

export function setLanguage(code: LocaleCode): void {
  if (!isSupportedLocale(code)) return
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, code)
    }
  } catch {
    // ignore storage write failures
  }
  if (currentLanguage === code) return
  currentLanguage = code
  formatters = makeFormatters(code)
  syncDocumentLang(code)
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
      result += PSEUDO_ACTIVE ? accentSegment(part) : part
    }
  }
  return PSEUDO_ACTIVE ? `⟦${result}${pseudoGrowthSuffix(literalChars)}⟧` : result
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

export function renderPluralWithSlots(
  key: PluralMessageKey,
  count: number,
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
  const rendered = tp(key, count, { ...sanitizeSlotParams(params), ...markers })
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

export function formatCurrency(amountUsd: number): string {
  return formatters.currencyUsd.format(amountUsd)
}

export function formatDate(ts: number | Date, options?: Intl.DateTimeFormatOptions): string {
  if (!options) return formatters.date.format(ts)
  const key = JSON.stringify(options)
  let fmt = formatters.customDate.get(key)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(currentLanguage, options)
    formatters.customDate.set(key, fmt)
  }
  return fmt.format(ts)
}

export function formatTime(
  ts: number | Date,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!options) return formatters.time.format(ts)
  return formatDate(ts, options)
}

export function formatDateTime(ts: number | Date, options?: Intl.DateTimeFormatOptions): string {
  if (options) return formatDate(ts, options)
  return t('format.dateTime', { date: formatDate(ts), time: formatTime(ts) })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return t('units.bytes', { value: formatters.number.format(bytes) })
  if (bytes < 1024 * 1024) {
    return t('units.kilobytes', {
      value: formatters.number1.format(bytes / 1024),
    })
  }
  if (bytes < 1024 * 1024 * 1024) {
    return t('units.megabytes', {
      value: formatters.number1.format(bytes / (1024 * 1024)),
    })
  }
  return t('units.gigabytes', {
    value: formatters.number2.format(bytes / (1024 * 1024 * 1024)),
  })
}

const CATEGORY_KEYS: Record<string, PlainMessageKey> = {
  'type:photos': 'category.type.photos',
  'type:videos': 'category.type.videos',
  'type:audio': 'category.type.audio',
  'type:pdfs': 'category.type.pdfs',
  'type:docs': 'category.type.docs',
  'type:sheets': 'category.type.sheets',
  'type:slides': 'category.type.slides',
  'type:code': 'category.type.code',
  'type:archives': 'category.type.archives',
  'topic:finance': 'category.topic.finance',
  'topic:work': 'category.topic.work',
  'topic:research': 'category.topic.research',
  'topic:legal': 'category.topic.legal',
  'topic:travel': 'category.topic.travel',
  'topic:health': 'category.topic.health',
  'topic:study': 'category.topic.study',
  'topic:recipes': 'category.topic.recipes',
  'topic:screenshots': 'category.topic.screenshots',
  'topic:people': 'category.topic.people',
  'topic:pets': 'category.topic.pets',
  'topic:food': 'category.topic.food',
  'topic:places': 'category.topic.places',
}

export function categoryLabel(id: string, fallback: string): string {
  const key = CATEGORY_KEYS[id]
  return key ? t(key) : fallback
}

const i18nCache = new Map<
  LocaleCode,
  {
    lang: LocaleCode
    setLanguage: typeof setLanguage
    locales: typeof SUPPORTED_LOCALES
    t: typeof t
    tp: typeof tp
    renderWithSlots: typeof renderWithSlots
    renderPluralWithSlots: typeof renderPluralWithSlots
    formatNumber: typeof formatNumber
    formatCurrency: typeof formatCurrency
    formatDate: typeof formatDate
    formatTime: typeof formatTime
    formatDateTime: typeof formatDateTime
    formatBytes: typeof formatBytes
  }
>()

export function useI18n() {
  const lang = useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage)
  let cached = i18nCache.get(lang)
  if (!cached) {
    cached = {
      lang,
      setLanguage,
      locales: SUPPORTED_LOCALES,
      t,
      tp,
      renderWithSlots,
      renderPluralWithSlots,
      formatNumber,
      formatCurrency,
      formatDate,
      formatTime,
      formatDateTime,
      formatBytes,
    }
    i18nCache.set(lang, cached)
  }
  return cached
}
