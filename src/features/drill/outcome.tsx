import type { ReactNode } from 'react'

import { DataTable } from '@/components/sql/data-table'
import { Feedback } from '@/components/sql/feedback'
import { Result } from '@/components/sql/result'
import { Paragraphs, RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import type { Difference, Verdict } from '@engine/types'
import type { Cell, Drill, RunResult } from '@generated'

import { SolvedBean } from './solved-stamp'
import { explain } from './verdict'

/** Outcome of the reader's most recent button action. */
export type OutcomeData =
  | { did: 'run'; result: RunResult }
  | { did: 'check'; verdict: Exclude<Verdict, { ok: true }> }
  | {
      did: 'solve'
      verdict: Extract<Verdict, { ok: true }>
      /** Days until the next review, or null when the solution was opened (always scheduled for tomorrow). */
      days: number | null
    }

/** Renders the text explanation for an outcome. */
export function OutcomeText({ of, drill }: { of: OutcomeData; drill: Drill }) {
  if (of.did === 'run') {
    const { statements } = of.result

    return (
      <Feedback>
        <p>
          {statements.length === 0
            ? m.drill_ran_nothing()
            : statements.some((s) => s.error)
              ? m.drill_ran_with_error()
              : m.drill_ran()}
        </p>
      </Feedback>
    )
  }

  const { title, text } = explain(of.verdict, drill.feedback)

  const paragraphs = text.map((rich, i) => (
    <p key={i}>
      <RichText text={rich} />
    </p>
  ))

  if (of.did === 'check') {
    return (
      <Feedback tone="wrong" title={title}>
        {paragraphs}
      </Feedback>
    )
  }

  return (
    <Feedback
      tone="right"
      title={
        <>
          <SolvedBean />
          {title}
        </>
      }
    >
      {paragraphs}
      <p>{of.days === null ? m.drill_comes_back_soon() : m.drill_comes_back({ count: of.days })}</p>
      <Paragraphs text={drill.debrief} />
    </Feedback>
  )
}

/** Renders the row tables for an outcome: missing rows, extra rows, and the reader's query result. */
export function OutcomeRows({ of }: { of: OutcomeData }) {
  if (of.did === 'run') return of.result.statements.length > 0 && <OwnResult result={of.result} />

  const { verdict } = of

  // Text feedback alone suffices for these verdicts.
  if (verdict.code === 'empty' || verdict.code === 'text-rule' || verdict.code === 'postgres-error') return null

  if (verdict.code !== 'mismatch') {
    return (
      <Titled title={m.drill_your_result()}>
        <OwnResult result={verdict.result} />
      </Titled>
    )
  }

  const { difference, dataset, result } = verdict

  return (
    <div className="grid grid-cols-1 gap-5">
      {difference.code === 'rows' && <RowDifference of={difference} />}
      {/* Omit the visible-dataset result when only the hidden dataset failed, since the visible output passed and
          showing it would be misleading. */}
      {dataset === 'visible' && (
        <Titled title={m.drill_your_result()}>
          <OwnResult result={result} />
        </Titled>
      )}
    </div>
  )
}

const OwnResult = ({ result }: { result: RunResult }) => <Result result={result} label={m.drill_your_result()} isNew />

const Titled = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="min-w-0">
    <p className="mb-2 text-body leading-label font-bold">{title}</p>
    {children}
  </div>
)

/** Sample of missing and extra rows, laid out side by side when space permits. */
function RowDifference({ of: { missing, extra, sample } }: { of: Extract<Difference, { code: 'rows' }> }) {
  const side = (title: string, rows: Cell[][], count: number) =>
    rows.length > 0 && (
      <Titled title={title}>
        <DataTable
          columns={sample.columns}
          rows={rows}
          label={title}
          types={false}
          foot={count > rows.length && m.ui_rows_cut({ count, shown: rows.length })}
        />
      </Titled>
    )

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(17rem,100%),1fr))] gap-[0.8rem]">
      {side(m.drill_missing_rows(), sample.missing, missing)}
      {side(m.drill_extra_rows(), sample.extra, extra)}
    </div>
  )
}
