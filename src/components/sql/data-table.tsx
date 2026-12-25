import './sheet.css'

import { Fragment, type ReactNode, useRef } from 'react'

import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { cn } from '@/lib/cn'
import { useFit } from '@/lib/use-fit'
import type { Cell, Column } from '@generated'

const NUMBER_TYPE = /^(smallint|integer|bigint|numeric|real|double precision|interval)(\(|$)/

/** Right-align numeric amounts so digits line up; keep `*_id` columns left-aligned as identifiers. */
const isAmount = (c: Column): boolean => NUMBER_TYPE.test(c.type) && !/(^|_)id$/.test(c.name)

const SHORT_TYPES: Record<string, string> = {
  'timestamp with time zone': 'timestamptz',
  'timestamp without time zone': 'timestamp',
  'double precision': 'float8',
}

/** Inserts `<wbr>` after underscores so long identifiers can wrap cleanly. */
export const Breakable = ({ name }: { name: string }) =>
  name.split('_').map((part, i) => (
    <Fragment key={i}>
      {i > 0 && (
        <>
          _<wbr />
        </>
      )}
      {part}
    </Fragment>
  ))

/**
 * Renders Postgres query results, tightening layout or stacking into cards on narrow viewports.
 * Explicit ARIA table roles are added only in card mode, where CSS `display` overrides native table semantics.
 */
export function DataTable({
  columns,
  rows,
  label,
  types = true,
  foot,
  className,
  cellProps,
}: {
  columns: Column[]
  rows: Cell[][]
  label: string
  /** Show each column's Postgres type beneath its name. */
  types?: boolean
  /** Footer content rendered below the rows inside the table frame. */
  foot?: ReactNode
  className?: string
  /** Extra `data-*` attributes per cell; header cells pass row `-1`. */
  cellProps?: (row: number, column: Column) => Record<`data-${string}`, string | undefined>
}) {
  const frame = useRef<HTMLDivElement>(null)
  const fit = useFit(frame, rows)
  const asCards = fit === 'cards'

  return (
    <div ref={frame} data-fit={fit} className={cn('sheet sheet-data', className)}>
      <Scroller label={label} className="fade-edges">
        <table aria-label={label} role={asCards ? 'table' : undefined}>
          <thead>
            <tr>
              {columns.map((c, i) => (
                <th key={i} scope="col" className={isAmount(c) ? 'num' : undefined} {...cellProps?.(-1, c)}>
                  <Breakable name={c.name} />
                  {types && <small>{SHORT_TYPES[c.type] ?? c.type}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role={asCards ? 'rowgroup' : undefined}>
            {rows.map((row, i) => (
              <tr key={i} role={asCards ? 'row' : undefined}>
                {row.map((value, j) => {
                  const column = invariant(columns[j], 'A row has more cells than the table has columns.')

                  return (
                    <td
                      key={j}
                      className={cellClass(value, column)}
                      {...(asCards && { role: 'cell', 'data-label': column.name })}
                      {...cellProps?.(i, column)}
                    >
                      {show(value, column)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
      {foot && <p className="sheet-foot">{foot}</p>}
    </div>
  )
}

function show(value: Cell, { type }: Column): string {
  if (value === null) return 'NULL'
  if (type === 'boolean') return value === 't' ? 'true' : 'false'

  return value === '' ? m.ui_empty_text() : value
}

function cellClass(value: Cell, column: Column): string | undefined {
  if (value === null) return isAmount(column) ? 'null num' : 'null'
  if (value === '') return 'null'
  if (column.type === 'boolean') return undefined
  if (isAmount(column)) return 'num'

  return value.length > 44 ? 'long' : value.includes(' ') ? 'words' : undefined
}
