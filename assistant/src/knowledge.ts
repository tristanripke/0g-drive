// The assistant's knowledge: a bundle built by scripts/build-knowledge.mjs
// (0GDrive guide/docs/source, docs.0g.ai, the 0G TS SDK, file lists of the
// other 0G storage repos at pinned commits), searched with BM25 over chunks.
// The bundle ships a precomputed inverted posting index so the first query
// avoids synchronous full-corpus tokenization on the main thread.
import { t } from './i18n'

export type KnowledgeErrorCode = 'bundle_http' | 'unknown_path' | 'github_http'

/** Carries a model-facing message for tool results and a code for localised UI errors. */
export class KnowledgeError extends Error {
  constructor(
    readonly code: KnowledgeErrorCode,
    message: string,
    readonly status?: number
  ) {
    super(message)
  }
}

/** Localised error text for the user-facing source viewer. */
export function describeKnowledgeError(err: unknown): string {
  if (err instanceof KnowledgeError) {
    if (err.code === 'bundle_http') return t('error.loadDocs', { status: err.status ?? 0 })
    if (err.code === 'unknown_path') return t('error.sourceNotFound')
    if (err.code === 'github_http') return t('error.loadSourceGitHub', { status: err.status ?? 0 })
  }
  return (err as Error).message
}

export interface Doc {
  /** id: 0gdrive:<path> | docs:<path>.md | github:<owner>/<repo>/<path> */
  p: string
  t: string
  u: string | null
  x: string
}
export interface Repo {
  repo: string
  commit: string
  files: string[]
  indexed?: boolean
}
export interface PrebuiltIndex {
  v: 1
  /** [docIdx, startLine (1-based), endLine (inclusive), tokenLen] */
  chunks: [number, number, number, number][]
  avgLen: number
  /** term -> flat [chunkIdx, tf, chunkIdx, tf, ...] */
  postings: Record<string, number[]>
}
interface Bundle {
  builtAt: string
  /** this repo at the commit the bundle was built from */
  drive: { repo: string; commit: string | null }
  docs: Doc[]
  repos: Repo[]
  index?: PrebuiltIndex
}
interface SearchIndex {
  docs: Doc[]
  chunks: [number, number, number, number][]
  avgLen: number
  postings: Map<string, number[]>
}

export type Scope = 'all' | 'guide' | '0gdrive' | '0g-docs' | 'code'

let bundle: Promise<Bundle> | null = null
let docsByPath = new Map<string, Doc>()
let reposByName = new Map<string, Repo>()
let linesByPath = new Map<string, string[]>()
let index: SearchIndex | null = null

export function loadKnowledge(signal?: AbortSignal): Promise<Bundle> {
  if (signal?.aborted) return Promise.reject(new DOMException('Stopped', 'AbortError'))
  bundle ??= fetch('/knowledge.json', { credentials: 'omit', signal })
    .then((r) => {
      if (!r.ok) throw new KnowledgeError('bundle_http', `knowledge bundle: HTTP ${r.status}`, r.status)
      return r.json() as Promise<Bundle>
    })
    .then((b) => {
      docsByPath = new Map(b.docs.map((d) => [d.p, d]))
      reposByName = new Map(b.repos.map((r) => [r.repo, r]))
      linesByPath = new Map()
      index = null
      return b
    })
  bundle.catch(() => {
    bundle = null
  })
  return bundle
}

const STOP = new Set(
  'the a an and or of to in on for is are be it this that with as by at from how what why when do does can i my you your me we our not no use using into about which'.split(' ')
)

/** words, camelCase parts and whole identifiers; CJK as character bigrams */
export function tokenize(text: string): string[] {
  const out: string[] = []
  for (const raw of text.match(/[A-Za-z0-9_]+|[぀-ヿ㐀-鿿가-힯]+/g) ?? []) {
    if (/^[A-Za-z0-9_]+$/.test(raw)) {
      const whole = raw.toLowerCase()
      const parts = raw.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().split(' ')
      for (const w of parts) if (w.length > 1 && !STOP.has(w)) out.push(w)
      if (parts.length > 1 && whole.length > 2) out.push(whole)
    } else if (raw.length === 1) {
      out.push(raw)
    } else {
      for (let i = 0; i + 1 < raw.length; i++) out.push(raw.slice(i, i + 2))
    }
  }
  return out
}

const isMarkdown = (d: Doc) => d.p.endsWith('.md')

