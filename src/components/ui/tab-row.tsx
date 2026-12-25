import { Tabs } from '@base-ui/react/tabs'
import { type ComponentProps, useEffect, useRef } from 'react'

import { cn } from '@/lib/cn'
import { isCalm } from '@/lib/motion'

/**
 * Scrollable card tab list that centers the active tab horizontally when items overflow on narrow screens.
 */
export function TabRow({ current, className, ...props }: { current: number } & ComponentProps<typeof Tabs.List>) {
  const list = useRef<HTMLDivElement>(null)

  // Scroll only the row, never the page.
  useEffect(() => {
    const row = list.current
    const tab = row?.querySelectorAll<HTMLElement>('[role="tab"]')[current]
    if (!row || !tab) return

    const middle = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2
    row.scrollTo({ left: middle, behavior: isCalm() ? 'instant' : 'smooth' })
  }, [current])

  return (
    <Tabs.List
      ref={list}
      activateOnFocus
      // Firefox makes scroll containers tabbable; the tabs themselves suffice.
      tabIndex={-1}
      className={cn(
        'fade-edges flex gap-[0.3rem] overflow-x-auto border-b-mid border-sheet-line px-(--pad) pt-[0.15rem] scrollbar-thin',
        className,
      )}
      {...props}
    />
  )
}

export const tabClass =
  'min-h-10 flex-none rounded-[0.6rem_0.5rem_0_0] border-mid border-b-0 border-transparent px-[0.85rem] pt-[0.35rem] pb-[calc(0.35rem+3px)] text-ui font-semibold whitespace-nowrap text-soft transition-colors hover:bg-well hover:text-ink focus-visible:-outline-offset-4 data-active:border-sheet-line data-active:bg-crema-tint data-active:text-ink pointer-coarse:min-h-11 forced-colors:data-active:border-highlight'
