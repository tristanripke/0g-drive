import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatEther, getAddress, JsonRpcProvider, VoidSigner } from 'ethers'
import {
  bytesToHex,
  createMasterKey,
  DriveStore,
  getMasterKeyHex,
  getNetworkConfig,
  hexToBytes,
  importMasterKey,
  TRASH_DAYS,
  type AccountCard,
  type DriveState,
  type Standing,
  type V2Backend,
} from '@0gdrive/core'
import { askConfirm, askText } from './AskDialog'
import { isBootTerminal } from './BootSplash'
import { DAY_MS, fmtSize, followFolder, trashDaysLeft } from './format'
import { t as translate, useI18n } from './i18n'
import { keepConnectionsWarm, preconnect } from './keepWarm'
import { clearThumbCaches } from './Preview'
import { openPendingSearch, pendingSearch } from './searchPending'
import { setThumbSaving } from './thumbStore'
import type { ToastMsg } from './Toast'
import type { QueueItem } from './UploadDrawer'
import type { RecordActivityFn } from './useUploadQueue'
import {
  accountStanding,
  backendFor,
  balanceByKey,
  balanceWords,
  driveAccountFiles,
  emptyDriveAccount,
  emptySignedInAccount,
  isUnregistered,
  keyMatches,
  lookupDriveByKey,
  lookupDriveIn,
  lookupDriveInAccountOf,
  registerDriveKey,
  registerReadKey,
  restoreByPassword as unlockByPassword,
  restoreBySignature as unlockBySignature,
  setupDrive,
  setupDriveWithPassword,
  signedInAccountFiles,
  standingOf,
  UnstableSignatureError,
  withPassword,
  type StorageSignIn,
} from './v2drive'
import {
  activeProvider,
  clearStoredDriveSecrets,
  connectWallet,
  disconnectWallet,
  formatWalletError,
  onAccountsChanged,
  onChainChanged,
  reconnectWallet,
  switchWallet,
  walletErrorCode,
  withAuthorizedSigner,
  type WalletState,
} from './wallet'

export const NETWORK = getNetworkConfig('testnet', 'turbo')
export const MIN_PASSWORD = 12
export const EMPTIED_KEY = '0gdrive:emptied'

const TX_SHOW_MS = 60_000
const HOUSEKEEPING_AFTER_MS = 20_000
const BG_SYNC_MS = 30_000
const BALANCE_POLL_MS = 30_000
const ACCOUNT_BALANCE_POLL_MS = 60_000

async function unlockWithPassword(
  signedIn: StorageSignIn,
  address: string,
  password: string,
  onUnlocking?: () => void
): Promise<{ masterKey: Uint8Array; card: AccountCard }> {
  const found = await lookupDriveIn(signedIn, address)
  if (!found || !('card' in found)) throw new Error(translate('app.err.noDriveInAccount'))
  onUnlocking?.()
  return { masterKey: await unlockByPassword(found.card, password), card: found.card }
}

