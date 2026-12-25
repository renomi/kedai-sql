import { createFileRoute } from '@tanstack/react-router'

import { PracticePage } from '@/features/practice'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'

import { pageHead } from './-head'

export const Route = createFileRoute('/practice/')({
  head: () => pageHead({ path: '/practice', title: m.site_practice(), description: m.site_practice_description() }),
  component: () => (
    <Page>
      <PracticePage />
    </Page>
  ),
})
