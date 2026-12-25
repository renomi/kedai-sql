import './episode-head.css'

import type { CSSProperties } from 'react'

import { RoastScale } from '@/components/sql/bean'
import { RichText } from '@/components/sql/rich-text'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import { findPart, pad, useGuide } from '@/lib/content'
import type { Episode, EpisodeSummary } from '@generated'

/** Episode header showing its number, title, guiding question, and learning goals. */
export function EpisodeHead({ summary, goals }: { summary: EpisodeSummary; goals: Episode['goals'] }) {
  const { n, title, question, roast, part } = summary
  const partTitle = findPart(useGuide(), part).title

  return (
    <>
      <header data-part={part} className="grid items-center gap-x-6 gap-y-5 min-[32rem]:grid-cols-mark">
        <p
          className="ring-stain"
          data-roast={roast}
          style={{ '--turn': `${(n * 67) % 360}deg` } as CSSProperties}
          aria-hidden
        >
          <span className="font-sans text-caption leading-none font-bold tracking-[0.08em] text-soft">EP</span>
          {pad(n)}
        </p>
        <div>
          <p className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm leading-label font-bold text-part">
            <span className="sr-only">{m.episode_number({ n })}</span>
            <span>
              <RichText text={partTitle} />
            </span>
            <RoastScale roast={roast} />
          </p>
          <h1 tabIndex={-1}>
            <RichText text={title} />
          </h1>
          <p className="mt-2.5 text-[1.1875rem] text-balance text-soft">
            <RichText text={question} />
          </p>
        </div>
      </header>
      <ul aria-label={m.episode_goals()} className="flex flex-wrap gap-x-6 gap-y-1.5 text-ui">
        {goals.map((goal, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <Icon name="check" className="size-4 text-leaf" />
            <span>
              <RichText text={goal} />
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
