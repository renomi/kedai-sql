import { useEffect, useRef, useState } from 'react'

import { Paper, Printer, ReceiptLines } from '@/components/sql/printer/printer'
import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { useGuide } from '@/lib/content'
import { isCalm } from '@/lib/motion'
import { postgres } from '@/lib/postgres'
import { cue, wakeSound } from '@/lib/sound'
import { useJob } from '@/lib/use-job'
import type { Cell, Home, RunResult } from '@generated'

const digits = new Intl.NumberFormat('id-ID')

/** Formats amounts manually because browsers insert inconsistent spacing after "Rp", keeping prerendered output identical. */
const rupiah = (amount: number) => `Rp\u00a0${digits.format(amount)}`

type Order = {
  number: number
  /** Columns: quantity, name, and price. */
  rows: Cell[][]
}

const rowsOf = ({ statements }: RunResult) => invariant(statements[0], 'The query of the receipt has no result.').rows

/** Live receipt pairing a query with its result; the button queries Postgres for the next order and prints it. */
export function Receipt({ receipt, isCovered }: { receipt: Home['receipt']; isCovered: boolean }) {
  const { sql, first, last, recording } = receipt
  const { postgres: version } = useGuide()
  const job = useJob()
  const [order, setOrder] = useState<Order>({ number: first, rows: rowsOf(recording) })

  /** Previous receipt retained while its drop animation finishes. */
  const [torn, setTorn] = useState<Order>()
  const figure = useRef<HTMLElement>(null)
  const isOutOfSight = useIsOutOfSight(figure)
  const queryFor = (number: number) => sql.replace('{{order}}', String(number))

  const printNext = async () => {
    wakeSound()
    const number = order.number === last ? first : order.number + 1
    const result = await job.start(() => postgres.run('example', queryFor(number), { fresh: true }))
    if (!result) return
    if (!isCalm()) setTorn(order)

    setOrder({ number, rows: rowsOf(result) })
    cue(isCalm() ? 'print' : 'reprint')
    job.setStatus(m.home_receipt_printed({ order: number, version }))
  }

  return (
    <figure ref={figure} className="w-[min(21.5rem,100%)] justify-self-center">
      <Printer>
        {[order, torn].map(
          (paper) =>
            paper && (
              <Paper
                key={paper.number}
                title={m.home_receipt_order({ order: paper.number })}
                sql={queryFor(paper.number)}
                isTorn={paper === torn}
                isWaiting={isCovered || isOutOfSight}
                onGone={() => setTorn(undefined)}
              >
                <Lines order={paper} />
              </Paper>
            ),
        )}
      </Printer>
      <figcaption className="mt-4 grid min-h-[4.65rem] content-start justify-items-center gap-1.5 text-center print:hidden">
        <Button
          icon="play"
          aria-disabled={job.isBusy}
          onClick={() => {
            if (!job.isBusy) void printNext()
          }}
        >
          {m.home_receipt_next()}
        </Button>
        <Status isWaiting={job.isSlow}>{job.status}</Status>
      </figcaption>
    </figure>
  )
}

const Lines = ({ order: { number, rows } }: { order: Order }) => (
  <ReceiptLines
    label={m.home_receipt_order({ order: number })}
    lines={rows.map(([quantity, name, price]) => ({ count: quantity, name, price: rupiah(Number(price)) }))}
    total={m.home_receipt_total()}
    sum={rupiah(rows.reduce((sum, row) => sum + Number(row[2]), 0))}
  />
)

/** True once detected outside the viewport, clearing on scroll-in so the receipt only prints while visible. */
function useIsOutOfSight(place: React.RefObject<HTMLElement | null>): boolean {
  const [isOut, setOut] = useState(false)

  useEffect(() => {
    const node = place.current
    if (!node) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return

        setOut(!entry.isIntersecting)
        if (entry.isIntersecting) observer.disconnect()
      },
      { threshold: 0.35 },
    )

    observer.observe(node)

    return () => observer.disconnect()
  }, [place])

  return isOut
}
