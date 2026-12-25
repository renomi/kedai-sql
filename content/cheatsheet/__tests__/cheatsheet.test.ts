import assert from 'node:assert/strict'

import { afterAll, beforeAll, describe, test } from 'vitest'

import { cheatsheet, recipes } from '#content/cheatsheet/cheatsheet.ts'
import { episodes } from '#content/episodes/index.ts'
import type { Engine } from '#engine/core.ts'

import { createEngine } from '../../../scripts/postgres.ts'

test('ids are unique, episodes exist, and lines fit on a card', () => {
  const ids = [...cheatsheet, ...recipes].map((x) => x.id)
  assert.equal(new Set(ids).size, ids.length)

  for (const r of recipes) {
    assert.ok(
      episodes.some((e) => e.id === r.ep),
      `${r.id}: no episode ${r.ep}`,
    )

    assert.equal(/\$\d/.test(r.sql), r.params !== undefined, `${r.id}: params and placeholders do not match`)
    for (const line of r.sql.split('\n')) assert.ok(line.length <= 50, `${r.id}: this line is too long: ${line}`)
  }
})

/**
 * Some lines of the table are shorter than the SQL on their card. For those, this is the statement that proves the
 * line.
 */
const shorter: Record<string, string> = {
  'A full query': `SELECT status, count(*) FROM orders WHERE total_idr > 0 GROUP BY status HAVING count(*) > 1 ORDER BY status LIMIT 3`,
  'Has no value': 'SELECT id FROM orders WHERE bean IS NULL',
  'Average, min, max': 'SELECT avg(total_idr), min(total_idr), max(total_idr) FROM orders',
  'The last 30 days': `SELECT id FROM orders WHERE created_at >= now() - interval '30 days'`,
  'Remove a table': 'DROP TABLE shipments',
  'Running total': 'SELECT sum(total_idr) OVER (ORDER BY id) FROM orders',
  'Previous row': 'SELECT lag(created_at) OVER (ORDER BY id) FROM orders',
}

test('the syntax table shows only SQL that a card or a statement below runs', () => {
  const tidy = (sql: string) => sql.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')')
  const wants = recipes.flatMap((r) => r.syntax.map(([want]) => want))
  assert.equal(new Set(wants).size, wants.length)

  for (const r of recipes) {
    assert.ok(r.syntax.length > 0, `${r.id}: no line in the table`)

    for (const [want, sql] of r.syntax) {
      for (const line of sql.split('\n')) assert.ok(line.length <= 40, `${want}: this line is too long: ${line}`)

      // Look for the parts between the “…” in the same order.
      const source = tidy(shorter[want] ?? r.sql)
      let at = 0

      for (const part of tidy(sql)
        .split('…')
        .map((x) => x.trim())
        .filter(Boolean)) {
        const found = source.indexOf(part, at)
        assert.ok(found >= 0, `${want}: “${part}” is not in the SQL of ${r.id}`)
        at = found + part.length
      }
    }
  }
})

describe('with Postgres', () => {
  let db: Engine

  beforeAll(async () => {
    db = await createEngine()
  })

  afterAll(() => db.close())

  test('every recipe runs on the Kedai tables, and a query finds something', async () => {
    const problems: string[] = []

    for (const r of recipes) {
      await db.reset('example')
      const { statements } = await db.run(r.sql, r.params)

      for (const s of statements) {
        if (s.error) problems.push(`${r.id}: ${s.error.message}`)
        else if (s.columns && s.rows.length === 0) problems.push(`${r.id}: no rows`)
      }
    }

    assert.deepEqual(problems, [])
  })

  test('the statements behind the shorter forms run', async () => {
    await db.reset('example')
    for (const sql of Object.values(shorter))
      assert.deepEqual(
        (await db.run(sql)).statements.map((s) => s.error?.message),
        [undefined],
        sql,
      )
  })
})
