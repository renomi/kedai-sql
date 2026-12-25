/**
 * An everyday request next to the SQL that says the same. The lines of the query have the same order in every language,
 * but the phrases of the sentence may not. So each phrase names the line that it belongs to.
 */
type Sentence = {
  before: string
  phrases: { say: string; after: string; line: number }[]
}

export const lines = [
  {
    sql: 'SELECT id, bean, total_idr',
    text: '`SELECT` lists the columns you want to see. Put a comma between them, but not after the last one.',
  },
  { sql: 'FROM orders', text: '`FROM` says which table to look in.' },
  {
    sql: "WHERE status = 'paid'",
    text: "`WHERE` keeps the rows that match and skips the rest. `'paid'` is a piece of text, so it goes in single quotes.",
  },
  {
    sql: 'ORDER BY total_idr DESC',
    text: '`ORDER BY` sorts the rows. `DESC` is short for *descending*, so the highest price comes first. Without it, the lowest does.',
  },
  {
    sql: 'LIMIT 3;',
    text: '`LIMIT` stops after that many rows. The semicolon marks the end of the query, like the full stop after a sentence.',
  },
]

export const sentenceSql = lines.map((l) => l.sql).join('\n')

const en: Sentence = {
  before: 'Show me ',
  phrases: [
    { say: 'the number, bean and price', after: ' ', line: 0 },
    { say: 'of our orders', after: ', but ', line: 1 },
    { say: 'only the paid ones', after: ', ', line: 2 },
    { say: 'most expensive first', after: ', and ', line: 3 },
    { say: 'just the top three', after: '.', line: 4 },
  ],
}

const id: Sentence = {
  before: 'Tampilin ',
  phrases: [
    { say: 'nomor, kopi, dan harga', after: ' ', line: 0 },
    { say: 'dari pesanan kita', after: ', tapi ', line: 1 },
    { say: 'yang udah dibayar aja', after: ', ', line: 2 },
    { say: 'mulai dari yang paling mahal', after: ', dan ', line: 3 },
    { say: 'cukup tiga teratas', after: '.', line: 4 },
  ],
}

export const sentence = { en, id }
