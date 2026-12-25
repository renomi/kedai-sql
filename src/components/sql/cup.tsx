import './cup.css'

import { type CSSProperties, useId } from 'react'

import { cn } from '@/lib/cn'

const BODY = 'M10 26h50v20a20 20 0 01-20 20H30a20 20 0 01-20-20z'

/** Coffee cup graphic filled from `0` to `1` via `full`. Set `isLive` to animate the pour. */
export function Cup({ full, isLive, className }: { full: number; isLive: boolean; className?: string }) {
  const clip = useId()

  return (
    <svg
      viewBox="0 0 84 76"
      aria-hidden
      focusable={false}
      style={{ '--full': full } as CSSProperties}
      className={cn('cup', isLive && 'is-pouring', className)}
    >
      <clipPath id={clip}>
        <path d={BODY} />
      </clipPath>
      <path className="cup-body" d={BODY} />
      <g clipPath={`url(#${clip})`}>
        <rect className="cup-coffee" x={10} y={31} width={50} height={35} />
      </g>
      <path d={`${BODY}M60 32h5a9 9 0 010 18h-6M6 73h58`} />
      {full > 0 && (
        <g className="cup-steam">
          <path pathLength={1} d="M26 19c-4-5 4-8 0-14" />
          <path pathLength={1} d="M36 19c-4-5 4-8 0-14" />
          <path pathLength={1} d="M46 19c-4-5 4-8 0-14" />
        </g>
      )}
    </svg>
  )
}
