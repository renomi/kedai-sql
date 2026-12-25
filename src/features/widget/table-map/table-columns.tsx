import '@/components/sql/sheet.css'
import './table-columns.css'

import { useRef } from 'react'

import { Breakable } from '@/components/sql/data-table'
import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { useFit } from '@/lib/use-fit'
import type { SchemaTable } from '@generated'

type SchemaColumn = SchemaTable['columns'][number]

/** Concise summary of Postgres constraints and defaults for a column. */
export const rulesOf = (column: SchemaColumn): string =>
  [
    column.pk && m.widget_erd_primary(),
    column.unique && m.widget_erd_unique(),
    column.references &&
      `→\u00a0${column.references}${column.onDelete === 'CASCADE' ? `, ${m.widget_erd_cascade()}` : ''}`,
    column.nullable && m.widget_erd_nullable(),
    column.default &&
      m.widget_erd_default({
        value: column.default === 'next number' ? m.widget_erd_next_number() : column.default,
      }),
  ]
    .filter(Boolean)
    .join('\u00a0· ')

/** Renders a table's columns, types, constraints, and table-level check constraints. */
export function TableColumns({ table: { name, columns, checks } }: { table: SchemaTable }) {
  const frame = useRef<HTMLDivElement>(null)
  const fit = useFit(frame, name)

  // Card layout overrides `display`, stripping native table semantics; restore them via explicit ARIA roles.
  const asCards = fit === 'cards'
  const label = m.widget_erd_columns({ table: name })

  return (
    <div>
      <div ref={frame} data-fit={fit} className="table-columns sheet sheet-data">
        <Scroller label={label} className="fade-edges">
          <table aria-label={label} role={asCards ? 'table' : undefined}>
            <thead>
              <tr>
                <th scope="col">
                  <Breakable name={name} />
                </th>
                <th scope="col">{m.widget_erd_type()}</th>
                <th scope="col">{m.widget_erd_rules()}</th>
              </tr>
            </thead>
            <tbody role={asCards ? 'rowgroup' : undefined}>
              {columns.map((column) => (
                <tr key={column.name} role={asCards ? 'row' : undefined}>
                  <td role={asCards ? 'cell' : undefined}>
                    <code>{column.name}</code>
                  </td>
                  <td role={asCards ? 'cell' : undefined}>{column.type}</td>
                  <td role={asCards ? 'cell' : undefined} className="long">
                    {rulesOf(column)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroller>
      </div>
      {checks.length > 0 && (
        <p className="mt-2.5 text-base leading-[1.9]">
          {m.widget_erd_checks()}{' '}
          {checks.map((check) => (
            <span key={check}>
              <code>{check}</code>{' '}
            </span>
          ))}
        </p>
      )}
    </div>
  )
}
