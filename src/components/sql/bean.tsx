import type { CSSProperties, Ref } from 'react'

import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { pad } from '@/lib/content'
import type { Roast } from '@generated'

const BODY = 'M12 2.5c4.7 0 7.5 4.2 7.5 9.5s-2.8 9.5-7.5 9.5S4.5 17.3 4.5 12 7.3 2.5 12 2.5z'
const CREASE = 'M13.5 3.5c-3.5 3-3.8 5.5-1.7 8.5s1.8 5.7-1.5 8.5'

/** Coffee bean icon (the guide's mark). `empty` renders an outline in the text color. */
export const Bean = ({
  empty = false,
  bodyClassName,
  creaseClassName,
  className,
}: {
  empty?: boolean
  bodyClassName?: string
  creaseClassName?: string
  className?: string
}) => (
  <svg viewBox="0 0 24 24" aria-hidden focusable={false} className={cn('size-[1.15em] flex-none', className)}>
    <path
      d={BODY}
      strokeWidth={1.5}
      className={cn(empty ? 'fill-none stroke-current' : 'fill-bean forced-colors:fill-canvas-text', bodyClassName)}
    />
    <path
      d={CREASE}
      fill="none"
      strokeWidth={empty ? 1.2 : 2}
      strokeLinecap="round"
      className={cn(
        empty ? 'stroke-current opacity-60' : 'stroke-(--crease) forced-colors:stroke-canvas',
        creaseClassName,
      )}
    />
  </svg>
)

/**
 * Stamped episode number on a rotated bean. The crease is clipped to the ends to keep the digits legible; `tilt` adds
 * rotation and a rough edge to mimic a hand stamp.
 */
export const NumberedBean = ({ n, tilt, className }: { n: string; tilt?: number; className?: string }) => (
  <span
    className={cn(
      // `isolate` keeps the number beneath sticky headings as the list scrolls.
      'isolate grid place-items-center text-card *:[grid-area:1/1]',
      // In forced-colors mode, prevent the browser from drawing a box behind the number in the same color as the text.
      'forced-colors:text-canvas forced-colors:forced-color-adjust-none',
      className,
    )}
  >
    <svg
      viewBox="2 4 20 16"
      aria-hidden
      focusable={false}
      style={tilt === undefined ? undefined : ({ rotate: `${tilt}deg`, filter: 'url(#wobbly)' } as CSSProperties)}
      className="h-auto w-full"
    >
      <g transform="rotate(90 12 12)">
        <path d={BODY} className="fill-part forced-colors:fill-canvas-text" />
        {tilt !== undefined && (
          <path
            d={CREASE}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.2}
            strokeDasharray=".23 .54"
          />
        )}
      </g>
    </svg>
    <b className="z-1 font-mono text-caption leading-none font-bold">{n}</b>
  </span>
)

/** Episode number in a list; keeps digit alignment fixed when the episode receives its stamp. */
export const EpisodeNumber = ({
  n,
  done = false,
  ref,
  className,
}: {
  n: number
  done?: boolean
  ref?: Ref<HTMLSpanElement>
  className?: string
}) => {
  const label = pad(n)

  return (
    <span
      ref={ref}
      className={cn(
        'inline-flex min-w-6 items-center font-mono text-caption leading-normal font-semibold text-soft',
        className,
      )}
    >
      {done ? (
        <>
          <span className="sr-only">{m.ui_done()} </span>
          <NumberedBean n={label} className="mx-[-0.2625rem] w-6" />
        </>
      ) : (
        label
      )}
    </span>
  )
}

const ROASTS: Roast[] = ['light', 'medium', 'dark', 'espresso']

const roastName: Record<Roast, () => string> = {
  light: m.ui_roast_light,
  medium: m.ui_roast_medium,
  dark: m.ui_roast_dark,
  espresso: m.ui_roast_espresso,
}

/** Episode difficulty indicator rendered as one to four beans. */
export const RoastScale = ({
  roast,
  nameless = false,
  className,
}: {
  roast: Roast
  nameless?: boolean
  className?: string
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-[0.1rem] font-sans text-sm leading-snug font-normal whitespace-nowrap text-soft',
      className,
    )}
  >
    {ROASTS.map((level, i) => (
      <Bean key={level} empty={i > ROASTS.indexOf(roast)} />
    ))}
    <span className={nameless ? 'sr-only' : 'ms-1.5'}>{roastName[roast]()}</span>
  </span>
)
