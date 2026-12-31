import { setNodeRelay } from '@0gdrive/core'

let configured = false

export function ensureNodeRelay(): void {
  if (configured) return
  configured = true
  if (location.protocol === 'https:' || import.meta.env.VITE_NODE_RELAY) {
    setNodeRelay(`${location.origin}/_node/`)
  }
}
