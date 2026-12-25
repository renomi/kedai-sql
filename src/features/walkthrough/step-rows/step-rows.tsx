import { type Ref, useImperativeHandle, useLayoutEffect, useRef } from 'react'

import { DataTable } from '@/components/sql/data-table'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import type { Walkthrough } from '@generated'

import { follow } from './follow'
import { moveRows, type Picture, takePicture } from './move-rows'

type Step = Walkthrough['steps'][number]

/** Extracts the single result table from a step's recording. */
const rowsIn = (step: Step) => {
  const { columns, rows, count } = invariant(step.recording.statements.at(-1), 'A step has no recorded result.')

  return { columns: columns ?? [], rows, count: count ?? rows.length }
}

export type RowsHandle = {
  /** Snapshots current row positions before changing steps so the next result can animate from them. */
  remember: () => void
}

/** Renders a step's result table and FLIP-animates row transitions when `remember()` was called beforehand. */
export function StepRows({
  step,
  label,
  className,
  ref,
}: {
  step: Step
  label: string
  className?: string
  ref: Ref<RowsHandle>
}) {
  const box = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const past = useRef<{ step: Step; picture: Picture }>(undefined)
  const running = useRef<Animation[]>([])
  const { columns, rows, count } = rowsIn(step)

  useImperativeHandle(ref, () => ({
    remember: () => {
      const picture = box.current && takePicture(box.current)
      past.current = picture ? { step, picture } : undefined
    },
  }))

  useLayoutEffect(() => {
    const before = past.current
    past.current = undefined
    for (const animation of running.current) animation.cancel()
    running.current = []

    const node = box.current
    const ghosts = layer.current
    if (!node || !ghosts) return

    ghosts.replaceChildren()
    if (!before) return

    const mine = moveRows(node, ghosts, before.picture, follow(rowsIn(before.step), rowsIn(step)))
    running.current = mine
    node.dataset.moving = ''

    void Promise.allSettled(mine.map((animation) => animation.finished)).then(() => {
      // Skip cleanup if a newer step transition has already superseded this animation.
      if (running.current !== mine) return

      for (const animation of mine) animation.cancel()
      ghosts.replaceChildren()
      delete node.dataset.moving
    })
  }, [step])

  return (
    <div ref={box} className={className}>
      <DataTable
        columns={columns}
        rows={rows}
        label={label}
        types={false}
        foot={m.ui_rows({ count })}
        cellProps={(_, { name }) => ({
          'data-quiet': step.columns && !step.columns.includes(name) ? '' : undefined,
        })}
      />
      {/* Ghost overlay for cells fading out from the previous step. */}
      <div ref={layer} aria-hidden className="walk-ghosts" />
    </div>
  )
}
