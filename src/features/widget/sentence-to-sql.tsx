import { Fragment, useState } from 'react'

import { Sql } from '@/components/sql/code'
import { RichText } from '@/components/sql/rich-text'
import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { cn } from '@/lib/cn'
import type { Rich } from '@generated'

import { Picture } from './picture'

/** Maps clickable natural-language phrases to their corresponding highlighted lines in a SQL query. */
export function SentenceToSql({
  before,
  phrases,
  lines,
}: {
  before: string
  phrases: { say: string; after: string; line: number }[]
  lines: { sql: string; text: Rich }[]
}) {
  const [picked, setPicked] = useState(phrases[0]?.line)

  const marked = invariant(
    lines.find((_, i) => i === picked),
    'Every phrase of the sentence needs a line in the query.',
  )

  return (
    <Picture id="sentence" title={m.widget_sentence_title()}>
      <div role="group" aria-label={m.widget_sentence_words()} className="font-hand text-2xl leading-[1.75]">
        “{before}
        {phrases.map(({ say, after, line }) => (
          <Fragment key={line}>
            <button
              type="button"
              aria-pressed={line === picked}
              onClick={() => setPicked(line)}
              className="mx-[-0.15rem] inline rounded-t-[0.3rem] border-b-2 border-dotted border-bean px-[0.15rem] py-[0.05rem] text-start leading-tight hover:bg-well aria-pressed:border-solid aria-pressed:border-crema aria-pressed:bg-crema-tint forced-colors:aria-pressed:border-highlight print:aria-pressed:bg-transparent"
            >
              {say}
            </button>
            {after}
          </Fragment>
        ))}
        ”
      </div>
      <Scroller label={m.widget_sentence_sql()} className="code fade-edges">
        <pre>
          {lines.map(({ sql }, i) => (
            <span
              key={sql}
              className={cn(
                '-mx-4 block border-s-4 ps-3 pe-4 max-sm:-mx-3 max-sm:ps-2 max-sm:pe-3',
                // In forced-colors mode transparent borders become visible, so paint unselected lines with the canvas
                // background.
                i === picked
                  ? 'border-crema bg-crema-tint forced-colors:border-highlight print:border-transparent print:bg-transparent'
                  : 'border-transparent forced-colors:border-canvas',
              )}
            >
              <Sql>{sql}</Sql>
              {'\n'}
            </span>
          ))}
        </pre>
      </Scroller>
      <p role="status" className="text-base print:hidden">
        <RichText text={marked.text} />
      </p>
      <ul className="hidden list-disc ps-5 text-base print:block">
        {lines.map(({ sql, text }) => (
          <li key={sql}>
            <RichText text={text} />
          </li>
        ))}
      </ul>
    </Picture>
  )
}
