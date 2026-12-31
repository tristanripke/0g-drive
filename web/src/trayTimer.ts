// Upload tray auto-dismiss timer and queue state classifier.
// Mirrors private/design/web/src/tray-timer.js: closes 4 s after every file succeeds,
// pauses and restarts the full 4 s when held by pointer, keyboard focus, hidden tab,
// or a covering phone sheet, and stays open on failure, cancellation, or manual toggle.

export const TRAY_CLOSE_AFTER_MS = 4000

export type UploadItemState = 'queued' | 'uploading' | 'sealing' | 'registering' | 'done' | 'error' | 'cancelled'

export interface UploadQueueSummary {
  total: number
  doneCount: number
  failedCount: number
  cancelledCount: number
  activeCount: number
  finished: boolean
  succeeded: boolean
}

export function classifyUploadQueue(items: readonly { state: UploadItemState }[]): UploadQueueSummary {
  const total = items.length
  let doneCount = 0
  let failedCount = 0
  let cancelledCount = 0
  for (const item of items) {
    if (item.state === 'done') doneCount++
    else if (item.state === 'error') failedCount++
    else if (item.state === 'cancelled') cancelledCount++
  }
  const activeCount = total - doneCount - failedCount - cancelledCount
  const finished = total > 0 && activeCount === 0
  const succeeded = finished && doneCount === total
  return { total, doneCount, failedCount, cancelledCount, activeCount, finished, succeeded }
}

type TimerHandle = ReturnType<typeof setTimeout>

export interface TrayTimerClock {
  delayMs?: number
  schedule?: (fn: () => void, ms: number) => TimerHandle
  cancel?: (handle: TimerHandle) => void
}

export class TrayTimer {
  private readonly onExpire: () => void
  private readonly delayMs: number
  private readonly scheduleFn: (fn: () => void, ms: number) => TimerHandle
  private readonly cancelFn: (handle: TimerHandle) => void
  private readonly holds = new Set<string>()
  private armed = false
  private timer: TimerHandle | null = null

  constructor(onExpire: () => void, clock: TrayTimerClock = {}) {
    this.onExpire = onExpire
    this.delayMs = clock.delayMs ?? TRAY_CLOSE_AFTER_MS
    this.scheduleFn = clock.schedule ?? ((fn, ms) => setTimeout(fn, ms))
    this.cancelFn = clock.cancel ?? ((id) => clearTimeout(id))
  }

  get running(): boolean {
    return this.timer !== null
  }

  get isArmed(): boolean {
    return this.armed
  }

  arm(armed: boolean): void {
    this.armed = armed
    this.restart()
  }

  hold(reason: string, on: boolean): void {
    if (this.holds.has(reason) === on) return
    if (on) this.holds.add(reason)
    else this.holds.delete(reason)
    this.restart()
  }

  restart(): void {
    if (this.timer !== null) {
      this.cancelFn(this.timer)
      this.timer = null
    }
    if (!this.armed || this.holds.size > 0) return
    this.timer = this.scheduleFn(() => {
      this.timer = null
      this.onExpire()
    }, this.delayMs)
  }

  dispose(): void {
    this.armed = false
    this.holds.clear()
    if (this.timer !== null) {
      this.cancelFn(this.timer)
      this.timer = null
    }
  }
}
