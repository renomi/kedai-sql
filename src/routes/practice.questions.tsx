import { createFileRoute } from '@tanstack/react-router'

import { PracticeQuestionsPage } from '@/features/practice'
import { Questions } from '@/features/question'
import { SoundButton } from '@/features/settings'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'

import { pageHead } from './-head'

export const Route = createFileRoute('/practice/questions')({
  head: () =>
    pageHead({
      path: '/practice/questions',
      title: m.site_questions_title(),
      description: m.site_practice_description(),
      index: false,
    }),
  component: () => (
    <Page>
      <PracticeQuestionsPage>
        {(items, onEnd) => <Questions items={items} review onEnd={onEnd} tools={<SoundButton />} />}
      </PracticeQuestionsPage>
    </Page>
  ),
})
