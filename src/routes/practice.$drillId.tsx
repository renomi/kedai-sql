import { createFileRoute, notFound } from '@tanstack/react-router'

import { TermsProvider } from '@/components/sql/rich-text'
import { Drill } from '@/features/drill'
import { PracticeDrillPage } from '@/features/practice'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { findEpisode, loadEpisode, loadGuide, useGuide } from '@/lib/content'
import { plain } from '@generated'

import { pageHead } from './-head'

export const Route = createFileRoute('/practice/$drillId')({
  loader: async ({ params }) => {
    const { episodes } = await loadGuide()
    const summary = episodes.find((e) => e.drills.some((d) => d.id === params.drillId))
    const episode = summary && (await loadEpisode(summary.id))
    const drill = episode?.blocks.filter((b) => b.t === 'drill').find((d) => d.id === params.drillId)
    if (!episode || !drill) throw notFound()

    return { drill, episode: episode.id, terms: episode.terms }
  },
  head: ({ loaderData, params }) =>
    loaderData
      ? pageHead({
          path: `/practice/${params.drillId}`,
          title: m.site_drill_title({ title: plain(loaderData.drill.title) }),
          description: m.site_practice_description(),
          index: false,
        })
      : {},
  component: PracticeDrill,
})

function PracticeDrill() {
  const { drill, episode, terms } = Route.useLoaderData()
  const summary = findEpisode(useGuide(), episode)

  return (
    <TermsProvider key={drill.id} terms={terms}>
      <Page>
        <PracticeDrillPage drill={drill} episode={summary}>
          {(onSolved) => <Drill block={drill} level={2} fresh onSolved={onSolved} />}
        </PracticeDrillPage>
      </Page>
    </TermsProvider>
  )
}