export function useDriveSession({
  initialAction,
  storeRef,
  loadedDrive,
  setDrive,
  drive,
  driveRef,
  busy,
  setBusy,
  queueRef,
  recordActivity,
  log,
  failed,
  showToast,
  setCurrentPath,
  pruneSelection,
}: {
  initialAction: 'connect' | 'lost' | null
  storeRef: React.MutableRefObject<DriveStore | null>
  loadedDrive: DriveState | null
  setDrive: React.Dispatch<React.SetStateAction<DriveState | null>>
  drive: DriveState | null
  driveRef: React.MutableRefObject<DriveState | null>
  busy: string | null
  setBusy: React.Dispatch<React.SetStateAction<string | null>>
  queueRef: React.RefObject<QueueItem[]>
  recordActivity: RecordActivityFn
  log: (msg: string) => void
  failed: (what: string) => (err: Error) => void
  showToast: (t: ToastMsg) => number
  setCurrentPath: React.Dispatch<React.SetStateAction<string>>
  pruneSelection: (keepIds: ReadonlySet<string>) => void
}) {
  const { t, tp, formatNumber } = useI18n()

  useEffect(() => {
    preconnect(NETWORK)
  }, [])

  const [wallet, setWallet] = useState<WalletState | null>(null)
  const walletRef = useRef<WalletState | null>(null)
  walletRef.current = wallet
  const walletAddressRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])
  const [reconnecting, setReconnecting] = useState(initialAction === null)
  const [driveInitSettled, setDriveInitSettled] = useState(false)
  const [bootSettled, setBootSettled] = useState(initialAction !== null)
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [checkedAt, setCheckedAt] = useState<number | null>(null)
  const [masterKeyHex, setMasterKeyHex] = useState<string | null>(null)
  const [hasBackup, setHasBackup] = useState<boolean | null>(null)
  const [backupCheckError, setBackupCheckError] = useState<string | null>(null)
  const [restoreBusy, setRestoreBusy] = useState<string | null>(null)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restorePassword, setRestorePassword] = useState('')
  const [showPasswordRestore, setShowPasswordRestore] = useState(false)
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [pwDialog, setPwDialog] = useState(false)
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [pwError, setPwError] = useState<string | null>(null)
  const [unstableFor, setUnstableFor] = useState<string | null>(null)
  const [setupPw1, setSetupPw1] = useState('')
  const [setupPw2, setSetupPw2] = useState('')
  const [keyFileNudge, setKeyFileNudge] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const readOnlyRef = useRef(false)
  const [lostOpen, setLostOpen] = useState(initialAction === 'lost')
  const [emptied, setEmptied] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(EMPTIED_KEY)
    } catch {
      return null
    }
  })
  useEffect(() => {
    try {
      sessionStorage.removeItem(EMPTIED_KEY)
    } catch {
      // no storage here
    }
  }, [])
  const [lostAddress, setLostAddress] = useState('')
  const [lostPassword, setLostPassword] = useState('')
  const [lostBusy, setLostBusy] = useState<string | null>(null)
  const [lostError, setLostError] = useState<string | null>(null)
  const [card, setCard] = useState<AccountCard | null>(null)
  const [standing, setStanding] = useState<Standing | null | undefined>(undefined)
  const [storageSignIn, setStorageSignIn] = useState<StorageSignIn | null>(null)
  const [needSignIn, setNeedSignIn] = useState(false)
  const [otherWallet, setOtherWallet] = useState<string | null>(null)
  const [setupStanding, setSetupStanding] = useState<Standing | null | undefined>(undefined)
  const [accountBalance, setAccountBalance] = useState<ReturnType<typeof balanceWords> | undefined>(undefined)
  const [balanceTick, setBalanceTick] = useState(0)

  const reloadDrive = useCallback(async () => {
    const store = storeRef.current
    if (!store) return false
    setBusy(t('app.sync.checking'))
    try {
      setDrive(await store.loadDrive())
      setCheckedAt(Date.now())
      return true
    } catch (err) {
      failed(t('app.sync.failed'))(err as Error)
      return false
    } finally {
      setBusy(null)
    }
  }, [storeRef, setBusy, setDrive, failed, t])

  const adoptCard = useCallback((c: AccountCard | null) => {
    setCard(c)
    setHasBackup(c !== null)
    setHasPassword(c === null ? false : Boolean(c.wrappedUnderPassword))
  }, [])

  const refreshStanding = useCallback((masterKey: Uint8Array) => {
    standingOf(masterKey).then(setStanding, (err) => console.warn('[drive] standing', err))
  }, [])

  const refreshWalletBalance = useCallback(async (signer: WalletState['signer'], before?: string) => {
    const deadline = Date.now() + TX_SHOW_MS
    for (;;) {
      const now = await signer.provider
        .getBalance(await signer.getAddress())
        .then(formatEther)
        .catch(() => null)
      if (now !== null) setWallet((w) => (w && w.signer === signer ? { ...w, balance: now } : w))
      if ((now !== null && (before === undefined || now !== before)) || Date.now() > deadline) return
      await new Promise((r) => setTimeout(r, 2000))
    }
  }, [])

  const initInFlightRef = useRef(false)
  const initDrive = useCallback(
    async (_signer: WalletState['signer'], masterKey: Uint8Array, address: string, driveCard: AccountCard | null) => {
      if (initInFlightRef.current || storeRef.current) return
      initInFlightRef.current = true
      try {
        await openPendingSearch(address, masterKey)
        if (!mountedRef.current) return
        const store = new DriveStore(backendFor(masterKey, driveCard), { pendingSearch })
        storeRef.current = store
        refreshStanding(masterKey)
        setBusy(t('app.sync.loading'))
        try {
          const loaded = await store.loadDrive()
          if (!mountedRef.current) return
          setDrive(loaded)
          setCheckedAt(Date.now())
        } catch (err) {
          if (!mountedRef.current) return
          storeRef.current = null
          setBackupCheckError((err as Error).message ?? String(err))
          recordActivity({ icon: 'alert', failed: true, text: t('app.sync.loadFailed'), detail: (err as Error).message })
        } finally {
          if (mountedRef.current) {
            setBusy(null)
            setDriveInitSettled(true)
          }
        }
      } catch (err) {
        if (mountedRef.current) {
          storeRef.current = null
          setBackupCheckError((err as Error).message ?? String(err))
          setDriveInitSettled(true)
        }
      } finally {
        initInFlightRef.current = false
      }
    },
    [storeRef, refreshStanding, setBusy, setDrive, recordActivity, t]
  )

  const checkBackup = useCallback(
    async (
      address: string,
      signedIn: StorageSignIn | null = storageSignIn,
      signer: WalletState['signer'] | null = walletRef.current?.signer ?? null
    ) => {
      setHasBackup(null)
      setBackupCheckError(null)
      setHasPassword(null)
      setOtherWallet(null)
      setDriveInitSettled(false)
      try {
        const local = getMasterKeyHex(address)
        let found = null as Awaited<ReturnType<typeof lookupDriveIn>>
        let localKeyKnown = false
        if (local) {
          try {
            found = await lookupDriveByKey(address, hexToBytes(local))
            localKeyKnown = true
            if (!found) found = await lookupDriveInAccountOf(address, hexToBytes(local))
          } catch (err) {
            if (!isUnregistered(err)) throw err
          }
        }
        if (!mountedRef.current) return
        if (!found && !localKeyKnown) {
          if (!signedIn) {
            setNeedSignIn(true)
            return
          }
          found = await lookupDriveIn(signedIn, address)
        }
        if (!mountedRef.current) return
        setNeedSignIn(false)
        if (found && 'other' in found) {
          setOtherWallet(found.other.wallet)
          adoptCard(null)
          setHasBackup(null)
          return
        }
        adoptCard(found?.card ?? null)
        if (found && local) {
          const localBytes = hexToBytes(local)
          if (!keyMatches(localBytes, found.card)) {
            setMasterKeyHex(null)
            setRestoreError(t('app.backup.differentDrive'))
          } else {
            const activeSigner = signer ?? walletRef.current?.signer ?? null
            if (activeSigner) void initDrive(activeSigner, localBytes, address, found.card)
          }
        }
      } catch (err) {
        if (!mountedRef.current) return
        setBackupCheckError((err as Error).message ?? String(err))
      }
    },
    [adoptCard, initDrive, storageSignIn, t]
  )

  const onStorageSignIn = useCallback(
    async (s: StorageSignIn) => {
      setStorageSignIn(s)
      if (wallet) await checkBackup(wallet.address, s, wallet.signer)
    },
    [wallet, checkBackup]
  )

  const adoptWallet = useCallback(
    (state: WalletState) => {
      if (walletAddressRef.current && walletAddressRef.current.toLowerCase() !== state.address.toLowerCase()) {
        void clearStoredDriveSecrets()
      }
      walletRef.current = state
      walletAddressRef.current = state.address
      setWallet(state)
      setMasterKeyHex(getMasterKeyHex(state.address))
      void checkBackup(state.address, storageSignIn, state.signer)
      if (!state.balance) {
        void refreshWalletBalance(state.signer)
      }
    },
    [checkBackup, refreshWalletBalance, storageSignIn]
  )

  const connect = useCallback(async () => {
    setConnectError(null)
    setConnecting(true)
    try {
      const state = await connectWallet(NETWORK, { pickerMode: 'inline' })
      if (!state) return
      adoptWallet(state)
    } catch (err) {
      const code = walletErrorCode(err)
      if (code !== 4001 && code !== 'ACTION_REJECTED') {
        setConnectError(t('app.connect.failed', { message: formatWalletError(err) }))
      }
    } finally {
      setConnecting(false)
    }
  }, [adoptWallet, t])

  const connected = wallet !== null && !readOnly
  useEffect(() => (connected ? keepConnectionsWarm(NETWORK, activeProvider) : undefined), [connected])

  const adoptWalletRef = useRef(adoptWallet)
  adoptWalletRef.current = adoptWallet
  const connectRef = useRef(connect)
  connectRef.current = connect
  const initialConnectTriggeredRef = useRef(false)

  // Trigger initial action (from Welcome CTA) or quiet reconnect on mount.
  useEffect(() => {
    if (initialAction === 'connect') {
      if (!initialConnectTriggeredRef.current) {
        initialConnectTriggeredRef.current = true
        void connectRef.current()
      }
      return
    }
    if (initialAction === 'lost') return
    let active = true
    const giveUp = setTimeout(() => {
      if (active) setReconnecting(false)
    }, 10_000)
    reconnectWallet(NETWORK)
      .then((state) => {
        if (active && state && !readOnlyRef.current && !walletAddressRef.current) adoptWalletRef.current(state)
      })
      .catch((err) => console.warn('[wallet] reconnect failed', err))
      .finally(() => {
        clearTimeout(giveUp)
        if (active) setReconnecting(false)
      })
    return () => {
      active = false
      clearTimeout(giveUp)
    }
  }, [initialAction])

  const busyRef = useRef(busy)
  busyRef.current = busy

  const isQuiet = useCallback(
    () =>
      busyRef.current === null &&
      (queueRef.current ?? []).every((q) => q.state === 'done' || q.state === 'error'),
    [queueRef]
  )

  const confirmLeave = useCallback(
    async (kind: 'switchWallet' | 'disconnect') =>
      isQuiet() ||
      askConfirm({
        title: kind === 'switchWallet' ? t('app.leave.switchWalletTitle') : t('app.leave.disconnectTitle'),
        message: busyRef.current !== null ? t('app.leave.actionMessage') : t('app.leave.uploadsMessage'),
        action: kind === 'switchWallet' ? t('app.leave.switchWallet') : t('common.disconnect'),
        danger: true,
      }),
    [isQuiet, t]
  )

  const switchAccount = useCallback(async () => {
    if (!wallet || !(await confirmLeave('switchWallet'))) return
    try {
      await switchWallet(NETWORK, wallet.address)
    } catch (err) {
      log(t('app.walletError', { message: (err as Error).message }))
    }
  }, [wallet, confirmLeave, log, t])

  const disconnect = useCallback(async () => {
    if (!(await confirmLeave('disconnect'))) return
    void disconnectWallet()
  }, [confirmLeave])

  const localKeyMatchesCard = useMemo(() => {
    if (!masterKeyHex || !card) return false
    try {
      return keyMatches(hexToBytes(masterKeyHex), card)
    } catch {
      return false
    }
  }, [masterKeyHex, card])

  useEffect(() => {
    if (
      wallet &&
      masterKeyHex &&
      card &&
      localKeyMatchesCard &&
      !busy &&
      !backupCheckError &&
      !driveInitSettled &&
      !storeRef.current &&
      !initInFlightRef.current
    ) {
      void initDrive(wallet.signer, hexToBytes(masterKeyHex), wallet.address, card)
    }
  }, [
    wallet,
    masterKeyHex,
    card,
    localKeyMatchesCard,
    busy,
    backupCheckError,
    driveInitSettled,
    storeRef,
    initDrive,
  ])

  const walletSigner = wallet?.signer
  useEffect(() => {
    const signer = walletSigner
    if (!signer || readOnly) return
    const read = () => {
      if (document.visibilityState !== 'visible') return
      void refreshWalletBalance(signer)
      if (masterKeyHex) refreshStanding(hexToBytes(masterKeyHex))
    }
    const timer = setInterval(read, BALANCE_POLL_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [walletSigner, readOnly, masterKeyHex, refreshWalletBalance, refreshStanding])

  const balanceAccount = standing?.accountId
  useEffect(() => {
    if (!masterKeyHex || !balanceAccount || readOnly || balanceTick < 0) return setAccountBalance(undefined)
    const masterKey = hexToBytes(masterKeyHex)
    let stop = false
    let noKey = false
    const read = async () => {
      if (noKey || document.visibilityState !== 'visible') return
      try {
        const b = await balanceByKey(masterKey, balanceAccount)
        if (stop) return
        noKey = b === undefined
        setAccountBalance(b === undefined ? undefined : balanceWords(b))
      } catch (err) {
        console.warn('[drive] account balance', err)
      }
    }
    void read()
    const timer = setInterval(() => void read(), ACCOUNT_BALANCE_POLL_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      stop = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [masterKeyHex, balanceAccount, readOnly, balanceTick])

  const readKeyFor = useRef<StorageSignIn | null>(null)
  useEffect(() => {
    if (!storageSignIn || !masterKeyHex || readOnly || storageSignIn.account.id !== balanceAccount) return
    if (readKeyFor.current === storageSignIn) return
    readKeyFor.current = storageSignIn
    registerReadKey(storageSignIn, hexToBytes(masterKeyHex)).then(
      (slot) => {
        if (slot === null) log(t('app.readKeyRevoked'))
        setBalanceTick((tick) => tick + 1)
      },
      (err) => {
        readKeyFor.current = null
        console.warn('[drive] read-only key', err)
      }
    )
  }, [storageSignIn, masterKeyHex, readOnly, balanceAccount, log, t])

  const onCreateScreen =
    !!wallet && !readOnly && !(masterKeyHex && card) && hasBackup === false && !otherWallet && !needSignIn
  const walletAddress = wallet?.address
  const readSetupStanding = useCallback(async () => {
    if (!walletAddress) return
    try {
      const local = getMasterKeyHex(walletAddress)
      let st = local ? await standingOf(hexToBytes(local)) : null
      if (!st && storageSignIn) st = await accountStanding(storageSignIn)
      if (mountedRef.current) setSetupStanding(st)
    } catch (err) {
      console.warn('[drive] account standing', err)
      if (mountedRef.current) setSetupStanding(null)
    }
  }, [walletAddress, storageSignIn])

  useEffect(() => {
    if (!onCreateScreen) {
      setSetupStanding(undefined)
      return
    }
    void readSetupStanding()
    const read = () => document.visibilityState === 'visible' && void readSetupStanding()
    const timer = setInterval(read, BALANCE_POLL_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [onCreateScreen, readSetupStanding])

  useEffect(() => {
    const offChain = onChainChanged(() => {
      clearThumbCaches()
      window.location.reload()
    })
    const offAccounts = onAccountsChanged((accounts) => {
      if (readOnlyRef.current || !walletAddressRef.current) return
      if (accounts[0]?.toLowerCase() === walletAddressRef.current.toLowerCase()) return
      void clearStoredDriveSecrets().finally(() => {
        window.location.reload()
      })
    })
    return () => {
      offChain()
      offAccounts()
    }
  }, [])

  const keyForSetup = useCallback(
    async (address: string): Promise<string | null> => {
      if (!getMasterKeyHex(address)) createMasterKey(address)
      const keyHex = getMasterKeyHex(address)
      if (!keyHex) return null
      if (storageSignIn) {
        setRestoreBusy(t('app.setup.registering'))
        await registerDriveKey(storageSignIn, hexToBytes(keyHex))
      } else if ((await standingOf(hexToBytes(keyHex))) === null) {
        setNeedSignIn(true)
        setRestoreError(t('app.setup.signInFirst'))
        return null
      }
      setRestoreBusy(t('app.setup.checkingAccount'))
      const there = await lookupDriveInAccountOf(address, hexToBytes(keyHex))
      if (there && 'other' in there) {
        setOtherWallet(there.other.wallet)
        adoptCard(null)
        return null
      }
      if (there && !keyMatches(hexToBytes(keyHex), there.card)) {
        adoptCard(there.card)
        setMasterKeyHex(null)
        setRestoreError(t('app.setup.alreadyHasDrive'))
        return null
      }
      return keyHex
    },
    [storageSignIn, adoptCard, t]
  )

  const createDrive = useCallback(async () => {
    if (!wallet) return
    setRestoreBusy(t('app.setup.preparing'))
    setRestoreError(null)
    try {
      const keyHex = await keyForSetup(wallet.address)
      if (!keyHex) return
      const c = await withAuthorizedSigner(wallet, NETWORK, (signer) =>
        setupDrive(signer, wallet.address, hexToBytes(keyHex), setRestoreBusy)
      )
      setMasterKeyHex(keyHex)
      adoptCard(c)
    } catch (err) {
      if (err instanceof UnstableSignatureError) setUnstableFor(wallet.address)
      setRestoreError(formatWalletError(err))
    } finally {
      setRestoreBusy(null)
    }
  }, [wallet, adoptCard, keyForSetup, t])

  const createDriveWithPassword = useCallback(async () => {
    if (!wallet) return
    if (setupPw1.length < MIN_PASSWORD) {
      setRestoreError(t('modals.password.tooShort', { min: formatNumber(MIN_PASSWORD) }))
      return
    }
    if (setupPw1 !== setupPw2) {
      setRestoreError(t('modals.password.mismatch'))
      return
    }
    setRestoreBusy(t('app.setup.preparing'))
    setRestoreError(null)
    try {
      const keyHex = await keyForSetup(wallet.address)
      if (!keyHex) return
      const c = await withAuthorizedSigner(wallet, NETWORK, (signer) =>
        setupDriveWithPassword(signer, wallet.address, hexToBytes(keyHex), setupPw1, setRestoreBusy)
      )
      setMasterKeyHex(keyHex)
      adoptCard(c)
      setUnstableFor(null)
      setSetupPw1('')
      setSetupPw2('')
      setKeyFileNudge(true)
    } catch (err) {
      setRestoreError(formatWalletError(err))
    } finally {
      setRestoreBusy(null)
    }
  }, [wallet, setupPw1, setupPw2, adoptCard, keyForSetup, t, formatNumber])

  const restoreBySignature = useCallback(async () => {
    if (!wallet || !card) return
    setRestoreBusy(t('common.opening'))
    setRestoreError(null)
    try {
      const masterKey = await withAuthorizedSigner(wallet, NETWORK, (signer) =>
        unlockBySignature(signer, wallet.address, card)
      )
      importMasterKey(wallet.address, bytesToHex(masterKey))
      setMasterKeyHex(bytesToHex(masterKey))
    } catch (err) {
      setRestoreError(formatWalletError(err))
    } finally {
      setRestoreBusy(null)
    }
  }, [wallet, card, t])

  const restoreByPassword = useCallback(async () => {
    if (!wallet || !card || !restorePassword.trim()) return
    setRestoreBusy(t('common.opening'))
    setRestoreError(null)
    try {
      const masterKey = await unlockByPassword(card, restorePassword)
      importMasterKey(wallet.address, bytesToHex(masterKey))
      setMasterKeyHex(bytesToHex(masterKey))
    } catch (err) {
      setRestoreError((err as Error).message)
    } finally {
      setRestoreBusy(null)
    }
  }, [wallet, card, restorePassword, t])

  const openPasswordDialog = useCallback(() => {
    setPw1('')
    setPw2('')
    setPwError(null)
    setPwDialog(true)
  }, [])

  const submitPassword = useCallback(async () => {
    const store = storeRef.current
    if (!wallet || !masterKeyHex || !card || !store) return
    if (pw1.length < MIN_PASSWORD) {
      setPwError(t('modals.password.tooShort', { min: formatNumber(MIN_PASSWORD) }))
      return
    }
    if (pw1 !== pw2) {
      setPwError(t('modals.password.mismatch'))
      return
    }
    setPwError(null)
    setRestoreBusy(t('common.saving'))
    try {
      const next = await withPassword(card, hexToBytes(masterKeyHex), pw1)
      await (store.backend as V2Backend).saveCard(next)
      adoptCard(next)
      showToast({ kind: 'confirm', text: hasPassword ? t('app.password.changed') : t('app.password.set') })
      setPwDialog(false)
      setPw1('')
      setPw2('')
    } catch (err) {
      setPwError((err as Error).message)
      recordActivity({ icon: 'alert', failed: true, text: t('app.password.saveFailed'), detail: (err as Error).message })
    } finally {
      setRestoreBusy(null)
    }
  }, [storeRef, wallet, masterKeyHex, card, pw1, pw2, hasPassword, adoptCard, showToast, recordActivity, t, formatNumber])

  const recoverWithoutWallet = useCallback(async () => {
    const address = lostAddress.trim()
    if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
      setLostError(t('app.lost.invalidAddress'))
      return
    }
    if (!storageSignIn) return
    setLostError(null)
    setLostBusy(t('app.lost.finding'))
    try {
      const res = await unlockWithPassword(storageSignIn, address, lostPassword, () => setLostBusy(t('common.opening')))
      const provider = new JsonRpcProvider(NETWORK.rpcUrl)
      const balance = await provider.getBalance(address).then(formatEther).catch(() => '0')
      readOnlyRef.current = true
      setReadOnly(true)
      setThumbSaving(false)
      clearThumbCaches()
      storeRef.current = null
      setDrive(null)
      setWallet({
        address: getAddress(address),
        balance,
        chainId: NETWORK.chainId,
        signer: new VoidSigner(address, provider) as unknown as WalletState['signer'],
      })
      adoptCard(res.card)
      setMasterKeyHex(bytesToHex(res.masterKey))
      setLostPassword('')
    } catch (err) {
      setLostError((err as Error).message)
    } finally {
      setLostBusy(null)
    }
  }, [lostAddress, lostPassword, storageSignIn, storeRef, setDrive, adoptCard, t])

  const emptyAccount = useCallback(
    async (by: { masterKey: Uint8Array } | { signIn: StorageSignIn }) => {
      const step = 'masterKey' in by ? setBusy : setLostBusy
      const fail = (msg: string) => {
        recordActivity({ icon: 'alert', failed: true, text: msg })
        if (!('masterKey' in by)) setLostError(msg)
      }
      setEmptied(null)
      let files: { dataHash: string; fileSize: number }[]
      step(t('app.empty.reading'))
      try {
        files = 'masterKey' in by ? await driveAccountFiles(by.masterKey) : await signedInAccountFiles(by.signIn)
      } catch (err) {
        return fail(t('app.empty.readFailed', { message: (err as Error).message }))
      } finally {
        step(null)
      }
      if (!files.length) {
        const words = t('app.empty.none')
        return setEmptied(words)
      }
      const bytes = files.reduce((n, f) => n + f.fileSize, 0)
      const confirmWord = 'DELETE'
      const typed = await askText({
        title: t('app.empty.confirmTitle'),
        message: tp('app.empty.confirmMessage', files.length, { size: fmtSize(bytes) }),
        action: t('app.empty.confirmAction'),
        danger: true,
        input: {
          label: t('app.empty.confirmLabel', { word: confirmWord }),
          placeholder: confirmWord,
          check: (v) => (v === confirmWord ? null : t('app.empty.confirmCheck', { word: confirmWord })),
        },
      })
      if (typed !== confirmWord) return
      const progress = (done: number, total: number) =>
        step(t('app.empty.deletingProgress', { done: formatNumber(done), total: formatNumber(total) }))
      try {
        const r =
          'masterKey' in by
            ? await emptyDriveAccount(by.masterKey, files, progress)
            : await emptySignedInAccount(by.signIn, files, progress)
        if (r.failed.length) {
          return fail(
            tp('app.empty.partialFailed', r.failed.length, {
              deleted: formatNumber(r.deleted),
              total: formatNumber(files.length),
            })
          )
        }
        const words = tp('app.empty.done', r.deleted)
        if (!('masterKey' in by)) return setEmptied(words)
        try {
          sessionStorage.setItem(EMPTIED_KEY, words)
        } catch {
          // no storage here
        }
        clearThumbCaches()
        window.location.reload()
      } catch (err) {
        fail(t('app.empty.failed', { message: (err as Error).message }))
      } finally {
        step(null)
      }
    },
    [setBusy, recordActivity, t, tp, formatNumber]
  )

  const handleImportKey = useCallback(
    (raw: string): string | null => {
      if (!wallet || !raw.trim()) return t('app.key.enterPrompt')
      try {
        importMasterKey(wallet.address, raw.trim())
        setMasterKeyHex(getMasterKeyHex(wallet.address))
        return null
      } catch (err) {
        return (err as Error).message
      }
    },
    [wallet, t]
  )

  const downloadKeyBackup = useCallback(() => {
    if (!masterKeyHex) return
    const blob = new Blob(
      [t('app.key.backupContent', { address: wallet?.address ?? '', key: masterKeyHex })],
      { type: 'text/plain' }
    )
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `0gdrive-key-${wallet?.address.slice(0, 10)}.txt`
    a.click()
    URL.revokeObjectURL(url)
    setKeyFileNudge(false)
  }, [masterKeyHex, wallet, t])

  // Housekeeping and background sync

  const housekeepingFor = useRef<string | null>(null)
  useEffect(() => {
    const store = storeRef.current
    const address = wallet?.address
    if (!drive || !store || !address || readOnly || housekeepingFor.current === address) return
    housekeepingFor.current = address
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => {
      timer = setTimeout(() => void run(), HOUSEKEEPING_AFTER_MS)
    }
    const run = async () => {
      if (!alive || storeRef.current !== store) return
      if (!isQuiet()) return schedule()
      const trashed = driveRef.current?.trash?.files ?? []
      if (trashed.some((f) => trashDaysLeft(f) === null || trashDaysLeft(f) === 0)) {
        if (!isQuiet()) return schedule()
        setBusy(t('app.trash.tidying'))
        try {
          const expired = await store.expireTrash()
          if (!alive) return
          if (expired.length) {
            recordActivity({
              icon: 'trash',
              text: tp('app.trash.expiredActivity', expired.length, { days: formatNumber(TRASH_DAYS) }),
            })
          }
          setDrive(await store.loadDrive())
        } catch (err) {
          console.warn('[drive] trash expiry', err)
        } finally {
          if (alive) setBusy(null)
        }
      }
      if (!alive) return
      const sweptKey = `0gdrive:swept:${address.toLowerCase()}`
      let last = 0
      try {
        last = Number(localStorage.getItem(sweptKey) ?? 0)
      } catch {
        last = 0
      }
      if (Date.now() - last < DAY_MS) return
      try {
        const n = await store.sweepLeftovers()
        if (!alive) return
        try {
          localStorage.setItem(sweptKey, String(Date.now()))
        } catch {
          // ignore
        }
        if (n) {
          recordActivity({
            icon: 'check',
            text: tp('app.housekeeping.swept', n),
          })
        }
      } catch (err) {
        console.warn('[drive] leftover sweep', err)
      }
    }
    schedule()
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [drive, driveRef, storeRef, wallet?.address, readOnly, isQuiet, setBusy, setDrive, recordActivity, t, tp, formatNumber])

  const syncingRef = useRef(false)
  const unappliedRef = useRef(false)
  const driveOpen = loadedDrive !== null && !keyFileNudge
  useEffect(() => {
    if (!driveOpen) return
    const idle = () => isQuiet() && document.querySelector('.modal-backdrop') === null
    const check = async () => {
      const store = storeRef.current
      if (!store || syncingRef.current || document.visibilityState !== 'visible' || !idle()) return
      syncingRef.current = true
      try {
        const changed = await store.changedElsewhere()
        setCheckedAt(Date.now())
        if (!changed && !unappliedRef.current) return
        unappliedRef.current = true
        const next = await store.loadDrive()
        if (storeRef.current !== store || !idle()) return
        unappliedRef.current = false
        const before = driveRef.current
        setDrive(next)
        setCurrentPath((p) => followFolder(p, before, next))
        const ids = new Set([...next.folders.values(), next.trash].flatMap((f) => f?.files.map((r) => r.id) ?? []))
        pruneSelection(ids)
        recordActivity({ icon: 'sync', text: t('app.sync.syncedElsewhere') })
      } catch (err) {
        console.warn('[drive] background sync', err)
      } finally {
        syncingRef.current = false
      }
    }
    const timer = setInterval(() => void check(), BG_SYNC_MS)
    const onBack = () => document.visibilityState === 'visible' && void check()
    document.addEventListener('visibilitychange', onBack)
    window.addEventListener('focus', onBack)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onBack)
      window.removeEventListener('focus', onBack)
    }
  }, [driveOpen, storeRef, driveRef, isQuiet, setDrive, setCurrentPath, pruneSelection, recordActivity, t])

  const bootTerminal = isBootTerminal({
    reconnecting,
    hasWallet: wallet !== null,
    backupCheckError: backupCheckError !== null,
    otherWallet: otherWallet !== null,
    needSignIn,
    hasBackup,
    hasCard: card !== null,
    localKeyMatchesCard,
    driveReady: loadedDrive !== null,
    driveInitSettled,
    setupStandingReady: setupStanding !== undefined,
  })

  useEffect(() => {
    if (!bootSettled && bootTerminal) setBootSettled(true)
  }, [bootSettled, bootTerminal])

  const booting = !bootSettled && !bootTerminal

  return {
    booting,
    localKeyMatchesCard,
    wallet,
    reconnecting,
    connecting,
    connectError,
    checkedAt,
    masterKeyHex,
    hasBackup,
    backupCheckError,
    restoreBusy,
    restoreError,
    restorePassword,
    setRestorePassword,
    showPasswordRestore,
    setShowPasswordRestore,
    hasPassword,
    pwDialog,
    setPwDialog,
    pw1,
    setPw1,
    pw2,
    setPw2,
    pwError,
    unstableFor,
    setupPw1,
    setSetupPw1,
    setupPw2,
    setSetupPw2,
    keyFileNudge,
    setKeyFileNudge,
    readOnly,
    lostOpen,
    setLostOpen,
    emptied,
    lostAddress,
    setLostAddress,
    lostPassword,
    setLostPassword,
    lostBusy,
    lostError,
    setLostError,
    card,
    standing,
    storageSignIn,
    setStorageSignIn,
    needSignIn,
    otherWallet,
    setupStanding,
    accountBalance,
    setBalanceTick,
    reloadDrive,
    refreshStanding,
    checkBackup,
    onStorageSignIn,
    connect,
    switchAccount,
    disconnect,
    readSetupStanding,
    createDrive,
    createDriveWithPassword,
    restoreBySignature,
    restoreByPassword,
    openPasswordDialog,
    submitPassword,
    recoverWithoutWallet,
    emptyAccount,
    handleImportKey,
    downloadKeyBackup,
  }
}
