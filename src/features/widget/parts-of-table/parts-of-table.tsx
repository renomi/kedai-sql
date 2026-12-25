import './parts-of-table.css'

import { useState } from 'react'

import { DataTable } from '@/components/sql/data-table'
import { RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import type { Cell, Column, Rich } from '@generated'

import { Choices } from '../choices'
import { Picture } from '../picture'

type PartId = 'table' | 'row' | 'column' | 'pk' | 'fk' | 'null'

/** Maps each table part to the cells it highlights (header row index is -1). */
const hits: Record<PartId, (row: number, column: string) => boolean> = {
  table: () => true,
  row: (row) => row === 0,
  column: (_, column) => column === 'status',
  pk: (_, column) => column === 'id',
  fk: (_, column) => column === 'customer_id',
  null: (row, column) => row === 5 && column === 'bean',
}

/** Interactive table anatomy widget that highlights and explains one structural part at a time. */
export function PartsOfTable({
  columns,
  rows,
  parts,
}: {
  columns: Column[]
  rows: Cell[][]
  parts: { id: PartId; label: Rich; text: Rich }[]
}) {
  const [picked, setPicked] = useState<PartId>('row')

  const part = invariant(
    parts.find(({ id }) => id === picked),
    `The part “${picked}” of the table has no explanation.`,
  )

  return (
    <Picture id="anatomy" title={m.widget_anatomy_title()}>
      <Choices
        label={m.widget_anatomy_parts()}
        options={parts.map(({ id, label }) => ({ value: id, label: <RichText text={label} /> }))}
        value={picked}
        onChange={setPicked}
      />
      <DataTable
        columns={columns}
        rows={rows}
        label={m.widget_anatomy_rows()}
        types={false}
        className="parts-of-table max-[26rem]:mx-[-0.2rem]"
        cellProps={(row, { name }) => ({
          'data-column': name,
          'data-hit': hits[picked](row, name) ? '' : undefined,
        })}
      />
      <p role="status" className="text-base print:hidden">
        <RichText text={part.text} />
      </p>
      <dl className="hidden text-base print:block">
        {parts.map(({ id, label, text }) => (
          <div key={id} className="mt-1.5">
            <dt className="inline font-bold">
              <RichText text={label} />:
            </dt>{' '}
            <dd className="inline">
              <RichText text={text} />
            </dd>
          </div>
        ))}
      </dl>
    </Picture>
  )
}
