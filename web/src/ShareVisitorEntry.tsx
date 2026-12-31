import { useEffect, useMemo } from 'react'
import { parseShareLink } from '@0gdrive/core'
import { ensureNodeRelay } from './nodeRelay'
import { ShareVisitorView } from './ShareVisitorView'
import type { Theme } from './theme'
import { WalletPicker } from './WalletPicker'

ensureNodeRelay()

const ROOT_HASH_RE = /^0x[0-9a-fA-F]{64}$/

export function hasValidShareRootHashes(roots: unknown): roots is string[] {
  return Array.isArray(roots) && roots.length > 0 && roots.every((h) => typeof h === 'string' && ROOT_HASH_RE.test(h))
}

export default function ShareVisitorEntry({
  hash,
  theme,
  onToggleTheme,
  onExit,
  onInvalid,
}: {
  hash: string
  theme: Theme
  onToggleTheme: () => void
  onExit: () => void
  onInvalid: () => void
}) {
  const parsed = useMemo(() => {
    const res = parseShareLink(hash)
    if (!res) return null
    const p = res.payload
    if (
      !hasValidShareRootHashes(p.r) ||
      typeof p.n !== 'string' ||
      !p.n.trim() ||
      typeof p.z !== 'number' ||
      !Number.isFinite(p.z) ||
      p.z < 0
    ) {
      return null
    }
    return res
  }, [hash])
  useEffect(() => {
    if (!parsed) onInvalid()
  }, [parsed, onInvalid])
  if (!parsed) return null
  return (
    <>
      <ShareVisitorView
        mode={parsed.mode}
        payload={parsed.payload}
        onExit={onExit}
        theme={theme}
        onToggleTheme={onToggleTheme}
        log={() => undefined}
      />
      <WalletPicker />
    </>
  )
}
