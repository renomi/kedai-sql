import { useParams } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

import { EpisodeNumber } from '@/components/sql/bean'
import { RichText } from '@/components/sql/rich-text'
import { ANYWHERE_ON_PAGE, PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { findEpisode, useGuide } from '@/lib/content'
import { useStampRef } from '@/lib/progress/stamping'
import { useHasStamp } from '@/stores/progress'
import type { EpisodeSummary } from '@generated'

/** Navigation list of all episodes grouped by part of the year; shared by the sidebar and drawer. */
export function EpisodeList() {
  const guide = useGuide()
  const list = useRef<HTMLElement>(null)
  const { episodeId } = useParams({ strict: false })

  // Scroll the episode container (not the window) to keep the current episode visible.
  useEffect(() => {
    const current = list.current?.querySelector('[aria-current]')
    const scroller = list.current?.closest('[data-scroll-container="episodes"]')
    if (!current || !scroller) return

    const now = current.getBoundingClientRect()
    const box = scroller.getBoundingClientRect()
    if (now.top < box.top + 60 || now.bottom > box.bottom) scroller.scrollTop += now.top - box.top - box.height / 3
  }, [episodeId])

  return (
    <nav ref={list} aria-label={m.shell_episodes()} className="grid gap-6">
      {guide.parts.map((part) => (
        <div key={part.id} data-part={part.id}>
          {/* Part title uses the larger handwritten display style shared across section headings. */}
          <p className="mb-1.5 px-3 font-hand text-hand-sm leading-tight text-part">
            <RichText text={part.title} />
          </p>
          <ol>
            {part.episodes.map((id) => (
              <Row key={id} episode={findEpisode(guide, id)} />
            ))}
          </ol>
        </div>
      ))}
    </nav>
  )
}

function Row({ episode }: { episode: EpisodeSummary }) {
  const isDone = useHasStamp(episode.id)

  // Advancing to the next episode earns a stamp while leaving the page that holds the stamp card; this list stays mounted.
  const stamp = useStampRef(episode.id)

  return (
    <li>
      {/* Avoid bolding the active episode title so wider glyphs don't wrap onto an extra line and shift the list. */}
      <PageLink
        to="/episodes/$episodeId"
        params={{ episodeId: episode.id }}
        activeOptions={ANYWHERE_ON_PAGE}
        className="group flex gap-2.5 rounded-[0.25rem_0.5rem_0.5rem_0.25rem] py-[0.42rem] ps-3 pe-[0.45rem] text-ui leading-label text-ink no-underline transition-colors hover:bg-well current:bg-crema-tint current:shadow-[inset_4px_0_0_var(--part)] forced-colors:current:border-s-4 forced-colors:current:ps-2"
      >
        <EpisodeNumber ref={stamp} n={episode.n} done={isDone} className="h-5.25 pt-[0.1rem] group-current:text-ink" />
        <span>
          <RichText text={episode.title} />
        </span>
      </PageLink>
    </li>
  )
}
