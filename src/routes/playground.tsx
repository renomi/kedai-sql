import { createFileRoute } from '@tanstack/react-router'

import { PlaygroundPage } from '@/features/playground'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { loadPlayground } from '@/lib/content'

import { pageHead } from './-head'

export const Route = createFileRoute('/playground')({
  loader: loadPlayground,
  head: () =>
    pageHead({ path: '/playground', title: m.site_playground(), description: m.site_playground_description() }),
  component: Playground,
})

function Playground() {
  const playground = Route.useLoaderData()

  return (
    <Page isWide>
      <PlaygroundPage playground={playground} />
    </Page>
  )
}
