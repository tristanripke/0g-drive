import { type CSSProperties, useEffect, useId, useState } from 'react'
import { useI18n } from './i18n'
import { Logo } from './Logo'

export const BOOT_STAGES = [
  ['quiet', 0],
  ['status', 350],
  ['stalled', 7000],
] as const

export type BootStage = (typeof BOOT_STAGES)[number][0]

export function stageAt(elapsed: number): BootStage {
  let current: BootStage = BOOT_STAGES[0][0]
  for (const [stage, at] of BOOT_STAGES) {
    if (elapsed >= at) current = stage
  }
  return current
}

export interface BootGateSnapshot {
  reconnecting: boolean
  hasWallet: boolean
  backupCheckError: boolean
  otherWallet: boolean
  needSignIn: boolean
  hasBackup: boolean | null
  hasCard: boolean
  localKeyMatchesCard: boolean
  driveReady: boolean
  driveInitSettled: boolean
  setupStandingReady: boolean
}

export function isBootTerminal(s: BootGateSnapshot): boolean {
  if (!s.hasWallet) return !s.reconnecting
  if (s.backupCheckError || s.otherWallet || s.needSignIn) return true
  if (s.hasBackup === true && s.hasCard) {
    if (!s.localKeyMatchesCard) return true
    return s.driveReady || s.driveInitSettled
  }
  if (s.hasBackup === false) {
    return s.setupStandingReady
  }
  return false
}

let bootOrigin: number | null = null

export function resetBootClock(): void {
  bootOrigin = null
}

export function BootSplash({ onStartOver }: { onStartOver: () => void }) {
  const { t } = useI18n()
  const titleId = useId()
  const [elapsed] = useState(() => {
    bootOrigin ??= performance.now()
    return Math.max(0, performance.now() - bootOrigin)
  })
  const [stage, setStage] = useState<BootStage>(() => stageAt(elapsed))

  useEffect(() => {
    const timers = BOOT_STAGES.filter(([, at]) => at > elapsed).map(([next, at]) =>
      setTimeout(() => setStage(next), at - elapsed)
    )
    return () => {
      for (const timer of timers) clearTimeout(timer)
    }
  }, [elapsed])

  return (
    <main
      className="boot-splash"
      data-boot-stage={stage}
      aria-labelledby={titleId}
      style={{ '--boot-elapsed': `${Math.round(elapsed)}ms` } as CSSProperties}
    >
      <h1 className="sr-only" id={titleId}>
        {t('boot.title')}
      </h1>
      <div className="boot-splash-logo" aria-hidden="true">
        <Logo className="logo-mark" />
        <span className="boot-splash-name">{t('boot.name')}</span>
      </div>
      <div className="boot-splash-foot">
        <p className="boot-splash-status" role="status" aria-live="polite">
          {stage === 'quiet' ? '' : t('boot.status')}
        </p>
        <button type="button" className="link boot-splash-escape" onClick={onStartOver}>
          {t('boot.startOver')}
        </button>
      </div>
    </main>
  )
}
