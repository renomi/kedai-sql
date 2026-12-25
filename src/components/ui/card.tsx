import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/cn'

/**
 * Card container with a title and optional trailing tools. `src/layouts/shell.css` adds extra spacing for `data-card`.
 */
export function Card({
  id,
  title,
  tools,
  className,
  level,
  headClassName,
  children,
  ...props
}: Omit<ComponentProps<'article'>, 'title' | 'id'> & {
  /** Names the card via `title-…` for `aria-labelledby`, so it must be unique on the page. */
  id: string
  title: ReactNode
  tools?: ReactNode
  /** Heading level; use `2` when no preceding heading exists. */
  level?: 2 | 3
  headClassName?: string
}) {
  return (
    <article
      data-card
      aria-labelledby={`title-${id}`}
      className={cn(
        '@container relative rounded-wobble border-mid border-sheet-line bg-card [--pad:1.15rem] max-sm:[--pad:0.8rem] forced-colors:border-2 print:break-inside-avoid print:pt-2',
        className,
      )}
      {...props}
    >
      <CardHead id={id} title={title} level={level} tools={tools} className={cn('px-(--pad) py-box', headClassName)} />
      {children}
    </article>
  )
}

/** Card title header, also shared by unframed blocks. */
export function CardHead({
  id,
  title,
  level = 3,
  tools,
  className,
}: {
  id: string
  title: ReactNode
  level?: 2 | 3
  tools?: ReactNode
  className?: string
}) {
  const Title = `h${level}` as const

  return (
    <header className={cn('flex min-h-14 items-center justify-between gap-3 max-tiny:flex-wrap', className)}>
      <Title id={`title-${id}`} className="text-title">
        {title}
      </Title>
      {tools && <Tools>{tools}</Tools>}
    </header>
  )
}

/**
 * Container for icon buttons; shifts them outward so the trailing icon aligns with the card content.
 */
export const Tools = ({ children }: { children: ReactNode }) => (
  <div className="-me-3 flex flex-none gap-[0.1rem] print:hidden">{children}</div>
)
