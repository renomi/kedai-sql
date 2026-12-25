import './printer.css'

import type { ReactNode } from 'react'

import { m } from '@/i18n/paraglide/messages'
import { useEngineState } from '@/stores/ui'

import { Sql } from '../code'

/** Receipt printer container whose status LED turns green once Postgres is ready and whose slot feeds `Paper` children. */
export const Printer = ({ children }: { children: ReactNode }) => {
  const isRunning = useEngineState() === 'ready'

  return (
    <>
      <div aria-hidden className="printer" data-ready={isRunning || undefined} />
      <div className="paper-slot">{children}</div>
    </>
  )
}

/** Line items and total for a receipt; `label` sets the screen-reader table caption. */
export const ReceiptLines = ({
  label,
  lines,
  total,
  sum,
}: {
  label: string
  lines: { count: ReactNode; name: ReactNode; price: ReactNode }[]
  total: string
  sum: ReactNode
}) => (
  <table className="w-full">
    <caption className="sr-only">{label}</caption>
    {/* Visually hidden headers for screen readers; the printed receipt omits column headings. */}
    <thead className="*:*:p-0">
      <tr>
        {[m.ui_receipt_quantity(), m.ui_receipt_item(), m.ui_receipt_price()].map((heading) => (
          <th key={heading} scope="col">
            <span className="sr-only">{heading}</span>
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {lines.map(({ count, name, price }, i) => (
        <tr key={i}>
          <td className="w-[2.95em]">{count} ×</td>
          <td>{name}</td>
          <td className="text-end">{price}</td>
        </tr>
      ))}
    </tbody>
    <tfoot className="text-[min(1rem,5.1vw)] font-bold *:*:pt-near">
      <tr>
        <th scope="row" colSpan={2} className="text-start">
          {total}
        </th>
        <td className="text-end">{sum}</td>
      </tr>
    </tfoot>
  </table>
)

/** Printed receipt displaying a query and its domain-formatted `children` (such as order items). */
export const Paper = ({
  title,
  sql,
  isWaiting = false,
  isTorn = false,
  onGone,
  children,
}: {
  title: ReactNode
  sql: string
  /** Keeps the receipt retracted inside the printer slot. */
  isWaiting?: boolean
  /** Triggers the tear-off fall animation and invokes `onGone` once complete. */
  isTorn?: boolean
  onGone?: () => void
  children: ReactNode
}) => (
  <div
    className="paper daylight"
    data-torn={isTorn || undefined}
    data-waiting={isWaiting || undefined}
    aria-hidden={isTorn}
    onAnimationEnd={(e) => {
      if (e.target === e.currentTarget) onGone?.()
    }}
  >
    <p className="text-center font-hand text-hand-lg leading-none">Kedai</p>
    <p className="text-center text-soft">{title}</p>
    <pre className="my-apart border-y-2 border-dashed border-hair py-[0.8rem] text-xs leading-[1.65] whitespace-pre-wrap">
      <Sql>{sql}</Sql>
    </pre>
    {children}
  </div>
)
