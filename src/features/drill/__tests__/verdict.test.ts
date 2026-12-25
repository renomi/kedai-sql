import { afterEach, expect, test } from 'vitest'

import { locales, overwriteGetLocale } from '@/i18n/paraglide/runtime'
import type { Dataset, Difference, RunResult, Verdict } from '@engine/types'
import { type Drill, plain, type Rich } from '@generated'

import { explain } from '../verdict'

const result: RunResult = { statements: [], ms: 1 }

const feedback: Drill['feedback'] = {
  hidden: ['There is one more roastery.'],
  text: [['No subquery, please.'], ['Use ', { t: 'code', text: 'FOR UPDATE' }, '.']],
  plan: ['The index is not used.'],
}

const sample = { columns: [], missing: [], extra: [] }

/** Exhaustive map of every `Difference` code; TypeScript fails if the engine adds a new one. */
const differences: { [C in Difference['code']]: Extract<Difference, { code: C }> } = {
  'no-result': { code: 'no-result' },
  'column-count': { code: 'column-count', expected: ['name', 'price'], got: 1 },
  order: { code: 'order' },
  rows: { code: 'rows', missing: 1, extra: 2, sample },
}

const verdicts: { [C in Verdict['code']]: Extract<Verdict, { code: C }> } = {
  correct: { ok: true, code: 'correct', reordered: true, result },
  empty: { ok: false, code: 'empty' },
  'text-rule': { ok: false, code: 'text-rule', rule: 1 },
  'postgres-error': {
    ok: false,
    code: 'postgres-error',
    dataset: 'visible',
    error: { message: 'column "nme" does not exist', line: 2, hint: 'Perhaps you meant "name".' },
  },
  mismatch: { ok: false, code: 'mismatch', dataset: 'visible', difference: differences.rows, result },
  'half-done': { ok: false, code: 'half-done', after: 1, result },
  'wrong-plan': { ok: false, code: 'wrong-plan', result },
}

const mismatch = (difference: Difference, dataset: Dataset = 'visible'): Verdict => ({
  ...verdicts.mismatch,
  dataset,
  difference,
})

const every = [
  ...Object.values(verdicts),
  ...Object.values(differences).flatMap((d) => [mismatch(d), mismatch(d, 'hidden')]),
]

/** Serializes `Rich` text back into author markup. */
const written = (rich: Rich) =>
  rich.map((x) => (typeof x === 'object' && x.t === 'code' ? `\`${x.text}\`` : plain([x]))).join('')

const say = (verdict: Verdict) => {
  const { title, text } = explain(verdict, feedback)

  return [title, ...text.map(written)].join(' ')
}

afterEach(() => overwriteGetLocale(() => 'en'))

test.each(locales)('there is a sentence for every verdict in %s', (locale) => {
  overwriteGetLocale(() => locale)
  const said = every.map(say)

  for (const text of said) {
    expect(text).not.toMatch(/undefined|\[object|drill_|\{|\s\s|\s\./)
    expect(text).toMatch(/\.$/)
  }

  expect(new Set(said).size, 'each verdict says something else').toBe(every.length - 1)
})

test('the English sentences are short and say what to do next', () => {
  overwriteGetLocale(() => 'en')
  expect(say(verdicts.empty)).toBe('Not yet. Write a query first, then check it.')
  expect(say(verdicts['text-rule'])).toBe('Not yet. Use `FOR UPDATE`.')
  expect(say(verdicts['wrong-plan'])).toBe('Not yet. The index is not used.')

  expect(say(verdicts['postgres-error'])).toBe(
    'Not yet. Postgres rejected this (line 2): column "nme" does not exist Hint: Perhaps you meant "name".',
  )

  expect(say({ ...verdicts['postgres-error'], dataset: 'hidden' })).toBe(
    'Almost. This fits the rows you can see, but not a second dataset. There is one more roastery. There, Postgres rejected it: column "nme" does not exist Hint: Perhaps you meant "name".',
  )

  expect(say(verdicts['half-done'])).toBe(
    'Not yet. The result is right, as long as nothing goes wrong on the way. If the server stops after statement 1, only a part is saved. Write one statement, or put them all between `BEGIN` and `COMMIT`.',
  )

  expect(say(mismatch(differences['no-result']))).toBe('Not yet. This ran, but it returned no result set.')
  expect(say(mismatch(differences['column-count']))).toBe('Not yet. Expected 2 columns (`name, price`), got 1.')

  expect(say(mismatch(differences.order))).toBe('Not yet. The rows are right, but the order is not.')
  expect(say(mismatch(differences.rows))).toBe('Not yet. 1 row missing and 2 rows that should not be there.')
  expect(say(mismatch({ ...differences.rows, extra: 0 }))).toBe('Not yet. 1 row missing.')

  expect(say(mismatch({ ...differences.rows, missing: 0, expectedColumns: ['name', 'price'] }))).toBe(
    'Not yet. 2 rows that should not be there. The columns should be `name, price`.',
  )

  expect(say(mismatch(differences.rows, 'hidden'))).toBe(
    'Almost. This fits the rows you can see, but not a second dataset. There is one more roastery. There you have 1 row missing and 2 rows that should not be there.',
  )

  expect(say(verdicts.correct)).toBe(
    'Correct, on both datasets. Your columns are in a different order than in the task. That makes no difference here.',
  )

  expect(explain({ ...verdicts.correct, reordered: false }, feedback).text).toEqual([])
})

test('the words of Postgres are marked as English', () => {
  overwriteGetLocale(() => 'id')
  const [first] = explain(verdicts['postgres-error'], feedback).text
  expect(first?.at(-1)).toEqual({ t: 'english', c: ['column "nme" does not exist'] })
})
