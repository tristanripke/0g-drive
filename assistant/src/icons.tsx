// Inline SVG icons for the assistant UI (no external icon library needed).
const PATHS = {
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9H5z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  key: 'M14.5 9.5a4 4 0 1 1-1.2-2.8L21 14v3h-3v-2h-2v-2h-2',
  external: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
  trash: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v6M14 11v6',
  sparkles:
    'M11 3l1.8 4.6L17.4 9.4l-4.6 1.8L11 15.8l-1.8-4.6L4.6 9.4l4.6-1.8zM18.5 14.5l.8 2 2 .7-2 .8-.8 2-.7-2-2-.8 2-.7z',
  file: 'M14 3H6v18h12V7zM14 3v4h4',
  chevron: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 3.5l9 16H3zM12 10v4M12 17h.01',
  send: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  stop: 'M7 7h10v10H7z',
  back: 'M15 6l-6 6 6 6',
} as const

export type IconName = keyof typeof PATHS

export function Icon({
  name,
  className = 'ico',
  fill = false,
}: {
  name: IconName
  className?: string
  fill?: boolean
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}

export function MoreIcon({ className = 'ico' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  )
}