/** Runtime fallback when a bundle has no precomputed index (e.g. legacy fixtures). */
function buildRuntimeIndex(docs: Doc[]): SearchIndex {
  const chunks: [number, number, number, number][] = []
  const postings = new Map<string, number[]>()
  let totalLen = 0
  for (let docIdx = 0; docIdx < docs.length; docIdx++) {
    const doc = docs[docIdx]
    const lines = doc.x.split('\n')
    linesByPath.set(doc.p, lines)
    const spans: [number, number][] = []
    if (isMarkdown(doc)) {
      let s = 0
      for (let i = 1; i <= lines.length; i++) {
        const heading = i < lines.length && /^#{1,4} /.test(lines[i])
        if (i === lines.length || (heading && i - s >= 6) || i - s >= 60) {
          spans.push([s, i])
          s = i
        }
      }
    } else {
      for (let s = 0; s < lines.length; s += 40) spans.push([s, Math.min(lines.length, s + 50)])
    }
    const titleTerms = tokenize(`${doc.t} ${doc.p}`)
    for (const [s, e] of spans) {
      const tf = new Map<string, number>()
      const terms = tokenize(lines.slice(s, e).join('\n'))
      for (const term of terms) tf.set(term, (tf.get(term) ?? 0) + 1)
      for (const term of titleTerms) tf.set(term, (tf.get(term) ?? 0) + 2)
      const len = terms.length + titleTerms.length * 2
      const chunkIdx = chunks.length
      chunks.push([docIdx, s + 1, e, len])
      totalLen += len
      for (const [term, freq] of tf) {
        let list = postings.get(term)
        if (!list) {
          list = []
          postings.set(term, list)
        }
        list.push(chunkIdx, freq)
      }
    }
  }
  return {
    docs,
    chunks,
    avgLen: chunks.length > 0 ? totalLen / chunks.length : 1,
    postings,
  }
}

async function getIndex(signal?: AbortSignal): Promise<SearchIndex> {
  if (index) return index
  const b = await loadKnowledge(signal)
  if (
    b.index?.v === 1 &&
    Array.isArray(b.index.chunks) &&
    b.index.postings &&
    typeof b.index.postings === 'object' &&
    !Array.isArray(b.index.postings)
  ) {
    const postings = new Map<string, number[]>(Object.entries(b.index.postings))
    index = {
      docs: b.docs,
      chunks: b.index.chunks,
      avgLen: b.index.avgLen || 1,
      postings,
    }
    return index
  }
  index = buildRuntimeIndex(b.docs)
  return index
}

function inScope(doc: Doc, scope: Scope): boolean {
  switch (scope) {
    case 'guide':
      return doc.p === '0gdrive:docs/user-guide.md'
    case '0gdrive':
      return doc.p.startsWith('0gdrive:')
    case '0g-docs':
      return doc.p.startsWith('docs:')
    case 'code':
      return (doc.p.startsWith('0gdrive:') || doc.p.startsWith('github:')) && !isMarkdown(doc)
    default:
      return true
  }
}

/** user-facing explanations first: the guide outranks design notes, which outrank code */
function boost(doc: Doc): number {
  if (doc.p === '0gdrive:docs/user-guide.md') return 1.5
  if (isMarkdown(doc)) return 1.1
  return 1
}

export interface Hit {
  path: string
  title: string
  lines: string
  text: string
}

export async function search(query: string, scope: Scope = 'all', limit = 5, signal?: AbortSignal): Promise<Hit[]> {
  const { docs, chunks, postings, avgLen } = await getIndex(signal)
  const terms = [...new Set(tokenize(query))]
  if (!terms.length || chunks.length === 0) return []
  const N = chunks.length
  const k1 = 1.2
  const b = 0.75
  const scores = new Map<number, number>()
  for (const term of terms) {
    const list = postings.get(term)
    if (!list || list.length === 0) continue
    const df = list.length >>> 1
    const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5))
    for (let i = 0; i < list.length; i += 2) {
      const chunkIdx = list[i]
      const f = list[i + 1]
      const chunk = chunks[chunkIdx]
      const doc = chunk ? docs[chunk[0]] : undefined
      if (!doc || !inScope(doc, scope)) continue
      const len = chunk[3]
      const add = (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / avgLen))
      scores.set(chunkIdx, (scores.get(chunkIdx) ?? 0) + add)
    }
  }

  const scored: { chunkIdx: number; doc: Doc; start: number; end: number; score: number }[] = []
  for (const [chunkIdx, rawScore] of scores) {
    const chunk = chunks[chunkIdx]
    const doc = docs[chunk[0]]
    scored.push({
      chunkIdx,
      doc,
      start: chunk[1],
      end: chunk[2],
      score: rawScore * boost(doc),
    })
  }
  scored.sort((a, b) => b.score - a.score)

  const hits: Hit[] = []
  const perDoc = new Map<string, number>()
  for (const { doc, start, end } of scored) {
    const n = perDoc.get(doc.p) ?? 0
    if (n >= 2) continue
    perDoc.set(doc.p, n + 1)
    let lines = linesByPath.get(doc.p)
    if (!lines) {
      lines = doc.x.split('\n')
      linesByPath.set(doc.p, lines)
    }
    const text = lines.slice(start - 1, end).join('\n')
    hits.push({
      path: doc.p,
      title: doc.t,
      lines: `${start}-${end}`,
      text: text.length > 1000 ? `${text.slice(0, 1000)}\n…` : text,
    })
    if (hits.length >= limit) break
  }
  return hits
}

