import type { CSSProperties } from 'react'

import { Sql } from '@/components/sql/code'
import { RichText } from '@/components/sql/rich-text'
import { Card } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { type Prose, type Rich, type TraceStep } from '@generated'

import { Note } from './note'

const inks = {
  A: { edge: 'border-s-sky', badge: 'bg-sky' },
  B: { edge: 'border-s-plum', badge: 'bg-plum' },
  C: { edge: 'border-s-crema', badge: 'bg-crema' },
}

/** Tone colors reserved solely for Postgres output in each step. */
const tones = { wait: 'text-crema', bad: 'text-cherry', good: 'text-leaf' }

const CLAUSE = /\s+(WHERE|RETURNING|ORDER BY|LIMIT|FOR UPDATE|FROM|SET (?=\w+ = )|AND|ADD COLUMN)\b/g

/** Inserts line breaks before major SQL clauses; trace SQL is recorded single-line, which overflows narrow columns. */
const wrapSql = (sql: string): string => sql.replace(CLAUSE, '\n$1')

/**
 * Chronological (top-to-bottom) trace of lock interactions across two or three sessions.
 * Uses one column per session when space permits; collapses to one column on phones, identifying each session by step letter and color.
 */
export function Trace({ id, title, steps, text }: { id: string; title: Rich; steps: TraceStep[]; text?: Prose }) {
  const sessions = [...new Set(steps.map((step) => step.who))].toSorted()

  return (
    <Card
      id={id}
      title={<RichText text={title} />}
      tools={<p className="me-3 text-caption leading-[1.65] whitespace-nowrap text-soft">{m.story_trace_recorded()}</p>}
      className="pb-inset [print-color-adjust:exact]"
      style={{ '--sessions': sessions.length } as CSSProperties}
    >
      {/* Visual-only column headers; screen readers announce the session name inside each step. */}
      <div
        aria-hidden
        className="mx-(--pad) mb-2 hidden gap-near font-hand text-hand-sm leading-hand @sessions:grid @sessions:grid-cols-[repeat(var(--sessions),minmax(0,1fr))]"
      >
        {sessions.map((name) => (
          <span key={name}>{m.story_trace_session({ name })}</span>
        ))}
      </div>
      <ol className="mx-(--pad) grid grid-cols-1 gap-near @sessions:grid-cols-[repeat(var(--sessions),minmax(0,1fr))]">
        {steps.map((step, i) => (
          <Step key={i} step={step} column={sessions.indexOf(step.who) + 1} />
        ))}
      </ol>
      {text && <Note text={text} className="mx-(--pad) mt-4" />}
    </Card>
  )
}

/** Single session statement and its Postgres response; a step without SQL shows the response the session was waiting for. */
function Step({ step: { who, sql, out, tone, note }, column }: { step: TraceStep; column: number }) {
  const pre = 'text-caption leading-[1.55] whitespace-pre-wrap wrap-anywhere'

  return (
    <li
      style={{ '--column': column } as CSSProperties}
      className={cn(
        'grid grid-cols-mark content-start gap-x-near gap-y-[0.3rem] rounded-lg border border-s-5 border-hair bg-well px-[0.8rem] pt-[0.6rem] pb-[0.7rem] text-ui @sessions:col-(--column)',
        inks[who].edge,
      )}
    >
      <span
        className={cn(
          'grid size-[1.6rem] place-content-center rounded-full text-caption font-bold text-card forced-colors:border',
          inks[who].badge,
        )}
      >
        <span aria-hidden>{who}</span>
        <span className="sr-only">{m.story_trace_session({ name: who })}</span>
      </span>
      <div className="grid gap-[0.3rem]">
        {sql ? (
          <pre className={cn(pre, 'pt-[0.17rem]')}>
            <Sql>{wrapSql(sql)}</Sql>
          </pre>
        ) : (
          <p className="text-soft italic">{m.story_trace_continues()}</p>
        )}
        {/* Omit output that merely echoes the statement (e.g., BEGIN, COMMIT). */}
        {out !== sql && (
          <pre
            className={cn(
              pre,
              'border-t border-dashed border-hair pt-[0.3rem]',
              tone ? ['font-semibold', tones[tone]] : 'text-soft',
            )}
          >
            {out}
          </pre>
        )}
        {note && (
          <p>
            <RichText text={note} />
          </p>
        )}
      </div>
    </li>
  )
}
