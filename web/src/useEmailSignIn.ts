// Shared email-code sign-in hook for 0G Storage accounts (used by StartFlow
// and StorageSignInForm).

import { useState } from 'react'
import { AccountServiceError } from '@0gdrive/core'
import { t, useI18n } from './i18n'
import { sendCode, signIn, type StorageSignIn } from './v2drive'

export function explainAuthError(err: unknown): string {
  if (err instanceof AccountServiceError) {
    if (err.code === 'bad_code') return t('auth.err.badCode')
    if (err.code === 'rate_limited' || err.code === 'locked_out') return t('auth.err.rateLimited')
    if (err.status === 400) return t('auth.err.badEmail')
    return t('auth.err.rejected', { code: err.code })
  }
  return t('auth.err.unreachable', { message: (err as Error).message })
}

export function useEmailSignIn({
  onSignedIn,
  lookingLabel,
}: {
  onSignedIn: (s: StorageSignIn) => Promise<void> | void
  lookingLabel?: string
}) {
  const { t: tr } = useI18n()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [resentNote, setResentNote] = useState(false)

  const emailValid = /^\S+@\S+\.\S+$/.test(email.trim())

  const send = async (target: string, isResend = false) => {
    setBusy(tr('auth.sending'))
    setError(null)
    setResentNote(false)
    try {
      await sendCode(target)
      setSentTo(target.trim())
      setCode('')
      if (isResend) setResentNote(true)
    } catch (err) {
      setError(explainAuthError(err))
    } finally {
      setBusy(null)
    }
  }

  const verify = async () => {
    if (!sentTo) return
    setBusy(tr('auth.signingIn'))
    setError(null)
    try {
      const s = await signIn(sentTo, code)
      setBusy(lookingLabel ?? tr('common.looking'))
      await onSignedIn(s)
    } catch (err) {
      setError(err instanceof AccountServiceError ? explainAuthError(err) : (err as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const resetToEmail = () => {
    setSentTo(null)
    setError(null)
    setResentNote(false)
  }

  return {
    email,
    setEmail,
    code,
    setCode,
    sentTo,
    busy,
    error,
    resentNote,
    emailValid,
    send,
    verify,
    resetToEmail,
  }
}
