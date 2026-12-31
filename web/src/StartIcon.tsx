// Start-screen hero emblem ("into the cloud").

import { useId } from 'react'

const CLOUD = 'M14 34A7 7 0 0 1 13.4 20.03 11 11 0 0 1 34.6 17.2 8.5 8.5 0 0 1 34 34Z'

export function StartIcon({ className = 'start-icon' }: { className?: string }) {
  const uid = useId()
  const gradId = `${uid}-grad`
  const tailId = `${uid}-tail`
  const stroke = `url(#${gradId})`
  const fill = `url(#${gradId})`

  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1="8" y1="5" x2="40" y2="43">
          <stop offset="0" stopColor="var(--start-icon-g1)" />
          <stop offset="1" stopColor="var(--start-icon-g2)" />
        </linearGradient>
        <linearGradient id={tailId} gradientUnits="userSpaceOnUse" x1="0" y1="31" x2="0" y2="45">
          <stop offset="0" stopColor="var(--start-icon-g2)" />
          <stop offset="1" stopColor="var(--start-icon-g2)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={CLOUD} fill={fill} fillOpacity="0.16" />
      <path d={CLOUD} stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 32.7V35.3" stroke="var(--start-icon-knock)" strokeWidth="6.5" strokeLinecap="butt" />
      <g className="m-rise">
        <path d="M24 32.5V45" stroke={`url(#${tailId})`} strokeWidth="2.4" strokeLinecap="round" />
        <path
          d="M24 33V18.5M18.6 23.9 24 18.5l5.4 5.4"
          stroke={stroke}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}
