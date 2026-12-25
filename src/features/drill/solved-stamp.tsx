import { type RefObject, useEffect, useRef } from 'react'

import { Bean } from '@/components/sql/bean'
import { m } from '@/i18n/paraglide/messages'
import { slam } from '@/lib/sound'

/** Drops the stamp in sync with its sound when `isNew` is true. */
function useSlam<T extends HTMLElement>(isNew: boolean): RefObject<T | null> {
  const stamp = useRef<T>(null)

  useEffect(() => {
    if (isNew) slam(stamp.current)
  }, [isNew])

  return stamp
}

/**
 * Solved-drill stamp overlapping the top edge of the card. Sits fully inside the card when printed so a page break
 * cannot split it; animates in when `isNew` is true.
 */
export function SolvedStamp({ isNew }: { isNew: boolean }) {
  return (
    <p
      ref={useSlam(isNew)}
      className="absolute top-[-0.9rem] right-28 z-1 flex -rotate-6 items-center gap-close rounded-stamp border-3 border-double border-leaf bg-card px-inset-sm py-[0.4rem] font-hand text-hand-sm leading-none text-leaf max-sm:top-[-1.2rem] max-sm:right-15 print:top-3"
    >
      <Bean bodyClassName="fill-leaf" />
      {m.drill_solved()}
    </p>
  )
}

/**
 * Compact stamp next to the reply on small screens, where the editor and buttons often push the main stamp above the
 * viewport.
 */
export const SolvedBean = () => (
  <span ref={useSlam(true)} className="me-1.5 inline-block align-[-0.2em] sm:hidden">
    <Bean bodyClassName="fill-leaf" />
  </span>
)
