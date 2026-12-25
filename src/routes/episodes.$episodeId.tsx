import { createFileRoute, notFound } from '@tanstack/react-router'
import { useEffect } from 'react'

import { TermsProvider } from '@/components/sql/rich-text'
import { EpisodeHead, TranslationNote } from '@/features/episode'
import { EpisodeFoot, StampCard } from '@/features/progress'
import { loadWalkthrough } from '@/features/walkthrough/on-demand'
import { Contents } from '@/layouts/contents'
import { Page } from '@/layouts/page'
import { findEpisode, loadEpisode, loadGuide, pad, useGuide } from '@/lib/content'
import { useIsProgressLoaded } from '@/stores/loading'
import { useProgressActions } from '@/stores/progress'
import { plain } from '@generated'

import { EpisodeBlock } from './-blocks'
import { pageHead } from './-head'

export const Route = createFileRoute('/episodes/$episodeId')({
  loader: async ({ params }) => {
    const [episode, guide] = await Promise.all([loadEpisode(params.episodeId), loadGuide()])
    if (!episode) throw notFound()
    if (episode.blocks.some((block) => block.t === 'walkthrough')) await loadWalkthrough()

    return {
      episode,
      title: plain(findEpisode(guide, episode.id).title),
      question: plain(findEpisode(guide, episode.id).question),
    }
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? pageHead({
          path: `/episodes/${params.episodeId}`,
          title: `EP ${pad(loaderData.episode.n)}: ${loaderData.title}`,
          description: loaderData.question,
        })
      : {},
  component: EpisodePage,
})

function EpisodePage() {
  const { episode } = Route.useLoaderData()
  const summary = findEpisode(useGuide(), episode.id)
  const sections = episode.blocks.filter((b) => b.t === 'heading')
  const firstSection = episode.blocks.findIndex((b) => b.t === 'heading')

  // Record the last-visited episode for the home page's “Continue” button.
  const isLoaded = useIsProgressLoaded()
  const { visit } = useProgressActions()

  useEffect(() => {
    if (isLoaded) visit(episode.id)
  }, [isLoaded, visit, episode.id])

  return (
    // Key by `episode.id` to reset per-episode UI state (such as open tabs) when navigating between episodes.
    <TermsProvider key={episode.id} terms={episode.terms}>
      <Page
        rail={
          <div data-part={summary.part}>
            <Contents sections={sections} />
            <StampCard />
          </div>
        }
      >
        <EpisodeHead summary={summary} goals={episode.goals} />
        <TranslationNote {...episode.untranslated} />
        {episode.blocks.map((block, i) => (
          <EpisodeBlock key={i} block={block} episode={episode.id} isBeforeSections={i < firstSection} />
        ))}
        <EpisodeFoot episode={summary} />
      </Page>
    </TermsProvider>
  )
}
