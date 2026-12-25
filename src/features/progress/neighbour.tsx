import { RichText } from '@/components/sql/rich-text'
import { Icon } from '@/components/ui/icon'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import type { EpisodeSummary } from '@generated'

const arrow = 'mt-[0.15em] text-soft transition-[translate] duration-250 ease-settle'

/** Previous/next episode link with a directional arrow icon and screen-reader direction prefix. */
export function Neighbour({
  episode: { id, n, title },
  way,
  onClick,
}: {
  episode: EpisodeSummary
  way: 'back' | 'next'
  onClick?: () => void
}) {
  const isNext = way === 'next'

  return (
    <PageLink
      to="/episodes/$episodeId"
      params={{ episodeId: id }}
      rel={isNext ? 'next' : 'prev'}
      onClick={onClick}
      className={cn(
        'group flex min-h-11 items-start gap-2 py-2.5 leading-normal font-semibold text-ink no-underline max-sm:text-sm',
        isNext && 'ms-auto text-end',
      )}
    >
      {!isNext && <Icon name="back" className={cn(arrow, 'motion-safe:group-hover:-translate-x-0.75')} />}
      <span className="text-balance decoration-crema decoration-2 underline-offset-4 group-hover:underline">
        <span className="sr-only">{isNext ? m.progress_next({ n }) : m.progress_back({ n })} </span>
        <RichText text={title} />
      </span>
      {isNext && <Icon name="next" className={cn(arrow, 'motion-safe:group-hover:translate-x-0.75')} />}
    </PageLink>
  )
}
