import assert from 'node:assert/strict'

import { afterAll, beforeAll, test } from 'vitest'

import { episodes } from '#content/episodes/index.ts'
import type { Engine } from '#engine/core.ts'
import type { RunResult } from '#engine/types.ts'

import { createEngine } from '../../../scripts/postgres.ts'

const blocks = episodes.flatMap((e) => e.blocks)
const drills = blocks.filter((b) => b.t === 'drill')

test('episodes are numbered, and ids are unique', () => {
  const unique = (ids: string[], what: string) => assert.equal(new Set(ids).size, ids.length, what)

  assert.deepEqual(
    episodes.map((e) => e.n),
    episodes.map((_, i) => i),
  )

  unique(
    episodes.map((e) => e.id),
    'episodes',
  )

  unique(
    drills.map((d) => d.id),
    'drills',
  )

  unique(
    blocks.flatMap((b) => ('id' in b && b.t !== 'heading' && b.t !== 'drill' ? [b.id] : [])),
    'blocks',
  )

  for (const e of episodes) {
    unique(
      e.blocks.flatMap((b) => (b.t === 'heading' ? [b.id] : [])),
      `${e.id} has two sections with the same name`,
    )

    assert.ok(
      e.blocks.some((b) => b.t === 'drill'),
      `${e.id} has no drill`,
    )
  }
})

test('every episode closes with questions and then drills', () => {
  for (const e of episodes) {
    const kinds = e.blocks.map((b) => b.t)
    assert.equal(kinds.filter((t) => t === 'questions').length, 1, `${e.id} needs one set of questions`)
    if (e.id === 'last-tickets') continue // The last episode is an exam, so its drills come first.

    const questions = kinds.indexOf('questions')

    assert.ok(
      e.blocks.some((b, i) => b.t === 'heading' && b.id === 'check-yourself' && i < questions),
      `${e.id} has no heading for its questions`,
    )

    assert.match(kinds.slice(questions).join(' '), /^questions heading( drill)+ docs$/, e.id)
  }
})

test('every question has one right answer, and a hint for each wrong one', () => {
  for (const e of episodes) {
    const items = e.blocks.flatMap((b) => (b.t === 'questions' ? b.items : []))
    assert.equal(new Set(items.map((q) => q.id)).size, items.length, e.id)

    for (const q of items) {
      const key = `${e.id}/${q.id}`
      assert.equal(q.options.filter((o) => o.ok).length, 1, key)
      assert.ok(q.options.length >= 3, `${key} needs three options, or two misses leave no choice`)
      assert.equal(new Set(q.options.map((o) => o.text)).size, q.options.length, key)
      for (const o of q.options) if (!o.ok) assert.match(o.hint, /\?/, `${key}: a hint asks something`)
    }
  }
})

/** The output of the last statement on one line: `5001, paid / 5002, paid`, `UPDATE 3` or `error: …`. */
const said = ({ statements }: RunResult): string => {
  const last = statements.at(-1)!
  if (last.error) return `error: ${last.error.message}`
  if (!last.columns)
    return last.count === null || last.command.endsWith(String(last.count))
      ? last.command
      : `${last.command} ${last.count}`

  return last.rows.map((r) => r.map((c) => c ?? 'NULL').join(', ')).join(' / ')
}

let db: Engine

beforeAll(async () => {
  db = await createEngine()
})

afterAll(() => db.close())

test('Postgres agrees with the answers to the questions', async () => {
  const wrong: string[] = []

  for (const e of episodes) {
    for (const q of e.blocks.flatMap((b) => (b.t === 'questions' ? b.items : []))) {
      if (!q.proof) continue

      const key = `${e.id}/${q.id}`
      await db.reset('example')
      if (q.proof.setup)
        for (const s of (await db.run(q.proof.setup)).statements)
          if (s.error) wrong.push(`${key}: setup fails: ${s.error.message}`)

      const real = said(await db.run((q.proof.sql ?? q.sql)!))
      if (real !== q.proof.is) wrong.push(`${key}: expected “${q.proof.is}”, Postgres says “${real}”`)

      // When an option is just the value that Postgres returns, it has to be the right option.
      const named = q.options.find((o) => o.text.replaceAll('`', '') === real)
      if (named && !named.ok) wrong.push(`${key}: “${named.text}” is marked as wrong, but Postgres returns it`)
    }
  }

  assert.deepEqual(wrong, [])
})
