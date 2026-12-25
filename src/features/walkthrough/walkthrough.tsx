import './walkthrough.css'

import { Tabs } from '@base-ui/react/tabs'
import { type CSSProperties, type KeyboardEvent, useRef, useState } from 'react'

import { CopyButton } from '@/components/sql/copy-button'
import { OpenInPlayground } from '@/components/sql/open-in-playground'
import { RichText } from '@/components/sql/rich-text'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { isCalm } from '@/lib/motion'
import { cue } from '@/lib/sound'
import type * as Data from '@generated'
import { plain } from '@generated'

import { shapeOf } from './shape'
import { StepCode } from './step-code'
import { type RowsHandle, StepRows } from './step-rows/step-rows'
import { Steps } from './steps'

type Step = Data.Walkthrough['steps'][number]

const rem = (n: number) => `${n.toFixed(4)}rem`

/** Step-by-step query and result viewer controlled by the reader. */
export function Walkthrough({ block, level }: { block: Data.Walkthrough; level?: 2 | 3 }) {
  const { id, title, steps } = block
  const [current, setCurrent] = useState(0)
  const [hasMoved, setHasMoved] = useState(false)
  const rows = useRef<RowsHandle>(null)
  const shape = shapeOf(block)
  const step = steps[current]
  const heights = shape.steps[current]
  if (!step || !heights) return null

  const what = m.walkthrough_sql_of({ title: plain(title), step: plain(step.label) })
  const last = steps.length - 1

  const go = (next: number) => {
    if (next < 0 || next > last || next === current) return
    if (!isCalm()) rows.current?.remember()

    cue('step')
    setHasMoved(true)
    setCurrent(next)
  }

  /** Supports Left/Right arrow navigation on prev/next buttons, matching the step tabs. */
  const onArrow = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by || e.metaKey || e.ctrlKey || e.altKey) return

    e.preventDefault()
    go(current + by)
  }

  return (
    <Card
      id={id}
      title={<RichText text={title} />}
      level={level}
      tools={
        <>
          <CopyButton what={what} text={step.sql} />
          <OpenInPlayground what={what} sql={step.sql} />
        </>
      }
    >
      <Tabs.Root value={current} onValueChange={(next: number) => go(next)}>
        <Steps steps={steps} current={current} labelledBy={`title-${id}`} />
        <Tabs.Panel
          value={current}
          data-place={shape.place}
          data-scrolls={shape.scrolls || undefined}
          style={
            {
              '--letters': shape.letters,
              '--sql': rem(heights.code),
              '--rest': rem(heights.rest),
              '--most-sql': rem(shape.code),
              '--most-rows': rem(shape.rows),
            } as CSSProperties
          }
          className="walk"
        >
          <div className="walk-caption">
            <Notes steps={steps} current={current} step={step} />
            {/* Use `aria-disabled` at bounds instead of `disabled` so keyboard focus is preserved on the button. */}
            <div className="flex gap-2 max-tiny:flex-wrap print:hidden">
              <Button
                icon="back"
                aria-disabled={current === 0}
                className="aria-disabled:opacity-45"
                onKeyDown={onArrow}
                onClick={() => go(current - 1)}
              >
                {m.walkthrough_back()}
              </Button>
              <Button
                variant="primary"
                iconEnd="next"
                aria-disabled={current === last}
                className="aria-disabled:opacity-45"
                onKeyDown={onArrow}
                onClick={() => go(current + 1)}
              >
                {m.walkthrough_next()}
              </Button>
            </div>
          </div>
          <StepCode
            steps={steps}
            current={current}
            sql={step.sql}
            hasMoved={hasMoved}
            className="walk-code code fade-edges"
          />
          <StepRows
            ref={rows}
            step={step}
            label={m.walkthrough_rows({ step: plain(step.label) })}
            className="walk-rows"
          />
        </Tabs.Panel>
      </Tabs.Root>
    </Card>
  )
}

/**
 * Step summary note. All step notes are rendered invisibly in the same grid cell to reserve space for the longest one.
 */
const Notes = ({ steps, current, step }: { steps: Step[]; current: number; step: Step }) => (
  <div className="walk-notes">
    <p role="status">
      <span className="sr-only">
        {m.walkthrough_step({ n: current + 1, count: steps.length, step: plain(step.label) })}{' '}
      </span>
      <RichText text={step.note} />
    </p>
    {steps.map(({ note }, i) => (
      <p key={i} aria-hidden className="invisible print:hidden">
        <RichText text={note} />
      </p>
    ))}
  </div>
)
