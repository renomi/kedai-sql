import { useRef, useState } from 'react'

import { RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import { useGuide } from '@/lib/content'
import { useRevealRequest } from '@/stores/ui'
import type * as Data from '@generated'

import { entriesOf, filterSheet } from './filter'
import { SheetCard } from './sheet-card'
import { SyntaxTables } from './syntax-table'
import { useSettled } from './use-settled'

/** Cheat sheet page: a syntax table, full-query cards for each line, and a shared filter input. */
export function CheatSheetPage({ sheet }: { sheet: Data.CheatSheet }) {
  const { postgres } = useGuide()
  const [query, setQuery] = useState('')
  const request = useRevealRequest()
  const [answered, setAnswered] = useState(request)
  const list = useRef<HTMLDivElement>(null)

  // Clear the filter during render (not in an effect) when the address points to a hidden card, so it is already visible
  // when `Arrival` moves focus to it.
  if (request !== answered) {
    setAnswered(request)
    setQuery('')
  }

  const entries = entriesOf(sheet)
  const found = filterSheet(entries, query)

  const count = query.trim()
    ? m.cheatsheet_found({ count: found.size, total: entries.length })
    : m.cheatsheet_cards({ count: entries.length })

  const announced = useSettled(count)

  const filter = (field: HTMLInputElement) => {
    setQuery(field.value)

    // Scroll back to the list start when typing far down the page, since the filter stays in view.
    const bar = field.closest('search')
    const start = list.current
    if (!bar || !start) return
    if (start.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) start.scrollIntoView()
  }

  return (
    <>
      <h1 tabIndex={-1}>{m.site_cheatsheet()}</h1>
      <p className="lead">{m.cheatsheet_lead({ version: postgres })}</p>
      <search className="relative tall:sticky tall:top-(--top) z-5 mx-[-0.4rem] flex min-h-17 items-center gap-near bg-paper px-[0.4rem] after:absolute after:inset-x-[0.4rem] after:bottom-0 after:border-b-2 after:border-dashed after:border-hair print:hidden">
        <label htmlFor="filter" className="font-semibold max-sm:sr-only">
          {m.cheatsheet_filter()}
        </label>
        <input
          id="filter"
          name="filter"
          type="search"
          value={query}
          onChange={(e) => filter(e.target)}
          placeholder={m.cheatsheet_filter_examples()}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-wobble-sm border-2 border-line bg-card px-[0.8rem] py-[0.4rem] placeholder:text-soft"
        />
        <span aria-hidden className="text-sm whitespace-nowrap text-soft">
          {count}
        </span>
        <span role="status" className="sr-only">
          {announced}
        </span>
      </search>
      {/* Prevent elements scrolled into view by links or Tab from landing behind the filter bar. */}
      <div ref={list} className="scroll-mt-17 [&_:is(h2,article,a,button,.scroller)]:scroll-mt-17">
        {found.size === 0 ? (
          <p className="text-soft">{m.cheatsheet_nothing()}</p>
        ) : (
          <>
            <SyntaxTables sections={sheet.sections} found={found} />
            <p className="mt-6 max-w-164 print:hidden">{m.cheatsheet_about_cards()}</p>
          </>
        )}
        {sheet.sections.map((section) => (
          <section
            key={section.id}
            aria-labelledby={section.id}
            hidden={!section.cards.some((card) => found.has(card.id))}
            className="mt-12 print:mt-8"
          >
            <h2 id={section.id} tabIndex={-1} className="mb-4">
              <RichText text={section.title} />
            </h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(26rem,100%),1fr))] gap-x-5 gap-y-[1.4rem] print:grid-cols-2 print:gap-3">
              {section.cards.map((card) => (
                <SheetCard key={card.id} card={card} isHidden={!found.has(card.id)} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
