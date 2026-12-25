import { useState } from 'react'

import { Bean } from '@/components/sql/bean'
import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { openIn } from '@/lib/progress/rules'
import { useStampNow, useStampRef } from '@/lib/progress/stamping'
import { useIsProgressLoaded } from '@/stores/loading'
import { useAnswers, useHasStamp, useSolvedDrills } from '@/stores/progress'
import type { EpisodeSummary } from '@generated'

const looks = {
  open: 'border-dashed border-soft bg-transparent text-soft',
  ready: 'border-leaf bg-leaf text-paper on:hover:bg-leaf on:active:bg-leaf',
  done: 'bg-crema-tint',
}

/** Episode stamp button and checklist of remaining questions or drills. Stamps are permanent once earned. */
export function StampButton({ episode }: { episode: EpisodeSummary }) {
  const isLoaded = useIsProgressLoaded()
  const isDone = useHasStamp(episode.id)
  const { questions, drills } = openIn({ questions: useAnswers(), drills: useSolvedDrills() }, episode)
  const stampNow = useStampNow()
  const stamp = useStampRef(episode.id)
  const [isNew, setNew] = useState(false)
  const isEverythingDone = questions.length + drills.length === 0
  const state = isDone ? 'done' : isLoaded && isEverythingDone ? 'ready' : 'open'

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Button
        size="big"
        aria-disabled={state !== 'ready'}
        aria-describedby="stamp-note"
        onClick={() => {
          if (state === 'ready') setNew(stampNow(episode))
        }}
        className={looks[state]}
      >
        <span ref={stamp}>
          <Bean
            empty={state !== 'done'}
            bodyClassName={cn(state === 'done' && 'fill-part')}
            creaseClassName={cn(state !== 'done' && 'stroke-[1.5] opacity-100')}
            className="size-[1.35rem]"
          />
        </span>
        <span>{state === 'done' ? m.progress_stamped() : m.progress_stamp()}</span>
      </Button>
      {/* Announce stamping via live region because screen readers ignore label changes on a focused button. */}
      <Status className="sr-only">{isNew && m.progress_stamped()}</Status>
      <p id="stamp-note" className="flex-[1_1_14rem] empty:hidden">
        {isLoaded && !(isDone && isEverythingDone) && (
          <Note isDone={isDone} episode={episode.id} questions={questions.length} drills={drills} />
        )}
      </p>
    </div>
  )
}

function Note({
  isDone,
  episode,
  questions,
  drills,
}: {
  isDone: boolean
  episode: string
  questions: number
  drills: string[]
}) {
  if (questions + drills.length === 0) return m.progress_ready()

  return (
    <>
      {isDone ? m.progress_still_open() : m.progress_still_to_do()}{' '}
      {questions > 0 && (
        <PageLink to="/episodes/$episodeId" params={{ episodeId: episode }} hash="questions">
          {m.progress_questions({ count: questions })}
        </PageLink>
      )}
      {questions > 0 && drills.length > 0 && ` ${m.progress_and()} `}
      {drills.length > 0 && (
        <PageLink to="/episodes/$episodeId" params={{ episodeId: episode }} hash={`drill-${drills[0]}`}>
          {m.progress_drills({ count: drills.length })}
        </PageLink>
      )}
    </>
  )
}
