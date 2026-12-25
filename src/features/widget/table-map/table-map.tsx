import { type CSSProperties, useState } from 'react'

import { Breakable } from '@/components/sql/data-table'
import { m } from '@/i18n/paraglide/messages'
import { getLocale } from '@/i18n/paraglide/runtime'
import { invariant } from '@/lib/assert'
import { cn } from '@/lib/cn'
import type { SchemaTable } from '@generated'

import { Picture } from '../picture'
import { lineBetween, MAP, type Relations, relationsOf } from './relations'
import { rulesOf, TableColumns } from './table-columns'

/**
 * Interactive schema map of the shop's tables. Draws relationship lines from the selected table and displays its
 * columns below.
 */
export function TableMap({ tables }: { tables: SchemaTable[] }) {
  const [picked, setPicked] = useState('orders')

  const table = invariant(
    tables.find(({ name }) => name === picked),
    `The map shows “${picked}”, but there is no such table.`,
  )

  const relations = relationsOf(table, tables)
  const { up, down, toItself } = relations

  const relationTo = (name: string) => {
    if (name === picked) return toItself ? m.widget_erd_itself() : ''

    return up.includes(name) ? m.widget_erd_up() : down.includes(name) ? m.widget_erd_down() : ''
  }

  return (
    <Picture id="erd" title={m.widget_erd_title()}>
      {/* Use item margins instead of grid gaps so each cell is an exact 1/4 width at any size and SVG paths align without
          DOM measurement. Narrow viewports use a 2-column layout without lines, relying on the text labels. */}
      <div
        role="group"
        aria-label={m.widget_erd_tables()}
        className="relative m-[-0.3rem] grid grid-cols-2 @card:-mx-2 @card:-my-3 @card:auto-rows-fr @card:grid-cols-4"
      >
        <svg
          viewBox={`0 0 4 ${MAP.length}`}
          preserveAspectRatio="none"
          aria-hidden
          className="pointer-events-none absolute inset-0 hidden size-full @card:block"
        >
          {[...up, ...down].map((name) => (
            <path
              key={name}
              d={lineBetween(picked, name)}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-bean stroke-[2.5] [stroke-dasharray:6_5] forced-colors:stroke-canvas-text"
            />
          ))}
        </svg>
        {MAP.flatMap((names, y) =>
          names.map((name, x) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === picked}
              onClick={() => setPicked(name)}
              style={{ '--place': `${y + 1} / ${x + 1}` } as CSSProperties}
              className={cn(
                'relative m-[0.3rem] grid min-h-[4.4rem] content-center rounded-[0.6rem_0.45rem_0.65rem_0.4rem] border-2 border-edge bg-card px-2 py-[1.2rem] text-center font-mono text-caption leading-[1.3] font-semibold wrap-anywhere hover:border-line @card:mx-2 @card:my-3 @card:[grid-area:var(--place)]',
                (up.includes(name) || down.includes(name)) && 'border-bean bg-well',
                'aria-pressed:border-line aria-pressed:bg-crema-tint aria-pressed:shadow-[2px_2px_0_var(--shadow)] forced-colors:aria-pressed:border-highlight',
              )}
            >
              <span>
                <Breakable name={name} />
              </span>
              <small className="absolute inset-x-0 bottom-[0.35rem] font-sans text-caption leading-[1.2] font-normal text-soft">
                {relationTo(name)}
              </small>
            </button>
          )),
        )}
      </div>
      <p role="status" className="sr-only">
        {inWords(picked, relations)}
      </p>
      <div className="print:hidden">
        <TableColumns table={table} />
      </div>
      <dl className="hidden columns-2 text-sm print:block">
        {tables.map(({ name, columns, checks }) => (
          <div key={name} className="mb-2 break-inside-avoid">
            <dt className="font-mono font-bold">{name}</dt>
            {columns.map((column) => {
              const rules = rulesOf(column)

              return (
                <dd key={column.name}>
                  <code>{column.name}</code> {column.type}
                  {rules && `\u00a0· ${rules}`}
                </dd>
              )
            })}
            {checks.length > 0 && (
              <dd>
                {m.widget_erd_checks()} {checks.join(', ')}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Picture>
  )
}

/** Locale-aware list formatter; uses `en-GB` (no Oxford comma) to match the Guide's style. */
const LIST = { en: new Intl.ListFormat('en-GB'), id: new Intl.ListFormat('id') }

/** Screen-reader summary of the selected table's relationships. */
function inWords(table: string, { up, down, toItself }: Relations): string {
  const list = (names: string[]) => LIST[getLocale()].format(names)

  const sentences = [
    up.length > 0 && m.widget_erd_says_up({ table, others: list(up) }),
    down.length > 0 && m.widget_erd_says_down({ table, others: list(down), count: down.length }),
    toItself && m.widget_erd_says_itself({ table }),
  ].filter(Boolean)

  return sentences.join(' ') || m.widget_erd_says_alone({ table })
}
