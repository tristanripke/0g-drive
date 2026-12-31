// Pure browser wallet discovery (EIP-6963, window.ethereum, window.phantom.ethereum,
// WalletConnect option) and picker state with zero ethers or @0gdrive/core imports
// so the initial Welcome bundle stays small while still listening from page load.

import { t } from './i18n'
import { isTouchDevice } from './OpenInWallet'
import { WALLETCONNECT_ID, walletConnectAvailable, walletConnectOption } from './walletConnect'

/** An EIP-1193 wallet provider (an extension's `window.ethereum`). */
export interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>
  on?(event: string, handler: (arg: never) => void): void
  removeListener?(event: string, handler: (arg: never) => void): void
  isMetaMask?: boolean
}

declare global {
  interface Window {
    ethereum?: Eip1193
    phantom?: { ethereum?: Eip1193 }
  }
}

export const PHANTOM_RDNS = 'app.phantom'
const PHANTOM_ICON =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg width="128" height="128" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="128" height="128" fill="#AB9FF2"/><path fill-rule="evenodd" clip-rule="evenodd" d="M55.6416 82.1477C50.8744 89.4525 42.8862 98.6966 32.2568 98.6966C27.232 98.6966 22.4004 96.628 22.4004 87.6424C22.4004 64.7584 53.6445 29.3335 82.6339 29.3335C99.1257 29.3335 105.697 40.7755 105.697 53.7689C105.697 70.4471 94.8739 89.5171 84.1156 89.5171C80.7013 89.5171 79.0264 87.6424 79.0264 84.6688C79.0264 83.8931 79.1552 83.0527 79.4129 82.1477C75.7409 88.4182 68.6546 94.2361 62.0192 94.2361C57.1877 94.2361 54.7397 91.1979 54.7397 86.9314C54.7397 85.3799 55.0618 83.7638 55.6416 82.1477ZM80.6133 53.3182C80.6133 57.1044 78.3795 58.9975 75.8806 58.9975C73.3438 58.9975 71.1479 57.1044 71.1479 53.3182C71.1479 49.532 73.3438 47.6389 75.8806 47.6389C78.3795 47.6389 80.6133 49.532 80.6133 53.3182ZM94.8102 53.3184C94.8102 57.1046 92.5763 58.9977 90.0775 58.9977C87.5407 58.9977 85.3447 57.1046 85.3447 53.3184C85.3447 49.5323 87.5407 47.6392 90.0775 47.6392C92.5763 47.6392 94.8102 49.5323 94.8102 53.3184Z" fill="#FFFDF8"/></svg>'
  )

export interface WalletOption {
  id: string // EIP-6963 rdns (e.g. io.metamask), 'injected', or 'walletconnect'
  name: string
  hint?: string // a line under the name
  icon?: string // data:image/… URI from the wallet itself
  provider: Eip1193
}

interface AnnounceDetail {
  info: { uuid: string; name: string; icon: string; rdns: string }
  provider: Eip1193
}

const announced = new Map<string, WalletOption>()
const changeListeners = new Set<() => void>()
let snapshot: WalletOption[] = []
export const LAST_WALLET_KEY = '0gdrive:wallet'
export const DISCONNECTED_KEY = '0gdrive:disconnected'

export function lastUsedWallet(): string | null {
  try {
    return localStorage.getItem(LAST_WALLET_KEY)
  } catch {
    return null
  }
}

export function isWalletDisconnected(): boolean {
  try {
    return Boolean(localStorage.getItem(DISCONNECTED_KEY))
  } catch {
    return false
  }
}

export function setWalletDisconnected(on: boolean): void {
  try {
    if (on) localStorage.setItem(DISCONNECTED_KEY, '1')
    else localStorage.removeItem(DISCONNECTED_KEY)
  } catch {
    // per-browser convenience only
  }
}

function phantomInjectedProvider(): Eip1193 | undefined {
  if (typeof window === 'undefined') return undefined
  const provider = window.phantom?.ethereum
  return typeof provider?.request === 'function' ? provider : undefined
}

