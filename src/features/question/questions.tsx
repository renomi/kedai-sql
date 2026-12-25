import { type ReactNode, useState } from 'react'

import { m } from '@/i18n/paraglide/messages'
import { cue } from '@/lib/sound'
import { useIsProgressLoaded } from '@/stores/loading'
import { getProgressSnapshot, useProgressActions } from '@/stores/progress'

import { AskedQuestion } from './asked-question'
import { type Asked, askAgain, begin, beginAgain, dotOf, goOn, keyOfAsked, markAnswer } from './round'
import { RoundEnd } from './round-end'
import { Track } from './track'

type RoundProps = {
  items: Asked[]
  /** Shuffle question order on each visit. */
  mix?: boolean
  /** Custom heading shown when all questions are answered on the first try. */
  perfect?: ReactNode
  /** Re-ask all questions regardless of saved progress (used on the practice page). */
  review?: boolean
  /** Compact action buttons beside the progress track (e.g., sound toggle). */
  tools?: ReactNode
  /** Called when the last question has been answered. */
  onEnd?: () => void
}

/** Interactive question round that requires a correct answer to advance, offering hints and explanations on misses. */
export function Questions(props: RoundProps) {
  const isLoaded = useIsProgressLoaded()

  return (
    <section
      id="questions"
      data-card
      aria-label={m.question_section()}
      className="@container rounded-wobble border-2 border-line bg-card px-(--pad) pt-inset pb-[1.3rem] shadow-drop [--pad:1.15rem] max-sm:[--pad:0.8rem] print:break-inside-avoid print:shadow-none"
    >
      {/* Prerendered HTML starts on the first question; changing `key` re-initializes the round once saved answers load. */}
      <RoundOfQuestions key={String(isLoaded)} {...props} isLoaded={isLoaded} />
    </section>
  )
}

function RoundOfQuestions({
  items,
  mix,
  perfect,
  review = false,
  tools,
  onEnd,
  isLoaded,
}: RoundProps & { isLoaded: boolean }) {
  const { answer, miss } = useProgressActions()

  const [round, setRound] = useState(() => {
    // Wait for `isLoaded` even if the store already holds saved answers so hydration matches prerendered HTML.
    if (!isLoaded) return begin(items)

    return review ? beginAgain(items, mix) : begin(items, getProgressSnapshot().questions, mix)
  })

  const { order, right, missed, now, turn } = round

  const pick = (asked: Asked, isRight: boolean) => {
    const key = keyOfAsked(asked)
    cue(isRight ? 'right' : 'wrong')
    if (isRight) answer(key)
    else miss(key)

    setRound(markAnswer(round, key, isRight))
  }

  const next = () => {
    const after = goOn(round)
    setRound(after)
    if (after.now) return
    if (missed.length === 0) cue('bell')

    onEnd?.()
  }

  return (
    <>
      {/* Allow the tool button's larger hit area to overhang on three sides so its icon aligns with the track. */}
      <div className="-mt-2.5 mb-2 flex min-h-10 items-center gap-2.5 print:hidden">
        <Track dots={order.map((asked) => dotOf(round, asked))} />
        {tools && <div className="-me-2.5 flex [&_button]:text-soft">{tools}</div>}
      </div>
      {now ? (
        <AskedQuestion
          key={turn}
          asked={now.asked}
          options={now.options}
          number={order.indexOf(now.asked) + 1}
          total={order.length}
          isReview={review}
          isLast={right.length === order.length}
          takesFocus={turn > 0}
          onPick={(isRight) => pick(now.asked, isRight)}
          onNext={next}
          onAskAgain={() => setRound(askAgain(round))}
        />
      ) : (
        <RoundEnd
          total={order.length}
          late={missed.length}
          isLive={turn > 0}
          isReview={review}
          perfect={perfect}
          onRepeat={() => setRound(beginAgain(items, mix, turn + 1))}
        />
      )}
    </>
  )
}
