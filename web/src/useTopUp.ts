// Shared 0G Pay top-up hook (D50, D53): validates amounts, reads account
// balance, opens Stripe checkout, and polls until paid.

import { useEffect, useRef, useState } from 'react'
import { AccountServiceError } from '@0gdrive/core'
import { formatCurrency, t, useI18n } from './i18n'
import { accountBalance, balanceWords, startTopUp, topUpPaid, type StorageSignIn } from './v2drive'

/** what a top-up may be, in dollars (0G Pay's bounds) */
const MIN_USD = 0.5
const MAX_USD = 10_000
/** how often a top-up and then the account are read while waiting */
const POLL_MS = 3000
/** how long the drive waits on one top-up before it stops asking */
const WAIT_MS = 30 * 60_000
/** a balance Pay hasn't been read for yet: asked again this often, this many times */
const BALANCE_RETRY_MS = 3000
const BALANCE_TRIES = 5

/** The typed amount in whole cents, or why it can't be paid. Accepts dot or comma decimal marks. */
export function parseAmount(text: string): number | string {
  const s = text.trim().replace(/^\$/, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return t('funds.amountInvalid')
  const cents = Math.round(Number(s) * 100)
  if (cents < MIN_USD * 100) return t('funds.amountMin', { min: formatCurrency(MIN_USD) })
  if (cents > MAX_USD * 100) return t('funds.amountMax', { max: formatCurrency(MAX_USD) })
  return cents
}

/** A top-up refused, in words. */
export function explainTopUpError(err: unknown): string {
  if (err instanceof AccountServiceError) {
    if (err.code === 'topup_below_minimum' || err.code === 'topup_above_maximum') {
      return t('funds.err.limits', { code: err.code })
    }
    if (err.code === 'pay_conflict') return t('funds.err.conflict')
    if (err.code === 'pay_unavailable') return t('funds.err.unavailable')
    if (err.code === 'account_closing') return t('funds.err.closing')
    if (err.status === 403) return t('funds.err.ownerOnly')
    return t('auth.err.rejected', { code: err.code })
  }
  return t('auth.err.unreachable', { message: (err as Error).message })
}

function assertHttpsCheckoutUrl(raw: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new Error(t('funds.err.unavailable'))
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(t('funds.err.unavailable'))
  }
  return parsed.toString()
}

export type TopUpStep =
  | { kind: 'idle' }
  | { kind: 'opening' }
  | { kind: 'waiting'; id: string; url: string; since: number }
  | { kind: 'paid' }

export function useTopUp({
  signIn,
  funded,
  onSignedIn,
  onPaid,
  log,
}: {
  signIn: StorageSignIn | null
  /** the account serves: nothing to wait for */
  funded: boolean
  onSignedIn: (s: StorageSignIn | null) => void
  /** read the account's standing again */
  onPaid: () => void
  log: (msg: string) => void
}) {
  const { t: tr } = useI18n()
  const [amount, setAmount] = useState('5')
  const [step, setStep] = useState<TopUpStep>({ kind: 'idle' })
  const [error, setError] = useState<string | null>(null)
  /** the balance in words; null: reading; undefined: not shown (not signed in, or it couldn't be read) */
  const [balance, setBalance] = useState<{ amount: string; detail: string | null } | null | undefined>(undefined)

  const onPaidRef = useRef(onPaid)
  onPaidRef.current = onPaid
  const onSignedInRef = useRef(onSignedIn)
  onSignedInRef.current = onSignedIn
  const logRef = useRef(log)
  logRef.current = log

  const parsed = parseAmount(amount)
  const paid = step.kind === 'paid'

  // signed in: the balance, asked again while Pay hasn't been read, and once a top-up is paid
  useEffect(() => {
    if (!signIn) {
      setBalance(undefined)
      return
    }
    const refreshState = funded || paid
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = async (tries: number) => {
      setBalance((b) => b ?? null)
      try {
        const words = balanceWords(await accountBalance(signIn))
        if (stop) return
        if (words || tries <= 1) {
          setBalance(words ?? undefined)
          return
        }
        timer = setTimeout(() => void read(tries - 1), BALANCE_RETRY_MS)
      } catch (err) {
        if (stop) return
        if (err instanceof AccountServiceError && err.status === 401) onSignedInRef.current(null)
        setBalance(undefined)
      }
    }
    void read(refreshState ? BALANCE_TRIES : BALANCE_TRIES)
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [signIn, funded, paid])

  // waiting: read the top-up until paid; paid: read the account until it serves
  // Chained setTimeout prevents overlapping polls when a network call is slow.
  useEffect(() => {
    if (step.kind !== 'waiting' && step.kind !== 'paid') return
    if (step.kind === 'paid' && funded) return
    let stop = false
    let timer: ReturnType<typeof setTimeout> | undefined

    const schedule = () => {
      if (stop) return
      timer = setTimeout(() => void poll(), POLL_MS)
    }

    const poll = async () => {
      if (stop) return
      if (document.visibilityState !== 'visible') {
        schedule()
        return
      }
      if (step.kind === 'paid') {
        onPaidRef.current()
        schedule()
        return
      }
      if (!signIn) {
        schedule()
        return
      }
      if (Date.now() - step.since > WAIT_MS) {
        setStep({ kind: 'idle' })
        setError(tr('funds.paymentNotReceived'))
        return
      }
      try {
        const done = await topUpPaid(signIn, step.id)
        if (stop) return
        if (done) {
          logRef.current(tr('funds.paymentReceivedLog'))
          setStep({ kind: 'paid' })
          onPaidRef.current()
          return
        }
      } catch (err) {
        if (stop) return
        // the sign-in ended: sign in again, then the waiting goes on
        if (err instanceof AccountServiceError && err.status === 401) {
          onSignedInRef.current(null)
        }
      }
      schedule()
    }

    schedule()
    return () => {
      stop = true
      clearTimeout(timer)
    }
  }, [step, funded, signIn, tr])

  // funded once paid: back to the start, for another top-up
  useEffect(() => {
    if (funded && step.kind === 'paid') setStep({ kind: 'idle' })
  }, [funded, step.kind])

  const pay = async () => {
    if (!signIn || typeof parsed !== 'number') return
    setError(null)
    setStep({ kind: 'opening' })
    // the tab first, while the click still counts (a popup blocker lets it through); Stripe's page once known
    const tab = window.open('', '_blank')
    try {
      const { id, url: rawUrl } = await startTopUp(signIn, parsed)
      const url = assertHttpsCheckoutUrl(rawUrl)
      if (tab) {
        tab.opener = null
        tab.location.href = url
      }
      setStep({ kind: 'waiting', id, url, since: Date.now() })
    } catch (err) {
      tab?.close()
      if (err instanceof AccountServiceError && err.status === 401) onSignedInRef.current(null)
      setError(explainTopUpError(err))
      setStep({ kind: 'idle' })
    }
  }

  return {
    amount,
    setAmount,
    parsed,
    step,
    setStep,
    error,
    balance,
    pay,
  }
}
