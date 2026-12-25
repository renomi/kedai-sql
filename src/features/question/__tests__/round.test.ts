import { expect, test } from 'vitest'

import type { Episode } from '@generated'
import transactions from '@generated/en/episodes/transactions.json' with { type: 'json' }

import { askAgain, begin, beginAgain, dotOf, goOn, keyOfAsked, markAnswer, type Round, shuffled } from '../round'

const items = (transactions as unknown as Episode).blocks
  .flatMap((b) => (b.t === 'questions' ? b.items : []))
  .map((question) => ({ episode: 'transactions', question }))

const keys = items.map(keyOfAsked)
const review = { step: 0, due: 0 }
const dots = (round: Round) => round.order.map((asked) => dotOf(round, asked))
const answerRight = (round: Round) => markAnswer(round, keyOfAsked(round.now!.asked), true)
const sorted = (texts: unknown[]) => texts.map((t) => JSON.stringify(t)).toSorted()

test('a first visit asks everything in the order of the build', () => {
  const round = begin(items)
  expect(round.order).toEqual(items)
  expect(round.now).toEqual({ asked: items[0], options: items[0]!.question.options })
  expect(dots(round)).toEqual(['now', ...items.slice(1).map(() => 'open')])
})

test('answers of an earlier visit go first, and the round goes on after them', () => {
  const questions = { [keys[2]!]: { answered: true }, [keys[4]!]: { answered: true, review } }
  const round = begin(items, questions)
  expect(round.order.slice(0, 3).map(keyOfAsked)).toEqual([keys[2], keys[4], keys[0]])
  expect(dots(round).slice(0, 4)).toEqual(['right', 'late', 'now', 'open'])
})

test('the round only goes on after the right answer', () => {
  let round = begin(items)
  round = markAnswer(round, keys[0]!, false)
  expect(goOn(round).now?.asked, 'a wrong answer does not finish a question').toBe(items[0])
  round = askAgain(markAnswer(round, keys[0]!, false))
  expect(round.now?.asked).toBe(items[0])
  expect(round.missed, 'two misses count once').toEqual([keys[0]])
  round = goOn(answerRight(round))
  expect(round.now?.asked).toBe(items[1])
  expect(dots(round).slice(0, 3)).toEqual(['late', 'now', 'open'])
  for (const _ of items.slice(1)) round = goOn(answerRight(round))
  expect(round.now).toBeNull()
  expect(round.right).toHaveLength(items.length)
  expect(dots(round).slice(1)).toEqual(items.slice(1).map(() => 'right'))
})

test('a new order loses no question and no option', () => {
  expect(sorted(shuffled(keys))).toEqual(sorted(keys))
  const mixed = begin(items, {}, true)
  expect(sorted(mixed.order)).toEqual(sorted(items))
  let round = beginAgain(items, true, 3)
  expect(round).toMatchObject({ right: [], missed: [], turn: 3 })

  for (const _ of items) {
    expect(sorted(round.now!.options)).toEqual(sorted(round.now!.asked.question.options))
    round = goOn(answerRight(round))
  }

  expect(round.now).toBeNull()
})