const fetched = new Map<string, Promise<string>>()

/** a document's full text: from the bundle, or fetched from GitHub at the pinned commit */
export async function readText(path: string, signal?: AbortSignal): Promise<{ text: string; url: string | null }> {
  await loadKnowledge(signal)
  const doc = docsByPath.get(path)
  if (doc) return { text: doc.x, url: doc.u }
  const m = /^github:([^/]+\/[^/]+)\/(.+)$/.exec(path)
  const repo = m ? reposByName.get(m[1]) : undefined
  if (!m || !repo?.files.includes(m[2])) {
    throw new KnowledgeError('unknown_path', `Unknown path: ${path}. Use find_files or search_knowledge to get exact paths.`)
  }
  const raw = `https://raw.githubusercontent.com/${repo.repo}/${repo.commit}/${m[2]}`
  let req = fetched.get(raw)
  if (!req) {
    req = fetch(raw, { credentials: 'omit', signal }).then((r) => {
      if (!r.ok) throw new KnowledgeError('github_http', `GitHub: HTTP ${r.status} for ${path}`, r.status)
      return r.text()
    })
    req.catch(() => fetched.delete(raw))
    fetched.set(raw, req)
  }
  return { text: await req, url: `https://github.com/${repo.repo}/blob/${repo.commit}/${m[2]}` }
}

/** paths (bundle documents and repo file lists) containing every word of the query */
export async function findFiles(query: string, limit = 40, signal?: AbortSignal): Promise<{ matches: string[]; total: number }> {
  const { docs, repos } = await loadKnowledge(signal)
  const words = query.toLowerCase().split(/[\s/]+/).filter(Boolean)
  const all = [
    ...docs.map((d) => d.p),
    ...repos.filter((r) => !r.indexed).flatMap((r) => r.files.map((f) => `github:${r.repo}/${f}`)),
  ]
  const matches = all.filter((p) => words.every((w) => p.toLowerCase().includes(w)))
  return { matches: matches.slice(0, limit), total: matches.length }
}

/** Allow only https: links on 0g.ai (or subdomains) and github.com/0gfoundation/. */
export function isAllowedExternalUrl(href: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(href)
  } catch {
    return false
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return false
  const host = parsed.hostname.toLowerCase()
  if (host === '0g.ai' || host.endsWith('.0g.ai')) return true
  if (host === 'github.com') {
    const p = parsed.pathname
    if (p.includes('..') || /%(?:2e|2f|5c)/i.test(p)) return false
    return /^\/0gfoundation(?:\/|$)/i.test(p)
  }
  return false
}

export function resolvePublicUrl(
  path: string,
  docsMap: ReadonlyMap<string, Pick<Doc, 'u'>>,
  reposMap: ReadonlyMap<string, Pick<Repo, 'repo' | 'commit' | 'files'>>
): string | null {
  if (path.startsWith('docs:')) {
    const slug = path.slice(5)
    if (!slug || slug.startsWith('/') || slug.includes('..') || /[\\?#]/.test(slug) || /%(?:2e|2f|5c)/i.test(slug)) {
      return null
    }
    return `https://docs.0g.ai/${slug.replace(/\.md$/, '')}`
  }
  const doc = docsMap.get(path)
  if (doc) return doc.u
  const m = /^github:([^/]+\/[^/]+)\/(.+)$/.exec(path)
  const repo = m ? reposMap.get(m[1]) : undefined
  return m && repo?.files.includes(m[2])
    ? `https://github.com/${repo.repo}/blob/${repo.commit}/${m[2]}`
    : null
}

/** a link a person can open for a cited path */
export function publicUrl(path: string): string | null {
  return resolvePublicUrl(path, docsByPath, reposByName)
}
