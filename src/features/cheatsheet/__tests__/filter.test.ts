import { describe, expect, test } from 'vitest'

import { type CheatSheet, plain } from '@generated'
import en from '@generated/en/cheatsheet.json'
import id from '@generated/id/cheatsheet.json'

import { entriesOf, filterSheet } from '../filter'

const search = (sheet: CheatSheet) => {
  const cards = new Map(sheet.sections.flatMap((s) => s.cards).map((card) => [card.id, card]))
  const entries = entriesOf(sheet)

  return {
    entries,
    find: (query: string) => [...filterSheet(entries, query).keys()],
    /** Line labels kept in the syntax table by the filter. */
    lines: (query: string) =>
      [...filterSheet(entries, query)].flatMap(([card, shown]) =>
        shown.map((i) => plain(cards.get(card)!.syntax[i]!.want)),
      ),
  }
}

describe('the English sheet', () => {
  const { entries, find, lines } = search(en as CheatSheet)

  test('one line of a card is enough when that line has the word', () => {
    expect(lines('avg')).toEqual(['Average, min, max'])
  })

  test('short words are whole words', () => {
    expect(find('or')).toContain('and-or')
    expect(find('or').length).toBeLessThan(12)
  })

  test('it keeps up while somebody types', () => {
    expect(find('part')).toContain('partial-index')
    expect(find('up').length).toBeGreaterThan(0)
    expect(find('upd')).toContain('change-row')
    expect(find('idr').length).toBeGreaterThan(0)
  })

  test('two words that belong together', () => {
    const together = entries.filter((e) => e.main.includes('group by')).map((e) => e.id)
    expect(find('group by').toSorted()).toEqual(together.toSorted())
  })

  test('words that only the explanation has', () => {
    expect(find('serial')).toEqual(['create-table'])
    expect(find('offset')).toEqual(['next-page'])
  })

  test('a habit finds the card that replaces it', () => {
    expect(find('not in')).toContain('not-exists')
    expect(find('between')).toContain('one-month')
    expect(find('select *')).toContain('pick-rows')
  })

  test('a straight apostrophe finds a curly one', () => {
    expect(entries.some((e) => e.all.includes("don't"))).toBe(true)
    expect(find("don't").length).toBeGreaterThan(0)
  })

  test.each(['(', '$1'])('the sign %s is not read as a regular expression', (sign) => {
    expect(find(sign).length).toBeGreaterThan(0)
  })
})

test('the Indonesian sheet finds SQL and the English words, too', () => {
  const { find } = search(id as CheatSheet)
  expect(find('upsert')).toEqual(search(en as CheatSheet).find('upsert'))
  expect(find('newest')).toContain('pick-rows')
})
