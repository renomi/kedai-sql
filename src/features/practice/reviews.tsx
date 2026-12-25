import { ButtonLink } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { useDueToday, useWaitingQuestionCount } from '@/lib/progress/due'

/** Links to today's due reviews and count of questions scheduled for later. */
export function Reviews() {
  const { questions, drills } = useDueToday()
  const [firstDrill] = drills

  // Surface upcoming questions so a reader who just missed one sees it is scheduled rather than missing.
  const waiting = useWaitingQuestionCount()

  return (
    <>
      {questions.length + drills.length > 0 && (
        <p className="flex flex-wrap gap-3">
          {questions.length > 0 && (
            <ButtonLink to="/practice/questions" variant="primary" size="big" icon="repeat">
              {m.practice_review_questions({ count: questions.length })}
            </ButtonLink>
          )}
          {firstDrill && (
            <ButtonLink
              to="/practice/$drillId"
              params={{ drillId: firstDrill }}
              variant="primary"
              size="big"
              icon="repeat"
            >
              {m.practice_review_drills({ count: drills.length })}
            </ButtonLink>
          )}
        </p>
      )}
      {waiting > 0 && <p>{m.practice_questions_waiting({ count: waiting })}</p>}
    </>
  )
}
