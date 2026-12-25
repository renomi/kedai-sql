import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

import { TermsProvider } from '@/components/sql/rich-text'
import { HomePage, Welcome } from '@/features/home'
import { Walkthrough } from '@/features/walkthrough'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { loadHome } from '@/lib/content'

import { pageHead } from './-head'

export const Route = createFileRoute('/')({
  loader: loadHome,
  head: () => pageHead({ path: '/', description: m.site_description() }),
  component: Home,
})

function Home() {
  const home = Route.useLoaderData()
  const [isChoosing, setChoosing] = useState(false)

  return (
    <TermsProvider terms={home.terms}>
      <Page isWide>
        <HomePage
          home={home}
          walkthrough={<Walkthrough block={home.walkthrough} level={2} />}
          onChooseStart={() => setChoosing(true)}
        />
      </Page>
      <Welcome isOpen={isChoosing} onOpenChange={setChoosing} />
    </TermsProvider>
  )
}
