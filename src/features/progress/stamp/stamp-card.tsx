import { useState } from 'react'

import { NumberedBean } from '@/components/sql/bean'
import { Cup } from '@/components/sql/cup'
import { ANYWHERE_ON_PAGE, PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { pad, useGuide } from '@/lib/content'
import { useStampRef } from '@/lib/progress/stamping'
import { useIsProgressLoaded } from '@/stores/loading'
import { useHasStamp, useStampCount } from '@/stores/progress'
import { useLastStamped } from '@/stores/ui'
import { type EpisodeSummary, plain } from '@generated'

import { YearButton } from '../year-button/year-button'

/**
 * Stamp card displaying a slot for every episode. Use `isWide` in the episode footer to expand to a three-row grid.
 */
export function StampCard({ isWide = false, className }: { isWide?: boolean; className?: string }) {
  const { episodes } = useGuide()
  const isLoaded = useIsProgressLoaded()
  const done = useStampCount(episodes.map((e) => e.id))
  const lastStamped = useLastStamped()
  const [stampedBefore] = useState(lastStamped)

  return (
    <section
      aria-label={m.progress_card()}
      className={cn('overflow-clip rounded-[0.8rem] border-mid border-line bg-card', className)}
    >
      <p className="flex items-baseline justify-between border-b-2 border-dashed border-line bg-crema-tint px-inset-sm py-box font-hand text-hand-md leading-none">
        {m.progress_card()}
        {/* Defer the stamp count until saved progress loads to avoid flashing "0 stamps" for returning readers. */}
        {isLoaded && (
          <span className="font-sans text-caption leading-normal font-semibold">
            {m.progress_count({ done, total: episodes.length })}
          </span>
        )}
      </p>
      <ul
        className={cn(
          'grid grid-cols-5 gap-[0.35rem] p-inset-sm',
          isWide && 'sm:grid-cols-[repeat(7,minmax(0,3.25rem))] sm:justify-between',
        )}
      >
        {episodes.map((episode) => (
          <li key={episode.id} data-part={episode.part}>
            <Place episode={episode} />
          </li>
        ))}
      </ul>
      {done === episodes.length && <Coffee isLive={lastStamped !== stampedBefore} />}
      {isLoaded && done > 0 && <YearButton className="px-inset-sm pb-inset-sm" />}
    </section>
  )
}

/**
 * Reward shown when all stamps are collected. With `isLive`, delays text and coffee fill by 0.4s to sync with the
 * stamp sound's bell.
 */
const Coffee = ({ isLive }: { isLive: boolean }) => (
  <div
    className={cn(
      'flex items-center gap-5 px-inset-sm pb-inset-sm [--wait:0.4s]',
      isLive && 'motion-safe:animate-appear motion-safe:[animation-delay:var(--wait)]',
    )}
  >
    <p className="font-hand text-hand-md leading-hand whitespace-pre-line text-balance">{m.progress_full()}</p>
    <Cup full={1} isLive={isLive} className="w-14 flex-none" />
  </div>
)

function Place({ episode: { id, n, title } }: { episode: EpisodeSummary }) {
  const isDone = useHasStamp(id)
  const stamp = useStampRef(id)
  const name = { number: pad(n), title: plain(title) }

  return (
    <PageLink
      to="/episodes/$episodeId"
      params={{ episodeId: id }}
      activeOptions={ANYWHERE_ON_PAGE}
      aria-label={isDone ? m.progress_episode_done(name) : m.progress_episode(name)}
      className={cn(
        'grid aspect-square place-content-center rounded-full border-mid border-hair font-mono text-caption leading-none font-semibold text-soft no-underline transition-colors hover:border-line hover:text-ink current:text-ink current:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ink)] forced-colors:current:border-4',
        isDone && 'border-part bg-[color-mix(in_oklab,var(--part)_12%,var(--card))]',
      )}
    >
      {isDone ? (
        <span ref={stamp}>
          <NumberedBean n={pad(n)} tilt={((n * 47) % 70) - 25} className="[&_svg]:w-[92%]" />
        </span>
      ) : (
        pad(n)
      )}
    </PageLink>
  )
}
