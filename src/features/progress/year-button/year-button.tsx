import { useState } from 'react'

import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { onDemand } from '@/components/ui/on-demand'
import { m } from '@/i18n/paraglide/messages'
import { useGuide } from '@/lib/content'
import { takeFocus } from '@/lib/focus'
import { postgres } from '@/lib/postgres'
import { reloadAfterClick } from '@/lib/release'
import { cue, wakeSound } from '@/lib/sound'
import { useJob } from '@/lib/use-job'
import { getProgressSnapshot } from '@/stores/progress'
import type { Cell } from '@generated'

import { YEAR_SQL, yearOf, type YearRow, yearTable } from './year'

const [YearReceipt, loadReceipt] = onDemand(() => import('./year-receipt').then((file) => file.YearReceipt))

/**
 * Queries the reader's progress in Postgres and opens a year receipt dialog. Lazy-loads the receipt module on click.
 */
export function YearButton({ className }: { className?: string }) {
  const guide = useGuide()
  const [isOpen, setOpen] = useState(false)
  const [hasFailed, setFailed] = useState(false)
  const [year, setYear] = useState<YearRow[]>([])
  const [rows, setRows] = useState<Cell[][]>()
  const job = useJob()

  const print = async () => {
    wakeSound()
    setFailed(false)

    try {
      await loadReceipt()
    } catch {
      setFailed(true)

      void reloadAfterClick()

      return
    }

    const freshYear = yearOf(guide, getProgressSnapshot())
    setYear(freshYear)
    setRows(undefined)
    setOpen(true)

    const result = await job.start(() =>
      postgres.run('example', YEAR_SQL, { fresh: true, setup: yearTable(freshYear) }),
    )

    const answer = result?.statements[0]
    if (!answer) return

    setRows(answer.rows)
    cue('print')
    job.setStatus(m.progress_year_printed({ version: guide.postgres }))
  }

  const close = () => {
    job.cancel()
    setOpen(false)
  }

  return (
    <div className={className}>
      <Button
        size="small"
        icon="receipt"
        aria-haspopup="dialog"
        onClick={(e) => {
          takeFocus(e)
          void print()
        }}
      >
        {m.progress_year_print()}
      </Button>
      <Status className="mt-2 block empty:hidden">{hasFailed && m.progress_year_failed()}</Status>
      <YearReceipt open={isOpen} onClose={close} year={year} rows={rows} job={job} />
    </div>
  )
}
