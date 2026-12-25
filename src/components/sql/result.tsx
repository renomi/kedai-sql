import { type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react'

import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import type { StatementResult } from '@engine/types'
import type { RunResult } from '@generated'

import { DataTable } from './data-table'
import { PlanText } from './plan-text'

const tagOf = (s: StatementResult): string => `${s.command}${s.count === null ? '' : ` ${s.count}`}`
const isPlan = (s: StatementResult): boolean => s.columns?.length === 1 && s.columns[0]?.name === 'QUERY PLAN'

/** Output segment. Rowless statements (e.g., `BEGIN`, `COMMIT`) are grouped onto one tag line to reduce visual noise. */
type Part = { tags: string[] } | { statement: StatementResult }

function parts(statements: StatementResult[]): Part[] {
  const out: Part[] = []

  const quiet = (tag: string) => {
    const last = out.at(-1)
    if (last && 'tags' in last) last.tags.push(tag)
    else out.push({ tags: [tag] })
  }

  for (const statement of statements) {
    const { error, columns, command, notices } = statement
    const hasOutput = error !== undefined || columns !== null
    if (!error && (!columns || (command !== 'SELECT' && !isPlan(statement)))) quiet(tagOf(statement))
    if (hasOutput || notices.length > 0) out.push({ statement })
  }

  return out
}

/**
 * Briefly flashes the result container on replacement so re-running a query with identical rows still gives visual
 * feedback. Kept subtle and short for readers running queries every few seconds.
 */
function useBlink(result: RunResult): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null)
  const seen = useRef(result)

  // `useLayoutEffect` prevents painting the new rows before the fade starts, avoiding a double flash.
  useLayoutEffect(() => {
    if (seen.current === result) return

    seen.current = result
    box.current?.animate({ opacity: [0.4, 1] }, { duration: 150, easing: 'ease-out' })
  }, [result])

  return box
}

/** Renders all statement outputs, command tags, notices, and errors from a script run. */
export function Result({
  result,
  label = m.ui_result(),
  types = true,
  isNew = false,
}: {
  result: RunResult
  /** Accessible name applied to result tables for screen readers. */
  label?: string
  /** Show each column's Postgres type beneath its name. */
  types?: boolean
  /** Animates a top-down roll-out when the reader explicitly triggers a fresh run. */
  isNew?: boolean
}) {
  const box = useBlink(result)

  if (result.statements.length === 0) return <p className="text-soft">{m.ui_nothing_to_run()}</p>

  return (
    <div ref={box} className={cn('grid grid-cols-1 gap-near', isNew && 'motion-safe:animate-roll')}>
      {parts(result.statements).map((part, i) =>
        'tags' in part ? (
          <p key={i} className="flex flex-wrap gap-x-1 gap-y-1.5 text-sm">
            {part.tags.map((tag, j) => (
              <code key={j} className="text-caption whitespace-nowrap">
                {tag}
              </code>
            ))}
          </p>
        ) : (
          <Statement key={i} of={part.statement} label={label} types={types} />
        ),
      )}
    </div>
  )
}

function Statement({ of: s, label, types }: { of: StatementResult; label: string; types: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-near">
      <Output of={s} label={label} types={types} />
      {s.notices.map((notice, i) => (
        <p key={i} className="text-sm text-crema">
          {notice}
        </p>
      ))}
    </div>
  )
}

function Output({ of: s, label, types }: { of: StatementResult; label: string; types: boolean }): ReactNode {
  if (s.error) return <Failure of={s.error} />
  if (!s.columns) return null

  if (isPlan(s)) {
    return (
      <Scroller
        label={m.ui_query_plan()}
        className="@container max-h-104 overflow-y-auto border-mid border-line bg-well"
      >
        <PlanText lines={s.rows.map((r) => r[0] ?? '')} />
      </Scroller>
    )
  }

  if (s.rows.length === 0 && s.command !== 'SELECT') return <p className="text-soft">{m.ui_no_rows()}</p>

  const total = s.count ?? s.rows.length

  const foot =
    total > s.rows.length ? m.ui_rows_cut({ count: total, shown: s.rows.length }) : m.ui_rows({ count: total })

  return <DataTable columns={s.columns} rows={s.rows} label={label} types={types} foot={foot} />
}

/** Query error banner; Postgres error strings are always rendered untranslated in English. */
const Failure = ({ of: { message, line, detail, hint } }: { of: NonNullable<StatementResult['error']> }) => (
  <div className="rounded-panel border-mid border-cherry/45 bg-well px-4 py-box font-mono text-sm/[1.55] wrap-anywhere [&_strong]:text-cherry [&>p+p]:mt-1">
    <p>
      <strong>{line ? m.ui_error_at({ line }) : m.ui_error()}</strong> <span lang="en">{message}</span>
    </p>
    {detail && (
      <p>
        <strong>{m.ui_error_detail()}</strong> <span lang="en">{detail}</span>
      </p>
    )}
    {hint && (
      <p>
        <strong>{m.ui_error_hint()}</strong> <span lang="en">{hint}</span>
      </p>
    )}
  </div>
)

/** One-sentence run summary for the status line and screen readers. */
export function summary({ statements, ms }: RunResult): string {
  const failed = statements.filter((s) => s.error).length
  const last = statements.findLast((s) => s.columns)

  const what =
    failed > 0 ? m.ui_errors({ count: failed }) : last ? m.ui_rows({ count: last.count ?? 0 }) : m.ui_finished()

  return m.ui_ran_in({ what, ms: ms < 1 ? Math.round(ms * 10) / 10 : Math.round(ms) })
}
