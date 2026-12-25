import { m } from '@/i18n/paraglide/messages'
import { useGuide } from '@/lib/content'
import { useStampNow } from '@/lib/progress/stamping'
import type { EpisodeSummary } from '@generated'

import { Neighbour } from './neighbour'
import { StampButton } from './stamp/stamp-button'
import { StampCard } from './stamp/stamp-card'

/** Episode footer with the stamp button, stamp card, and previous/next episode links. */
export function EpisodeFoot({ episode }: { episode: EpisodeSummary }) {
  const { episodes } = useGuide()
  const stampNow = useStampNow()
  const at = episodes.findIndex((e) => e.id === episode.id)
  const back = episodes[at - 1]
  const next = episodes[at + 1]

  return (
    <footer data-part={episode.part} className="mt-14 grid gap-4 print:hidden">
      <StampButton episode={episode} />
      {/* Hidden when the wide layout places the stamp card in the right rail. */}
      <StampCard isWide className="rail:hidden" />
      {/* Stack links vertically when large font sizes or narrow viewports leave too little room for two columns. */}
      <nav
        aria-label={m.progress_neighbours()}
        className="flex justify-between gap-6 max-[18rem]:flex-col max-[18rem]:gap-2"
      >
        {back && <Neighbour episode={back} way="back" />}
        {/* Auto-stamp the current episode if all items are complete when advancing to the next episode. */}
        {next && <Neighbour episode={next} way="next" onClick={() => stampNow(episode)} />}
      </nav>
    </footer>
  )
}
