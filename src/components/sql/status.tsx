import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { Bean } from './bean'

/** Animated rocking coffee bean shown while a query is running. */
export const WaitingBean = () => (
  <Bean className="me-1.5 inline-block size-[1.1em] align-[-0.2em] motion-safe:animate-rock" />
)

/** Live status region (`role="status"`) for query progress. Kept mounted when empty so screen readers announce updates. */
export const Status = ({
  isWaiting = false,
  className,
  children,
}: {
  isWaiting?: boolean
  className?: string
  children: ReactNode
}) => (
  <span role="status" className={cn('text-sm text-soft', className)}>
    {isWaiting && <WaitingBean />}
    {children}
  </span>
)
