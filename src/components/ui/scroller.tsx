import { type ComponentProps, useEffect, useRef, useState } from 'react'

import { cn } from '@/lib/cn'

/**
 * Overflow container that becomes a named, keyboard-focusable `region` only when its content actually scrolls, avoiding
 * unnecessary Tab stops when everything fits.
 */
export function Scroller({
  label,
  className,
  ...props
}: Omit<ComponentProps<'div'>, 'role' | 'ref'> & { label: string }) {
  const box = useRef<HTMLDivElement>(null)

  // Default to focusable during prerender before client layout measurements run.
  const [scrolls, setScrolls] = useState(true)

  useEffect(() => {
    const node = box.current
    if (!node) return

    const measure = () =>
      setScrolls(node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)

    const observer = new ResizeObserver(measure)
    observer.observe(node)
    for (const child of node.children) observer.observe(child)

    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={box}
      className={cn('scroller', className)}
      {...props}
      {...(scrolls && { role: 'region', 'aria-label': label, tabIndex: 0 })}
    />
  )
}
