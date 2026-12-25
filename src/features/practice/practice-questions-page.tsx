import { type ReactNode, Suspense, use, useState } from 'react'

import { TermsProvider } from '@/components/sql/rich-text'
import { Status } from '@/components/sql/status'
import { ButtonLink } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { loadEpisode } from '@/lib/content'
import { useDueToday, useNow } from '@/lib/progress/due'
import { useIsProgressLoaded } from '@/stores/loading'
import type { Question, Terms } from '@generated'

import { AllPractice } from './all-practice'

type Due = ReturnType<typeof useDueToday>['questions']
type Ask = (items: { episode: string; question: Question }[], onEnd: () => void) => ReactNode

/** Review page for missed questions due today; `children` renders the session once episode data loads. */
export function PracticeQuestionsPage({ children }: { children: Ask }) {
  const isLoaded = useIsProgressLoaded()
  const isReady = useNow() !== null && isLoaded
  const { questions } = useDueToday()

  return (
    <>
      <AllPractice />
      <h1 tabIndex={-1}>{m.practice_questions_title()}</h1>
      {isReady && <Session due={questions}>{children}</Session>}
    </>
  )
}

/**
 * Snapshots the questions due at mount so answering one correctly removes its due state without dropping it mid-round.
 */
function Session({ due: dueNow, children }: { due: Due; children: Ask }) {
  const [due] = useState(dueNow)
  const [loading] = useState(() => load(due))
  if (due.length === 0) return <p className="lead">{m.practice_no_questions()}</p>

  return (
    <>
      <p className="lead">{m.practice_questions_lead()}</p>
      {/* Questions usually resolve immediately; React holds a revealed fallback for 300 ms (`FALLBACK_THROTTLE_MS` in
          `react-dom`) to prevent flicker, so delay the loading text until after that window. */}
      <Suspense
        fallback={
          <Status isWaiting className="animate-appear [animation-delay:300ms]">
            {m.practice_questions_loading()}
          </Status>
        }
      >
        <Asked loading={loading}>{children}</Asked>
      </Suspense>
    </>
  )
}

/** Hydrates due question objects from their episode modules, since saved progress stores only IDs. */
async function load(due: Due) {
  const ids = [...new Set(due.map((d) => d.episode))]
  const episodes = (await Promise.all(ids.map(loadEpisode))).flatMap((e) => e ?? [])

  const items = due.flatMap(({ episode, question: id }) => {
    const blocks = episodes.find((e) => e.id === episode)?.blocks ?? []
    const question = blocks.flatMap((b) => (b.t === 'questions' ? b.items : [])).find((q) => q.id === id)

    return question ? [{ episode, question }] : []
  })

  return { items, terms: Object.assign({}, ...episodes.map((e) => e.terms)) as Terms }
}

function Asked({ loading, children }: { loading: ReturnType<typeof load>; children: Ask }) {
  const { items, terms } = use(loading)
  const [isDone, setDone] = useState(false)

  return (
    <TermsProvider terms={terms}>
      {children(items, () => setDone(true))}
      <div role="status">{isDone && <DrillsNext />}</div>
    </TermsProvider>
  )
}

function DrillsNext() {
  const { drills } = useDueToday()
  const [first] = drills
  if (!first) return <p>{m.practice_nothing_else()}</p>

  return (
    <ButtonLink to="/practice/$drillId" params={{ drillId: first }} variant="primary" size="big" icon="next">
      {m.practice_drills_to_review({ count: drills.length })}
    </ButtonLink>
  )
}
