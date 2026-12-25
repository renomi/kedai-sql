import { cn } from '@/lib/cn'
import type { Who } from '@generated'

/** Maps each character to a coffee-gear icon so the reader identifies the speaker at a glance. */
const GEAR: Record<Who, { path: string; tint: string }> = {
  // A mug.
  rafi: {
    path: 'M10 17h20v13a6 6 0 01-6 6h-8a6 6 0 01-6-6zM30 20h3.5a4 4 0 010 8H30M16 12c0-2 2-2 2-4M23 12c0-2 2-2 2-4',
    tint: 'fill-leaf-tint',
  },
  // A moka pot.
  maya: { path: 'M15 8h12l-2 12 4 16H13l4-16zM21 5v3M14 20h14M27 10l6-1v13', tint: 'fill-crema-tint' },
  // A V60 dripper.
  ayu: {
    path: 'M9 9h25l-8 13h-9zM14 22h15M16 26h11l3 7a3 3 0 01-3 3H16a3 3 0 01-3-3zM21.5 13v5',
    tint: 'fill-cherry-tint',
  },
  // A French press.
  bima: { path: 'M12 14h17v22H12zM29 18h4v12h-4M20.5 5v18M12 23h17M10 14h21M18 5h5', tint: 'fill-sky-tint' },
  // A bag of beans.
  tari: {
    path: 'M12 10h19l2 26H10zM12 10l2-4h15l2 4M21.5 17c-6 3-6 10 0 13 6-3 6-10 0-13zM21.5 17c-2 4 2 8 0 13',
    tint: 'fill-[light-dark(oklch(90.2%_0.034_77),oklch(35.4%_0.031_60))]',
  },
  // Boiling kettle for the pager that sends alarms.
  pager: {
    path: 'M11 18h19l3 18H8zM11 24l-6-5M16 18c0-6 9-6 9 0M20.5 13V11M13 8c0-2 2-2 2-4M20.5 7c0-2 2-2 2-4M28 8c0-2 2-2 2-4',
    tint: 'fill-[light-dark(oklch(90.3%_0.028_315),oklch(31.5%_0.036_316))]',
  },
}

export const Avatar = ({ who }: { who: Who }) => (
  <svg
    viewBox="0 0 42 42"
    aria-hidden
    focusable={false}
    className="size-13 flex-none stroke-ink [print-color-adjust:exact]"
  >
    <circle cx={21} cy={21} r={20} strokeWidth={1.5} className={cn(GEAR[who].tint, 'forced-colors:fill-canvas')} />
    <path
      d={GEAR[who].path}
      transform="translate(5.5 5.5) scale(.73)"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)
