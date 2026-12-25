import './sheet.css'

import { useRef } from 'react'

import { Scroller } from '@/components/ui/scroller'
import { useFit } from '@/lib/use-fit'
import { plain, type Rich } from '@generated'

import { RichText } from './rich-text'

/** Inline prose table for episode content; collapses each row into a card on narrow viewports. */
export function TextTable({ caption, head, rows }: { caption: Rich; head: Rich[]; rows: Rich[][] }) {
  const frame = useRef<HTMLDivElement>(null)
  const fit = useFit(frame, rows)
  const asCards = fit === 'cards'
  const names = head.map((name) => plain(name))

  return (
    <div ref={frame} data-fit={fit} data-card className="sheet sheet-text">
      <Scroller label={plain(caption)} className="rounded-none">
        <table role={asCards ? 'table' : undefined}>
          <caption>
            <RichText text={caption} />
          </caption>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={i} scope="col">
                  <RichText text={h} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody role={asCards ? 'rowgroup' : undefined}>
            {rows.map((row, i) => (
              <tr key={i} role={asCards ? 'row' : undefined}>
                {row.map((text, j) => {
                  const label = asCards ? names[j] : undefined

                  return j === 0 ? (
                    <th key={j} scope="row" role={asCards ? 'rowheader' : undefined} data-label={label}>
                      <RichText text={text} />
                    </th>
                  ) : (
                    <td key={j} role={asCards ? 'cell' : undefined} data-label={label}>
                      <RichText text={text} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroller>
    </div>
  )
}
