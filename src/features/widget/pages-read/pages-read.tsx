import './pages-read.css'

import { type CSSProperties, useState } from 'react'

import { RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import type { Rich } from '@generated'

import { Choices } from '../choices'
import { Picture } from '../picture'

/** Number of matching orders for the customer, scattered across separate pages. */
const ORDERS = 50

/** Deterministically selects `count` of `size` positions so prerendered HTML and the browser match. */
function spread(count: number, size: number): Set<number> {
  const picked = new Set<number>()
  for (let x = 7; picked.size < Math.min(count, size); x = (x * 16807) % 2147483647) picked.add(x % size)

  return picked
}

/** Widget comparing how many table pages Postgres reads with and without an index. */
export function PagesRead({
  total,
  perSquare,
  none,
  index,
  note,
}: {
  total: number
  perSquare: number
  none: Rich
  index: Rich
  note: Rich
}) {
  const [way, setWay] = useState<'none' | 'index'>('none')
  const squares = Math.ceil(total / perSquare)
  const hits = spread(ORDERS, squares)
  const facts = { none, index }
  const names = { none: m.widget_pages_none(), index: m.widget_pages_index() }

  return (
    <Picture id="pages" title={m.widget_pages_title()}>
      <Choices
        label={m.widget_pages_ways()}
        options={[
          { value: 'none', label: names.none },
          { value: 'index', label: names.index },
        ]}
        value={way}
        onChange={setWay}
      />
      <div
        role="img"
        aria-label={
          way === 'none'
            ? m.widget_pages_picture_none({ squares })
            : m.widget_pages_picture_index({ squares, hits: ORDERS })
        }
        data-way={way}
        className="page-grid"
      >
        {Array.from({ length: squares }, (_, i) => (
          <i key={i} style={{ '--i': i } as CSSProperties} className={hits.has(i) ? 'hit' : undefined} />
        ))}
      </div>
      <p role="status" className="print:hidden [&_strong]:text-lg">
        <RichText text={facts[way]} />
      </p>
      <div className="hidden print:block">
        {(['none', 'index'] as const).map((kind) => (
          <p key={kind}>
            {names[kind]}: <RichText text={facts[kind]} />
          </p>
        ))}
      </div>
      <p className="text-base">
        <RichText text={note} />
      </p>
    </Picture>
  )
}
