// Pure helpers for the AI Suggestions panel (Option C):
// destination folder grouping, path formatting, and tag-review progression.

export const SUGGEST_FILES_SHOWN = 3
export const SUGGEST_NAME_MAX = 40
export const SUGGEST_COUNT_FROM = 30

export interface MoveGroup<T> {
  to: string
  items: T[]
}

/** Group move suggestions by destination folder path while preserving encounter order. */
export function groupMoveSuggestions<T extends { to: string }>(moves: readonly T[]): MoveGroup<T>[] {
  const byDest = new Map<string, T[]>()
  for (const move of moves) {
    const list = byDest.get(move.to)
    if (list) list.push(move)
    else byDest.set(move.to, [move])
  }
  return [...byDest.entries()].map(([to, items]) => ({ to, items }))
}

/** Format a folder path with spaces around slashes ("Photos/2026" -> "Photos / 2026"). */
export function formatDestPath(path: string, rootLabel: string): string {
  if (!path) return rootLabel
  return path.split('/').join(' / ')
}

/** Return the next active tag key after keeping or dismissing the tag at `removedKey`, or null if none remain. */
export function nextTagAfterDecision<T extends { key: string }>(
  groups: readonly T[],
  removedKey: string
): string | null {
  const index = groups.findIndex((g) => g.key === removedKey)
  if (index < 0) return groups[0]?.key ?? null
  const remaining = groups.filter((_, i) => i !== index)
  return remaining[index]?.key ?? remaining[index - 1]?.key ?? null
}
