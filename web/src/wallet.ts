import { BrowserProvider, formatEther, type JsonRpcSigner } from 'ethers'
import type { NetworkConfig } from '@0gdrive/core'
import { t } from './i18n'
import { clearThumbCaches } from './Preview'
import { clearSavedThumbs } from './thumbStore'
import { setWalletConnectNetwork } from './walletConnect'
import { extractWalletErrorMessage, walletErrorCode } from './walletErrors'
import {
  chooseWallet,
  hasExtension,
  hasWallet,
  isWalletDisconnected,
  LAST_WALLET_KEY,
  lastUsedWallet,
  pickerMode,
  pickerOpen,
  resolvePicker,
  setWalletDisconnected,
  subscribePicker,
  subscribeWallets,
  walletOptions,
  walletSnapshot,
  type Eip1193,
  type PickerMode,
  type WalletOption,
} from './walletDiscovery'

export {
  chooseWallet,
  extractWalletErrorMessage,
  hasExtension,
  hasWallet,
  isWalletDisconnected,
  lastUsedWallet,
  pickerMode,
  pickerOpen,
  resolvePicker,
  setWalletDisconnected,
  subscribePicker,
  subscribeWallets,
  walletErrorCode,
  walletOptions,
  walletSnapshot,
  type Eip1193,
  type PickerMode,
  type WalletOption,
}

export interface WalletState {
  address: string
  balance: string // 0G
  chainId: number
  signer: JsonRpcSigner
}

// ─── The active wallet ────────────────────────────────────────────────

let active: Eip1193 | null = null
const accountHandlers = new Set<(accounts: string[]) => void>()
const chainHandlers = new Set<(chainId: string) => void>()
const onAccounts = (a: string[]) => {
  accountHandlers.forEach((h) => {
    h(a)
  })
}
const onChain = (c: string) => {
  chainHandlers.forEach((h) => {
    h(c)
  })
}

/** Make `option` the wallet the app talks to, and remember it. */
export function selectWallet(option: WalletOption): Eip1193 {
  if (active !== option.provider) {
    active?.removeListener?.('accountsChanged', onAccounts as never)
    active?.removeListener?.('chainChanged', onChain as never)
    active = option.provider
    active.on?.('accountsChanged', onAccounts as never)
    active.on?.('chainChanged', onChain as never)
  }
  try {
    localStorage.setItem(LAST_WALLET_KEY, option.id)
  } catch {
    // per-browser convenience only
  }
  return active
}

/** The connected wallet's provider. */
export function activeProvider(): Eip1193 | null {
  return active
}

/** Pick a wallet (if several), connect it and switch it to `network`. */
export async function connectWallet(
  network: NetworkConfig,
  options?: { pickerMode?: PickerMode }
): Promise<WalletState | null> {
  if (!hasWallet()) {
    throw new Error(t('wallet.err.noWallet'))
  }
  setWalletConnectNetwork(network)
  const option = await chooseWallet(options?.pickerMode ?? 'inline')
  if (!option) return null
  const eth = selectWallet(option)
  const provider = new BrowserProvider(eth)
  await provider.send('eth_requestAccounts', [])
  setWalletDisconnected(false)
  await ensureNetwork(network, eth, provider)
  // a fresh provider: ethers fails every call on the old one once the chain has moved
  const signer = await new BrowserProvider(eth).getSigner()
  return await readWalletState(signer, network)
}

/**
 * Reconnect the last-used wallet without a prompt, if it still lets this
 * site see an account (eth_accounts never opens the wallet) and is on
 * `network`. Returns immediately without blocking on provider.getBalance();
 * the caller refreshes the 0G balance in the background after adoptWallet.
 */
export async function reconnectWallet(network: NetworkConfig): Promise<WalletState | null> {
  if (isWalletDisconnected()) return null
  const last = lastUsedWallet()
  if (!last) return null
  setWalletConnectNetwork(network)
  let option = walletOptions().find((o) => o.id === last)
  if (!option) {
    // extensions announce themselves just after the page loads; resolve as soon
    // as the remembered wallet appears, capped at 300 ms
    option = await new Promise<WalletOption | undefined>((resolve) => {
      let done = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = (found: WalletOption | undefined) => {
        if (done) return
        done = true
        if (timer !== undefined) clearTimeout(timer)
        off()
        resolve(found)
      }
      const check = () => {
        const match = walletOptions().find((o) => o.id === last)
        if (match) finish(match)
      }
      const off = subscribeWallets(check)
      timer = setTimeout(() => finish(walletOptions().find((o) => o.id === last)), 300)
      check()
    })
  }
  if (!option) return null
  const accounts = (await option.provider.request({ method: 'eth_accounts' })) as string[] | undefined
  if (!accounts?.length) return null
  const chainId = Number(await option.provider.request({ method: 'eth_chainId' }))
  if (chainId !== network.chainId) return null
  const eth = selectWallet(option)
  const signer = await new BrowserProvider(eth).getSigner(accounts[0])
  const address = await signer.getAddress()
  return {
    address,
    balance: '',
    chainId,
    signer,
  }
}

/** Clear persisted drive keys, share keys, and plaintext thumbnail caches on explicit disconnect or account switch. */
export async function clearStoredDriveSecrets(): Promise<void> {
  clearThumbCaches()
  try {
    const toRemove: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key && (key.startsWith('0gdrive:masterkey:') || key.startsWith('0gdrive:sharekey:'))) {
        toRemove.push(key)
      }
    }
    for (const key of toRemove) localStorage.removeItem(key)
  } catch {
    // ignore unavailable storage
  }
  try {
    await clearSavedThumbs()
  } catch {
    // ignore IndexedDB errors
  }
}

