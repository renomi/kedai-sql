import { type Card, type CheatSheet, plain } from '@generated'

const tidy = (...parts: string[]) =>
  parts
    .join(' ')
    .toLowerCase()
    .replaceAll('’', "'")
    .replace(/[`\s]+/g, ' ')

type Entry = {
  id: string
  /** Section and card titles, search words, and SQL. */
  main: string
  /** Same as `main`, plus the explanation. */
  all: string
  /** Text of each syntax-table line on the card. */
  lines: string[]
}

export const entriesOf = (sheet: Pick<CheatSheet, 'sections'>): Entry[] =>
  sheet.sections.flatMap(({ title, cards }) =>
    cards.map((card: Card) => {
      const lines = card.syntax.map(({ want, sql }) => tidy(plain(want), sql))
      const main = tidy(plain(title), plain(card.title), card.words, ...lines, card.sql)

      return { id: card.id, main, all: tidy(main, plain(card.note), plain(card.instead ?? [])), lines }
    }),
  )

/**
 * Matches from a word boundary: “part” matches “partition”, not “apart”.
 * When `whole` is true, 1-2 character terms must match a whole word so “or” does not match “order”.
 */
const finder = (word: string, whole: boolean): RegExp =>
  new RegExp(
    (/^\w/.test(word) ? '(?<!\\w)' : '') +
      RegExp.escape(word) +
      (whole && /(^|\W)\w{1,2}$/.test(word) ? '(?!\\w)' : ''),
  )

/**
 * Returns matching card IDs mapped to their matching syntax-table line indices.
 * Tries stronger matches first, searching explanations only when no title, search word, or SQL matches.
 */
export function filterSheet(entries: Entry[], query: string): Map<string, number[]> {
  const words = tidy(query).trim().split(' ').filter(Boolean)

  const show = (entry: Entry, hit: (text: string) => boolean): [string, number[]] => {
    const best = entry.lines.flatMap((line, i) => (hit(line) ? [i] : []))

    return [entry.id, best.length > 0 ? best : [...entry.lines.keys()]]
  }

  if (words.length === 0) return new Map(entries.map((entry) => show(entry, () => true)))

  for (const part of ['main', 'all'] as const) {
    for (const whole of [true, false]) {
      // Try the full phrase first (so “not in” matches adjacently) before matching individual words.
      for (const terms of words.length > 1 ? [[words.join(' ')], words] : [words]) {
        const finders = terms.map((term) => finder(term, whole))
        const hit = (text: string) => finders.every((f) => f.test(text))
        const found = entries.filter((entry) => hit(entry[part]))
        if (found.length > 0) return new Map(found.map((entry) => show(entry, hit)))
      }
    }
  }

  // Fallback: substring match anywhere so “idr” matches `total_idr`.
  const hit = (text: string) => words.every((word) => text.includes(word))

  return new Map(entries.filter((entry) => hit(entry.all)).map((entry) => show(entry, hit)))
}
