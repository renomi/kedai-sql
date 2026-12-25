import { EpisodeNumber, RoastScale } from '@/components/sql/bean'
import { RichText } from '@/components/sql/rich-text'
import { PageLink } from '@/components/ui/page-link'
import { findEpisode, useGuide } from '@/lib/content'
import { useHasStamp } from '@/stores/progress'
import type { EpisodeSummary } from '@generated'

/** Full episode index styled as a counter menu with a double border and dot leaders between each title and its roast cost. */
export function Menu() {
  const guide = useGuide()

  return (
    <div className="@container">
      <div className="gap-12 rounded-[0.35rem] border-mid border-line bg-card px-[clamp(1.15rem,4vw,2.25rem)] py-8 @split:columns-2 outline-1 -outline-offset-8 outline-sheet-line outline-solid">
        {guide.parts.map((part) => (
          <section key={part.id} data-part={part.id} className="break-inside-avoid not-first:mt-[1.6rem]">
            <h3 className="mb-[0.15rem] text-part">
              <RichText text={part.title} />
            </h3>
            <ol>
              {part.episodes.map((id) => (
                <Dish key={id} episode={findEpisode(guide, id)} />
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  )
}

function Dish({ episode }: { episode: EpisodeSummary }) {
  const isDone = useHasStamp(episode.id)

  return (
    <li>
      <PageLink
        to="/episodes/$episodeId"
        params={{ episodeId: episode.id }}
        className="group mx-[-0.6rem] grid grid-cols-mark gap-x-[0.7rem] rounded-lg px-[0.6rem] py-2 leading-label text-ink no-underline transition-colors duration-100 hover:bg-well"
      >
        <EpisodeNumber n={episode.n} done={isDone} className="h-[1.4875rem]" />
        <span>
          <span className="grid grid-cols-mark-end items-end gap-close">
            <strong className="menu-dots group-hover:after:border-part">
              <RichText text={episode.title} />
            </strong>
            <RoastScale roast={episode.roast} nameless className="gap-0 pb-[0.15rem]" />
          </span>
          <span className="block text-ui text-soft">
            <RichText text={episode.question} />
          </span>
        </span>
      </PageLink>
    </li>
  )
}
