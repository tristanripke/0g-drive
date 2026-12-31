// Pure EIP-1193 / ethers v6 error code extraction and message cleanup.

interface RpcErrorLike {
  code?: number | string
  shortMessage?: string
  message?: string
  error?: RpcErrorLike
  info?: { error?: RpcErrorLike }
  cause?: RpcErrorLike
}

/** Extract the deepest EIP-1193 / ethers error code (for example 4001 or 4100). */
export function walletErrorCode(err: unknown): number | string | undefined {
  if (!err || typeof err !== 'object') return undefined
  const e = err as RpcErrorLike
  const nested = e.info?.error?.code ?? e.error?.code ?? e.cause?.code
  if (typeof nested === 'number' || typeof nested === 'string') return nested
  if (typeof e.code === 'number' || (typeof e.code === 'string' && e.code !== 'UNKNOWN_ERROR')) return e.code
  // Fallback when ethers v6 embeds the JSON-RPC error object inside a coalesced string.
  if (typeof e.message === 'string') {
    const match = /"code"\s*:\s*(-?\d+)/.exec(e.message)
    if (match) return Number(match[1])
  }
  if (typeof e.code === 'string') return e.code
  return undefined
}

/** Extract a concise, user-safe message without ethers v6 raw JSON-RPC payload dumps. */
export function extractWalletErrorMessage(err: unknown): string {
  if (!err) return ''
  if (typeof err === 'string') return err
  if (typeof err !== 'object') return String(err)
  const e = err as RpcErrorLike
  const providerMsg = e.info?.error?.message ?? e.error?.message ?? e.cause?.message
  if (typeof providerMsg === 'string' && providerMsg.trim()) return providerMsg.trim()
  if (typeof e.shortMessage === 'string' && e.shortMessage.trim() && !e.shortMessage.startsWith('could not coalesce')) {
    return e.shortMessage.trim()
  }
  const raw = typeof e.message === 'string' ? e.message.trim() : ''
  const embedded = /"message"\s*:\s*"([^"]+)"/.exec(raw)
  if (embedded?.[1]) return embedded[1].trim()
  const paren = raw.indexOf(' (')
  if (paren > 0 && raw.includes('code=') && raw.includes('version=')) {
    return raw.slice(0, paren).trim()
  }
  return raw
}
