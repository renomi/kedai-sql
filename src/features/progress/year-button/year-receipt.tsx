import './year-receipt.css'

import { Dialog } from '@base-ui/react/dialog'
import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { Bean } from '@/components/sql/bean'
import { Paper, Printer, ReceiptLines } from '@/components/sql/printer/printer'
import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { DialogBox } from '@/components/ui/popup'
import { m } from '@/i18n/paraglide/messages'
import { getLocale } from '@/i18n/paraglide/runtime'
import { useGuide } from '@/lib/content'
import { isCalm } from '@/lib/motion'
import { cue, slam } from '@/lib/sound'
import type { Job } from '@/lib/use-job'
import { useDraftActions } from '@/stores/drafts'
import type { Cell } from '@generated'

import { YEAR_SQL, type YearRow, yearTable } from './year'

type YearReceiptProps = {
  open: boolean
  onClose: () => void
  year: YearRow[]
  /** Result rows from `YEAR_SQL`, or undefined while the query is running. */
  rows: Cell[][] | undefined
  job: Job
}

/** Paper print animation duration in milliseconds; keep in sync with `printer.css`. */
const PRINTING = 900

/** Year receipt dialog showing progress priced in beans matching the menu's episode difficulty ratings. */
export function YearReceipt({ open, onClose, year, rows, job }: YearReceiptProps) {
  const title = useRef<HTMLHeadingElement>(null)

  /** Suppresses dialog focus restoration when navigating to the playground. */
  const isLeaving = useRef(false)
  const navigate = useNavigate()
  const { putInPlayground } = useDraftActions()

  const play = () => {
    isLeaving.current = true

    // Drop any existing table first since the playground persists tables across runs.
    const table = `DROP TABLE IF EXISTS my_year;\n${yearTable(year)}`
    putInPlayground(`-- ${m.progress_year_comment()}\n${table}\n\n${YEAR_SQL}`)
    onClose()
    void navigate({ to: '/playground' })
  }

  return (
    <DialogBox
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
      initialFocus={title}
      finalFocus={() => !isLeaving.current}
      className="year top-1/2 h-[min(43.5rem,calc(100dvh-1.5rem))] max-w-190 -translate-y-1/2 overflow-x-clip overflow-y-auto bg-paper p-inset motion-safe:data-starting-style:translate-y-[calc(-50%+1.25rem)] motion-safe:starting:translate-y-[calc(-50%+1.25rem)]"
    >
      <div className="grid min-h-full grid-cols-1 content-start gap-x-10 gap-y-4 md:grid-cols-[23rem_minmax(0,1fr)] md:grid-rows-[1fr_auto_1.6fr] print:block">
        <Dialog.Title ref={title} tabIndex={-1} className="pe-10 md:col-2 md:self-end print:hidden">
          {m.progress_year_title()}
        </Dialog.Title>
        <div className="md:col-1 md:row-span-full">
          <Printer>{rows && <Year year={year} rows={rows} />}</Printer>
        </div>
        <div className="grid justify-items-start gap-4 md:col-2 print:hidden">
          <Status isWaiting={job.isSlow}>{job.status}</Status>
          <p>
            <ParaglideMessage
              message={m.progress_year_about}
              markup={{ code: ({ children }) => <code>{children}</code> }}
            />
          </p>
          <p className="flex flex-wrap gap-2">
            <Button variant="primary" icon="terminal" onClick={play}>
              {m.ui_tip_playground()}
            </Button>
            <Button
              icon="receipt"
              aria-disabled={!rows}
              onClick={() => {
                if (rows) print()
              }}
            >
              {m.progress_year_on_paper()}
            </Button>
          </p>
        </div>
      </div>
      <Dialog.Close
        render={<Button icon="close" label={m.ui_close()} className="absolute inset-e-2 top-2 print:hidden" />}
      />
    </DialogBox>
  )
}

function Year({ year, rows }: { year: YearRow[]; rows: Cell[][] }) {
  const { counts } = useGuide()
  const [now] = useState(() => new Date())
  const total = (count: (row: YearRow) => number) => year.reduce((sum, row) => sum + count(row), 0)
  const left = year.filter((row) => !row.stamped).length
  const isPaid = left === 0

  return (
    <Paper
      title={m.progress_year_of({ date: now.toLocaleDateString(getLocale(), { dateStyle: 'long' }) })}
      sql={YEAR_SQL}
    >
      <div className="relative">
        <Lines rows={rows} />
        {isPaid && <Paid />}
      </div>
      <dl className="mt-[1.4rem] grid grid-cols-[1fr_auto] gap-x-4 border-t-2 border-dashed border-hair pt-[0.8rem] [&>dd]:text-end">
        <dt>{m.progress_year_questions()}</dt>
        <dd>{m.progress_count({ done: total((r) => r.questions), total: counts.questions })}</dd>
        <dt>{m.progress_year_first_try()}</dt>
        <dd>{total((r) => r.firstTry)}</dd>
        <dt>{m.progress_year_drills()}</dt>
        <dd>{m.progress_count({ done: total((r) => r.drills), total: counts.drills })}</dd>
      </dl>
      <p className="mt-[1.1rem] text-center font-hand text-hand-md leading-hand text-balance">
        {isPaid ? m.progress_year_coffee() : m.progress_year_left({ count: left })}
      </p>
    </Paper>
  )
}

const Lines = ({ rows }: { rows: Cell[][] }) => (
  <ReceiptLines
    label={m.progress_year_title()}
    lines={rows.map(([episodes, part, beans]) => ({
      count: episodes,
      name: part,
      price: <Beans count={Number(beans)} />,
    }))}
    total={m.progress_year_total()}
    sum={<Beans count={rows.reduce((sum, row) => sum + Number(row[2]), 0)} />}
  />
)

const Beans = ({ count }: { count: number }) => (
  <span className="inline-flex items-center gap-[0.3em]">
    <span aria-hidden>{count}</span>
    <Bean />
    <span className="sr-only">{m.progress_year_beans({ count })}</span>
  </span>
)

/** "Paid" stamp animated onto the receipt after the paper finishes printing. */
function Paid() {
  const stamp = useRef<HTMLParagraphElement>(null)
  const [isOut, setOut] = useState(isCalm)

  useEffect(() => {
    if (isOut) return

    const timer = setTimeout(() => {
      setOut(true)
      cue('stamp')
      slam(stamp.current)
    }, PRINTING + 250)

    return () => clearTimeout(timer)
  }, [isOut])

  return (
    <p
      ref={stamp}
      data-out={isOut || undefined}
      className="absolute -bottom-3 left-[34%] -rotate-9 rounded-stamp border-3 border-double border-leaf px-inset-sm py-[0.35rem] font-hand text-hand-xl leading-none text-leaf not-data-out:opacity-0 print:opacity-100"
    >
      {m.progress_year_paid()}
    </p>
  )
}
