import { SqlBlock } from '@/components/sql/code'
import { RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import { focusHere } from '@/lib/focus'
import type { Rich } from '@generated'

/** Renders the hints revealed by the reader so far. */
export const Hints = ({ hints }: { hints: Rich[] }) =>
  hints.length > 0 && (
    <ol className="mt-apart grid list-decimal gap-[0.35em] rounded-panel border-mid border-soft/45 bg-well py-box ps-[2.3rem] pe-4 marker:text-soft">
      {hints.map((hint, i) => (
        // Move focus only to the newest revealed hint.
        <li key={i} ref={i === hints.length - 1 ? focusHere : undefined} tabIndex={-1} className="settle-in">
          <RichText text={hint} />
        </li>
      ))}
    </ol>
  )

export const Solution = ({ sql }: { sql: string }) => (
  <div className="mt-apart *:settle-in">
    <p ref={focusHere} tabIndex={-1} className="mb-1.5 text-body leading-label font-bold outline-none">
      {m.drill_one_way()}
    </p>
    <SqlBlock sql={sql} label={m.drill_solution()} />
  </div>
)
