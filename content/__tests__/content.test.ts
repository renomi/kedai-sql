import assert from 'node:assert/strict'

import { test } from 'vitest'

import { recipes } from '#content/cheatsheet/cheatsheet.ts'
import { episodes } from '#content/episodes/index.ts'

import { record } from '../../scripts/record.ts'

const blocks = episodes.flatMap((e) => e.blocks)
const drills = blocks.filter((b) => b.t === 'drill')

test('nothing of the guide got lost', () => {
  const questions = blocks.flatMap((b) => (b.t === 'questions' ? b.items : []))
  assert.deepEqual([episodes.length, questions.length, drills.length, recipes.length], [21, 117, 43, 53])
})

test('a full query in the text writes no dots into an amount', () => {
  // 90.000 means ninety in SQL. Only the drills that reject it and the texts that explain it may contain it.
  const sql = blocks.flatMap((b) =>
    b.t === 'example'
      ? b.presets.map((p) => p.sql)
      : b.t === 'walkthrough'
        ? b.steps.map((s) => s.sql)
        : b.t === 'drill'
          ? [b.solution, ...b.accept]
          : [],
  )

  for (const s of [...sql, ...recipes.map((r) => r.sql)]) assert.doesNotMatch(s, /(?<![\d.'])\d{1,3}\.000\b/, s)
})

test('every example runs, and fails only where the page says so', async () => {
  // This throws a list of all problems when an example doesn't do what its text says. It doesn't use the cache,
  // because this test is the proof.
  await record({ cache: false })
})
