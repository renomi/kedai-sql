import './shell.css'

import type { ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { Colophon } from './colophon'

const column =
  'sticky top-(--top) hidden h-[calc(100dvh-var(--top))] overflow-y-auto overscroll-contain px-4 pt-6 pb-12 scrollbar-thin print:hidden'

/**
 * Main page column with optional `rail` (a third column shown only on wide screens; keep its contents duplicated
 * elsewhere for narrower viewports).
 */
export const Page = ({
  rail,
  isWide = false,
  className,
  children,
}: {
  rail?: ReactNode
  isWide?: boolean
  className?: string
  children: ReactNode
}) => (
  <>
    <div className="flex min-w-0 flex-col">
      <main id="content" className="flex-1 px-[clamp(1rem,4vw,2.5rem)] pt-[clamp(1.5rem,4vw,3rem)] pb-20">
        <div className={cn('page', isWide && 'page-wide', className)}>{children}</div>
      </main>
      <Colophon />
    </div>
    {rail && <div className={cn(column, 'has-rail rail:block')}>{rail}</div>}
  </>
)

/** Primary shell grid below the header: page content alongside the episodes sidebar on wide viewports. */
export const Frame = ({ side, children }: { side: ReactNode; children: ReactNode }) => (
  <div className="mx-auto grid w-full max-w-360 flex-1 grid-cols-1 lg:grid-cols-[17.5rem_minmax(0,1fr)] rail:has-[>.has-rail]:grid-cols-[17.5rem_minmax(0,52rem)_minmax(16rem,1fr)] print:block">
    <aside data-scroll-container="episodes" className={cn(column, 'border-e-2 border-dashed border-hair lg:block')}>
      {side}
    </aside>
    {children}
  </div>
)
