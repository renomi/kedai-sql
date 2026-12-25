import './plan.css'

import { type PointerEvent, useEffect, useRef, useState } from 'react'

import { SqlBlock } from '@/components/sql/code'
import { CopyButton } from '@/components/sql/copy-button'
import { Pin, PlanText } from '@/components/sql/plan-text'
import { RichText } from '@/components/sql/rich-text'
import { Card } from '@/components/ui/card'
import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { cn } from '@/lib/cn'
import { isCalm } from '@/lib/motion'
import { plain, type Prose, type Rich } from '@generated'

import { Note } from '../note'

type PlanNote = {
  line: number
  text: Rich
}

/** The name of a step in a plan, without its numbers. */
const nameOf = (line: string) =>
  line
    .trim()
    .replace(/^->\s*/, '')
    .replace(/ {2}\(.*/, '')

/** Displays a Postgres query plan with numbered notes explaining key lines in reading order. */
export function Plan({
  id,
  title,
  sql,
  lines,
  notes,
  text,
}: {
  id: string
  title: Rich
  sql: string
  lines: string[]
  notes: PlanNote[]
  text?: Prose
}) {
  const plan = useRef<HTMLDivElement>(null)

  // Index of the active note (via pointer hover, focus, or hovering its plan line).
  const [note, setNote] = useState<number | null>(null)
  const [isFromPlan, setFromPlan] = useState(false)
  const pins = new Map(notes.map(({ line }, i) => [line, i + 1]))
  const marked = notes.map(({ line }) => line).toSorted((a, b) => a - b)

  // Touch doesn't leave a note the way a mouse pointer does, so the next pointerdown anywhere restores the full plan.
  useEffect(() => {
    if (note === null) return

    const forget = () => setNote(null)
    addEventListener('pointerdown', forget)

    return () => removeEventListener('pointerdown', forget)
  }, [note])

  const attend = (i: number | null) => {
    setNote(i)
    setFromPlan(false)
  }

  const follow = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || !(e.target instanceof Element)) return

    const row = e.target.closest<HTMLElement>('[data-line]')
    const i = notes.findIndex(({ line }) => String(line) === row?.dataset.line)
    setNote(i === -1 ? null : i)
    setFromPlan(true)
  }

  /** Activates a note and scrolls its plan line into view (needed on phones where the line sits far above). */
  const reveal = (i: number, line: number) => {
    attend(i)
    const row = plan.current?.querySelector(`[data-line="${line}"]`)
    row?.scrollIntoView({ block: 'nearest', behavior: isCalm() ? 'auto' : 'smooth' })
  }

  /** Active note whose line stays opaque while the rest of the plan fades; disabled when hovering the plan itself. */
  const shown = note === null || isFromPlan ? undefined : notes[note]

  return (
    <Card
      id={id}
      title={<RichText text={title} />}
      tools={<CopyButton what={m.story_plan_copy()} text={sql} />}
      className="pb-inset [print-color-adjust:exact]"
    >
      {/* Block layout in print so long plans can break across pages (grid or scroll containers prevent page breaks). */}
      <div className="mx-(--pad) grid grid-cols-1 gap-[0.8rem] print:block print:space-y-[0.8rem]">
        <SqlBlock sql={sql} label={m.story_plan_query({ title: plain(title) })} />
        <div
          ref={plan}
          data-shows={shown && marked.indexOf(shown.line) + 1}
          onPointerOver={follow}
          onPointerLeave={() => attend(null)}
          // In forced-colors mode, transparent borders become visible; paint unannotated line borders in Canvas to hide them.
          className="plan-lines forced-colors:[&_pre>span:not(:has(>b))]:border-canvas"
        >
          <Scroller
            label={m.story_plan_lines({ title: plain(title) })}
            className="border border-hair print:overflow-visible"
          >
            <PlanText lines={lines} pins={pins} />
          </Scroller>
        </div>
        <ol className="grid gap-near text-base">
          {notes.map(({ line, text: says }, i) => (
            <li
              key={line}
              onPointerEnter={(e) => {
                if (e.pointerType !== 'touch') attend(i)
              }}
              onPointerLeave={() => attend(null)}
              className={cn(
                'relative rounded-[0.3rem] ps-[2.1rem] shadow-[0_0_0_0.3rem_transparent] transition-[background-color,box-shadow] duration-150',
                note === i && 'bg-crema-tint shadow-[0_0_0_0.3rem_var(--crema-tint)]',
              )}
            >
              <button
                type="button"
                aria-label={m.story_plan_show({
                  n: i + 1,
                  line: nameOf(invariant(lines[line], `The plan has no line ${line}.`)),
                })}
                onClick={() => reveal(i, line)}
                onFocus={() => attend(i)}
                onBlur={() => attend(null)}
                className="absolute top-[0.12rem] left-0 rounded-full after:absolute after:-inset-2"
              >
                <Pin n={i + 1} className="block" />
              </button>
              <RichText text={says} />
            </li>
          ))}
        </ol>
        {text && <Note text={text} />}
      </div>
    </Card>
  )
}
