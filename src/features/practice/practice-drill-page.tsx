import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { type ReactNode, useState } from 'react'

import { RichText } from '@/components/sql/rich-text'
import { ButtonLink } from '@/components/ui/button'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { useDueToday } from '@/lib/progress/due'
import type * as Data from '@generated'

import { AllPractice } from './all-practice'

/** Practice page for re-solving a single drill; passes an `onSolved` callback to `children`. */
export function PracticeDrillPage({
  drill,
  episode,
  children,
}: {
  drill: Data.Drill
  episode: Data.EpisodeSummary
  children: (onSolved: () => void) => ReactNode
}) {
  const [isSolved, setSolved] = useState(false)

  return (
    <>
      <AllPractice />
      <h1 tabIndex={-1}>
        <ParaglideMessage message={m.practice_drill_title} markup={{ title: () => <RichText text={drill.title} /> }} />
      </h1>
      <p className="lead">
        <ParaglideMessage
          message={m.practice_drill_lead}
          inputs={{ n: episode.n }}
          markup={{
            link: ({ children: text }) => (
              <PageLink to="/episodes/$episodeId" params={{ episodeId: episode.id }}>
                {text}
              </PageLink>
            ),
            title: () => <RichText text={episode.title} />,
          }}
        />
      </p>
      {children(() => setSolved(true))}
      <div role="status">{isSolved && <NextReview besides={drill.id} />}</div>
    </>
  )
}

function NextReview({ besides }: { besides: string }) {
  const { questions, drills } = useDueToday()
  const nextDrill = drills.find((id) => id !== besides)

  if (questions.length > 0) {
    return (
      <ButtonLink to="/practice/questions" variant="primary" size="big" icon="next">
        {m.practice_next_review()}
      </ButtonLink>
    )
  }

  if (!nextDrill) return <p>{m.practice_nothing_else()}</p>

  return (
    <ButtonLink to="/practice/$drillId" params={{ drillId: nextDrill }} variant="primary" size="big" icon="next">
      {m.practice_next_review()}
    </ButtonLink>
  )
}
