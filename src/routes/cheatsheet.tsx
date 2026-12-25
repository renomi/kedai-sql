import { createFileRoute } from '@tanstack/react-router'

import { TermsProvider } from '@/components/sql/rich-text'
import { CheatSheetPage } from '@/features/cheatsheet'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { loadCheatSheet } from '@/lib/content'

import { pageHead } from './-head'

export const Route = createFileRoute('/cheatsheet')({
  loader: loadCheatSheet,
  head: () =>
    pageHead({ path: '/cheatsheet', title: m.site_cheatsheet(), description: m.site_cheatsheet_description() }),
  component: CheatSheet,
})

function CheatSheet() {
  const sheet = Route.useLoaderData()

  return (
    <TermsProvider terms={sheet.terms}>
      <Page className="max-w-272">
        <CheatSheetPage sheet={sheet} />
      </Page>
    </TermsProvider>
  )
}