function rebuild(notify = true): void {
  const list = [...announced.values()]
  const phantomEth = phantomInjectedProvider()
  if (
    list.length === 0 &&
    typeof window !== 'undefined' &&
    typeof window.ethereum?.request === 'function' &&
    window.ethereum !== phantomEth
  ) {
    list.push({
      id: 'injected',
      name: window.ethereum.isMetaMask ? 'MetaMask' : t('wallet.browserWallet'),
      provider: window.ethereum,
    })
  }
  if (phantomEth && !list.some((o) => o.id === PHANTOM_RDNS || o.provider === phantomEth)) {
    list.push({
      id: PHANTOM_RDNS,
      name: 'Phantom',
      icon: PHANTOM_ICON,
      provider: phantomEth,
    })
  }
  const last = lastUsedWallet()
  list.sort((a, b) => Number(b.id === last) - Number(a.id === last) || a.name.localeCompare(b.name))
  if (walletConnectAvailable() && !list.some((o) => o.id === WALLETCONNECT_ID)) {
    const wc = {
      ...walletConnectOption,
      hint: isTouchDevice() ? t('wallet.wcHintTouch') : t('wallet.wcHintDesktop'),
    }
    if (last === WALLETCONNECT_ID) list.unshift(wc)
    else list.push(wc)
  }
  snapshot = list
  if (notify) {
    changeListeners.forEach((l) => {
      l()
    })
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', (e) => {
    const { info, provider } = (e as CustomEvent<AnnounceDetail>).detail ?? {}
    if (!info?.rdns || typeof info.name !== 'string' || typeof provider?.request !== 'function') return
    const announcedIcon =
      typeof info.icon === 'string' && info.icon.startsWith('data:image/') ? info.icon : undefined
    announced.set(info.rdns, {
      id: info.rdns,
      name: info.name.slice(0, 40),
      icon: announcedIcon ?? (info.rdns === PHANTOM_RDNS ? PHANTOM_ICON : undefined),
      provider,
    })
    rebuild()
  })
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  rebuild()
}

/** Installed wallets, the last-used one first, then WalletConnect. */
export function walletOptions(): WalletOption[] {
  if (typeof window !== 'undefined') {
    const phantomEth = phantomInjectedProvider()
    const lateEth = !hasExtension() && typeof window.ethereum?.request === 'function'
    const latePhantom = phantomEth !== undefined && !snapshot.some((o) => o.id === PHANTOM_RDNS || o.provider === phantomEth)
    if (lateEth || latePhantom) rebuild(false)
  }
  return snapshot
}

/** A wallet in this browser (extension, or a wallet app's own browser). */
export function hasExtension(): boolean {
  return snapshot.some((o) => o.id !== WALLETCONNECT_ID)
}

/** walletOptions() without the late-injection check, for useSyncExternalStore. */
export function walletSnapshot(): WalletOption[] {
  return snapshot
}

export function subscribeWallets(listener: () => void): () => void {
  changeListeners.add(listener)
  return () => changeListeners.delete(listener)
}

export function hasWallet(): boolean {
  return walletOptions().length > 0
}

export type PickerMode = 'inline' | 'modal'

let pending: ((w: WalletOption | null) => void) | null = null
let pendingMode: PickerMode | null = null
const pickerListeners = new Set<() => void>()

export function chooseWallet(mode: PickerMode = 'modal'): Promise<WalletOption | null> {
  const options = walletOptions()
  if (options.length <= 1) return Promise.resolve(options[0] ?? null)
  pending?.(null)
  return new Promise((resolve) => {
    pending = resolve
    pendingMode = mode
    pickerListeners.forEach((l) => {
      l()
    })
  })
}

export function pickerOpen(): boolean {
  return pending !== null
}

export function pickerMode(): PickerMode | null {
  return pendingMode
}

export function subscribePicker(listener: () => void): () => void {
  pickerListeners.add(listener)
  return () => pickerListeners.delete(listener)
}

/** Called by <WalletPicker>. */
export function resolvePicker(choice: WalletOption | null): void {
  const resolve = pending
  pending = null
  pendingMode = null
  pickerListeners.forEach((l) => {
    l()
  })
  resolve?.(choice)
}
