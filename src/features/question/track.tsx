import { cn } from '@/lib/cn'

import type { dotOf } from './round'

const looks: Record<ReturnType<typeof dotOf>, string> = {
  open: 'bg-hair forced-colors:bg-gray-text',
  now: 'bg-bean forced-colors:bg-highlight',
  right: 'bg-leaf forced-colors:bg-canvas-text',
  late: 'bg-leaf-tint bg-[repeating-linear-gradient(115deg,var(--leaf)_0_0.3rem,transparent_0.3rem_0.5rem)]',
}

/** Visual progress track with one dot per question; hidden from screen readers since the question counter announces position. */
export const Track = ({ dots }: { dots: ReturnType<typeof dotOf>[] }) => (
  <div aria-hidden className="flex flex-1 gap-[0.35rem] forced-color-adjust-none">
    {dots.map((dot, i) => (
      <i key={i} className={cn('h-[0.4rem] flex-1 rounded-full transition-colors duration-300', looks[dot])} />
    ))}
  </div>
)
