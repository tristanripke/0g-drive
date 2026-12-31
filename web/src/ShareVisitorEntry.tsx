import { useEffect, useMemo } from 'react'
import { parseShareLink } from '@0gdrive/core'
import { ensureNodeRelay } from './nodeRelay'
import { ShareVisitorView } from './ShareVisitorView'
import type { Theme } from './theme'
import { WalletPicker } from './WalletPicker'

ensureNodeRelay()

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
  const parsed = useMemo(() => parseShareLink(hash), [hash])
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
