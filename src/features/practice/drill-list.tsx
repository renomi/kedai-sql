import { EpisodeNumber } from '@/components/sql/bean'
import { RichText } from '@/components/sql/rich-text'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { useGuide } from '@/lib/content'
import { MINUTE, useNow } from '@/lib/progress/due'
import { daysUntil } from '@/lib/progress/schedule'
import { useIsProgressLoaded } from '@/stores/loading'
import { useDrillReview } from '@/stores/progress'
import type { EpisodeSummary } from '@generated'

/** All guide drills with their episode number and next review timing. */
export function DrillList() {
  const { episodes } = useGuide()
  const isLoaded = useIsProgressLoaded()
  const now = useNow()

  return (
    <ul>
      {episodes.flatMap((episode) =>
        episode.drills.map((drill) => (
          <li key={drill.id}>
            <Row drill={drill} episode={episode.n} now={isLoaded ? now : null} />
          </li>
        )),
      )}
    </ul>
  )
}

type RowProps = {
  drill: EpisodeSummary['drills'][number]
  episode: number
  /** Current timestamp, or null until saved progress loads. */
  now: number | null
}

const Row = ({ drill: { id, title }, episode, now }: RowProps) => (
  <PageLink
    to="/practice/$drillId"
    params={{ drillId: id }}
    className="grid min-h-11 grid-cols-marks items-center gap-3 border-b border-dotted border-soft py-2 text-ink no-underline hover:bg-card hover:shadow-[-0.6rem_0_var(--card),0.6rem_0_var(--card)]"
  >
    <EpisodeNumber n={episode} />
    <span>
      <RichText text={title} />
    </span>
    {now !== null && <State id={id} now={now} />}
  </PageLink>
)

/**
 * Review status badge for a drill. Rendered only after saved progress loads so solved drills do not flash as "New".
 */
function State({ id, now }: { id: string; now: number }) {
  const review = useDrillReview(id)
  if (!review) return <Tag className="border-soft text-soft">{m.practice_new()}</Tag>
  if (review.due <= now) return <Tag className="border-bean font-bold text-bean">{m.practice_due()}</Tag>

  // `now` is floored to the start of the current minute, making a just-solved drill appear slightly over 1 day away;
  // adding a minute prevents rounding up to 2 days.
  const days = Math.max(1, daysUntil(review, now + MINUTE))

  return <Tag className="border-leaf text-leaf">{m.practice_back_in({ count: days })}</Tag>
}

const Tag = ({ className, children }: { className: string; children: string }) => (
  <span className={cn('rounded-2xl border-mid px-[0.6rem] py-[0.1rem] text-caption whitespace-nowrap', className)}>
    {children}
  </span>
)