/**
 * Let the user pick a wallet (if several) and an account in it, then
 * reload into that account. Resolves false when they cancel or keep the
 * same wallet and account (nothing to do).
 */
export async function switchWallet(network: NetworkConfig, current: string): Promise<boolean> {
  setWalletConnectNetwork(network)
  const option = await chooseWallet()
  if (!option) return false
  let accounts: string[]
  try {
    // asks the wallet to show its account choice (MetaMask, Rabby, …)
    await option.provider.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] })
    accounts = (await option.provider.request({ method: 'eth_accounts' })) as string[]
  } catch (err) {
    if ((err as { code?: number }).code === 4001) return false // closed the wallet's window
    // no permissions API: a plain connect request
    accounts = (await option.provider.request({ method: 'eth_requestAccounts' })) as string[]
  }
  if (!accounts?.length) return false
  if (option.provider === active && accounts[0].toLowerCase() === current.toLowerCase()) return false
  const eth = selectWallet(option)
  await ensureNetwork(network, eth, new BrowserProvider(eth))
  setWalletDisconnected(false)
  await clearStoredDriveSecrets()
  location.reload()
  return true
}

/** Forget the connection on this device (and in the wallet, where it lets
 *  a site do that), then reload to the start screen. */
export async function disconnectWallet(): Promise<void> {
  setWalletDisconnected(true)
  await clearStoredDriveSecrets()
  try {
    await active?.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] })
  } catch {
    // not supported by every wallet: the flag above keeps this device disconnected
  }
  location.reload()
}

export async function readWalletState(
  signer: JsonRpcSigner,
  network: NetworkConfig
): Promise<WalletState> {
  const address = await signer.getAddress()
  const provider = signer.provider as BrowserProvider
  const networkInfo = await provider.getNetwork()
  const balanceWei = await provider.getBalance(address)
  if (Number(networkInfo.chainId) !== network.chainId) {
    throw new Error(t('wallet.err.wrongNetwork', { name: network.chainName, chainId: network.chainId }))
  }
  return {
    address,
    balance: formatEther(balanceWei),
    chainId: Number(networkInfo.chainId),
    signer,
  }
}

async function ensureNetwork(
  network: NetworkConfig,
  eth: Eip1193,
  provider: BrowserProvider
): Promise<void> {
  const current = await provider.getNetwork()
  if (Number(current.chainId) === network.chainId) return

  try {
    await eth.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: network.chainIdHex }],
    })
  } catch (err) {
    const code = (err as { code?: number }).code
    if (code === 4902 || code === -32603) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: network.chainIdHex,
            chainName: network.chainName,
            nativeCurrency: network.nativeCurrency,
            rpcUrls: [network.rpcUrl],
            blockExplorerUrls: [network.explorerTxUrl.replace(/\/tx\/?$/, '')],
          },
        ],
      })
    } else {
      throw err
    }
  }
}

/** Translate an EIP-1193 / ethers wallet error into a short, readable message. */
export function formatWalletError(err: unknown): string {
  const code = walletErrorCode(err)
  if (code === 4001 || code === 'ACTION_REJECTED') return t('wallet.err.rejected')
  if (code === 4100) return t('wallet.err.unauthorized')
  return extractWalletErrorMessage(err)
}

/**
 * Ensure the active wallet still authorizes `wallet.address` on `network`
 * before signing (MetaMask can lock or drop account permission while the user
 * switches networks or fetches a verification code), returning a fresh signer.
 */
export async function ensureAuthorizedSigner(
  wallet: WalletState,
  network: NetworkConfig
): Promise<JsonRpcSigner> {
  const eth = active
  if (!eth) return wallet.signer
  const want = wallet.address.toLowerCase()
  let accounts = (await eth.request({ method: 'eth_accounts' })) as string[] | undefined
  if (!accounts?.some((a) => a.toLowerCase() === want)) {
    accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[] | undefined
  }
  const provider = new BrowserProvider(eth)
  await ensureNetwork(network, eth, provider)
  const freshProvider = new BrowserProvider(eth)
  return await freshProvider.getSigner(wallet.address)
}

/**
 * Run a wallet-signing callback with a freshly authorized signer, retrying once
 * after re-requesting `eth_requestAccounts` if the provider returns EIP-1193 4100.
 */
export async function withAuthorizedSigner<T>(
  wallet: WalletState,
  network: NetworkConfig,
  fn: (signer: JsonRpcSigner) => Promise<T>
): Promise<T> {
  const signer = await ensureAuthorizedSigner(wallet, network)
  try {
    return await fn(signer)
  } catch (err) {
    if (walletErrorCode(err) === 4100 && active) {
      await active.request({ method: 'eth_requestAccounts' })
      const freshSigner = await new BrowserProvider(active).getSigner(wallet.address)
      return await fn(freshSigner)
    }
    throw err
  }
}

export function onAccountsChanged(cb: (accounts: string[]) => void): () => void {
  accountHandlers.add(cb)
  return () => accountHandlers.delete(cb)
}

export function onChainChanged(cb: (chainId: string) => void): () => void {
  chainHandlers.add(cb)
  return () => chainHandlers.delete(cb)
}
