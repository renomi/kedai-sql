import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

const tones = {
  plain: { box: 'border-soft/45', title: '' },
  right: { box: 'border-leaf/45', title: 'text-leaf' },
  wrong: { box: 'border-cherry/45', title: 'text-cherry' },
}

/** Response panel for a submitted answer, pairing a handwritten-style title with printed body copy. */
export const Feedback = ({
  tone = 'plain',
  title,
  children,
}: {
  tone?: keyof typeof tones
  title?: ReactNode
  children: ReactNode
}) => (
  <div
    className={cn(
      'mt-apart grid gap-close rounded-panel border-mid bg-well px-4 pt-3 pb-[0.8rem] wrap-anywhere *:settle-in',
      tones[tone].box,
    )}
  >
    {title && <p className={cn('font-hand text-2xl leading-hand', tones[tone].title)}>{title}</p>}
    {children}
  </div>
)
