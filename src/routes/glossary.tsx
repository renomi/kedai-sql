import { createFileRoute } from '@tanstack/react-router'

import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { loadGlossary } from '@/lib/content'

import { GlossaryPage } from './-glossary'
import { pageHead } from './-head'

export const Route = createFileRoute('/glossary')({
  loader: loadGlossary,
  head: () => pageHead({ path: '/glossary', title: m.site_glossary(), description: m.site_glossary_description() }),
  component: Glossary,
})

function Glossary() {
  const glossary = Route.useLoaderData()

  return (
    <Page>
      <GlossaryPage glossary={glossary} />
    </Page>
  )
}
