import { useRef, useState } from 'react'

import { CopyButton } from '@/components/sql/copy-button'
import { Feedback } from '@/components/sql/feedback'
import { Paragraphs, RichText } from '@/components/sql/rich-text'
import { RunButton, SqlEditor } from '@/components/sql/sql-editor'
import { WaitingBean } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { CardHead } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { postgres } from '@/lib/postgres'
import { cue } from '@/lib/sound'
import { useIsTarget } from '@/lib/use-is-target'
import { useJob } from '@/lib/use-job'
import { useDraftActions, useDrillDraft } from '@/stores/drafts'
import { useDrillReview, useProgressActions } from '@/stores/progress'
import { type Drill as DrillBlock, plain } from '@generated'

import { Hints, Solution } from './help'
import { type OutcomeData, OutcomeRows, OutcomeText } from './outcome'
import { SolvedStamp } from './solved-stamp'

/**
 * SQL drill graded against query results.
 * `fresh` omits any saved draft and solved stamp so prior answers do not appear during a review.
 */
export function Drill({
  block,
  level,
  fresh = false,
  onSolved,
}: {
  block: DrillBlock
  level?: 2 | 3
  fresh?: boolean
  onSolved?: () => void
}) {
  const { id, title, spec, starter, hints } = block
  const address = `drill-${id}`
  const isTarget = useIsTarget(address)
  const wasSolved = useDrillReview(id) !== undefined && !fresh
  const saved = useDrillDraft(id)
  const draft = fresh ? undefined : saved
  const { solve } = useProgressActions()
  const { finishDrill, typeInDrill } = useDraftActions()

  /**
   * Reader's in-session SQL, or undefined before editing. Retained so solving the drill can delete the saved draft
   * without clearing the editor.
   */
  const [typed, setTyped] = useState<string>()
  const [hintCount, setHintCount] = useState(0)
  const [hasPeeked, setPeeked] = useState(false)
  const [outcome, setOutcome] = useState<OutcomeData>()

  /** Incremented on each outcome so identical repeated verdicts still render as a fresh reply. */
  const [replies, setReplies] = useState(0)

  /** Solve count in the current session, used to re-trigger the stamp animation on each solve. */
  const [times, setTimes] = useState(0)
  const editor = useRef<HTMLTextAreaElement>(null)
  const job = useJob()
  const sql = typed ?? draft ?? starter

  const type = (next: string) => {
    setTyped(next)
    if (!fresh) typeInDrill(id, next, starter)
  }

  /**
   * Runs an async task and clears the status on success, leaving only failures in status since the outcome carries the
   * result.
   */
  const work = async <T,>(task: () => Promise<T>, label?: string): Promise<T | undefined> => {
    if (job.isBusy) return undefined

    const value = await job.start(task, label)
    if (value) job.setStatus('')

    return value
  }

  const reply = (next: OutcomeData) => {
    setOutcome(next)
    setReplies((n) => n + 1)
  }

  const check = async () => {
    const verdict = await work(() => postgres.grade(spec, sql), m.drill_checking())
    if (!verdict) return

    if (!verdict.ok) {
      cue('wrong')

      return reply({ did: 'check', verdict })
    }

    cue('solved')
    const days = solve(id, hasPeeked)
    setTyped((now) => now ?? sql)
    finishDrill(id, sql)
    setTimes((n) => n + 1)
    reply({ did: 'solve', verdict, days: hasPeeked ? null : days })
    onSolved?.()
  }

  const run = async () => {
    const result = await work(() => postgres.run('drill', sql, { fresh: true, setup: spec.setup }))
    if (!result) return

    cue(result.statements.some((s) => s.error !== undefined) ? 'error' : 'query')
    reply({ did: 'run', result })
  }

  const startOver = () => {
    job.cancel()
    job.setStatus('')
    setOutcome(undefined)
    type(starter)
    editor.current?.focus()
  }

  const hasFailed = !job.isSlow && job.status !== ''

  return (
    <article
      id={address}
      data-card
      aria-labelledby={`title-${address}`}
      className={cn(
        '@container relative scroll-mt-22 rounded-wobble border-2 border-line bg-card pb-inset shadow-drop transition-colors duration-300 [--pad:1.15rem] max-sm:[--pad:0.8rem] print:break-inside-avoid print:shadow-none',
        isTarget && 'bg-[color-mix(in_oklab,var(--crema-tint)_40%,var(--card))]',
      )}
    >
      {/* Ticket-styled header with the title on a tear-off stub. */}
      <CardHead
        id={address}
        title={
          <>
            <span className="mb-0.5 block font-sans text-sm leading-label font-bold text-bean">{m.drill_kicker()}</span>{' '}
            <RichText text={title} />
          </>
        }
        level={level}
        tools={<CopyButton what={m.drill_your_sql()} text={sql} />}
        className="rounded-[1rem_0.6rem_0_0/0.6rem_1rem_0_0] border-b-2 border-dashed border-line bg-crema-tint px-(--pad) py-box"
      />
      {(wasSolved || times > 0) && <SolvedStamp key={times} isNew={times > 0} />}
      <div className="px-(--pad) pt-4">
        <div className="grid gap-2 [&_:is(ul,ol)]:ps-[1.4em] [&_ol]:list-decimal [&_ul]:list-disc">
          <Paragraphs text={block.prompt} />
        </div>
        <SqlEditor
          ref={editor}
          value={sql}
          onChange={type}
          onRun={() => void check()}
          label={m.drill_editor({ title: plain(title) })}
          className="mt-apart"
        />
        <div className="mt-apart flex flex-wrap items-center gap-2 *:aria-disabled:opacity-60 *:aria-disabled:delay-200 print:hidden">
          <RunButton isBusy={job.isBusy} icon="check" onRun={() => void check()}>
            {m.drill_check()}
          </RunButton>
          <Button icon="play" aria-disabled={job.isBusy} onClick={() => void run()}>
            {m.ui_run()}
          </Button>
          <Button
            variant="quiet"
            icon="bulb"
            className="max-sm:border-hair"
            disabled={hintCount === hints.length}
            onClick={() => setHintCount(hintCount + 1)}
          >
            {m.drill_hint()}
          </Button>
          <Button
            variant="quiet"
            icon="table"
            className="max-sm:border-hair"
            disabled={hasPeeked}
            onClick={() => setPeeked(true)}
          >
            {m.drill_solution()}
          </Button>
          <Button variant="quiet" icon="reset" className="max-sm:border-hair" onClick={startOver}>
            {m.drill_start_over()}
          </Button>
        </div>
        <Hints hints={hints.slice(0, hintCount)} />
        {hasPeeked && <Solution sql={spec.solution} />}
        <div role="status">
          {/* Keep the previous reply visible until a new one arrives or the reader has to wait, avoiding layout jump on
              every check. */}
          {job.isSlow ? (
            <Feedback key="busy">
              <p>
                <WaitingBean />
                {job.status}
              </p>
            </Feedback>
          ) : hasFailed ? (
            <Feedback key="failed" tone="wrong">
              <p>{job.status}</p>
            </Feedback>
          ) : (
            outcome && <OutcomeText key={replies} of={outcome} drill={block} />
          )}
        </div>
        {outcome && !hasFailed && (
          <div className="mt-apart empty:hidden">
            <OutcomeRows of={outcome} />
          </div>
        )}
      </div>
    </article>
  )
}
