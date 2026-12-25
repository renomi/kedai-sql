import assert from 'node:assert/strict'

import { afterAll, beforeAll, test } from 'vitest'

import type { Engine } from '#engine/core.ts'
import { highlightSql } from '#engine/highlight.ts'
import { splitStatements, stripComments } from '#engine/sql.ts'
import type { DrillSpec, Verdict } from '#engine/types.ts'

import { createEngine } from '../../scripts/postgres.ts'

let db: Engine

beforeAll(async () => {
  db = await createEngine()
})

afterAll(() => db.close())

test('splits like psql: quotes, comments and dollar quoting hide semicolons', () => {
  const sql = `SELECT ';' AS a; -- not; here\n/* nor; /* nested; */ here; */ SELECT $x$;$x$, ";" FROM t;;\n  `

  assert.deepEqual(
    splitStatements(sql).map((s) => s.text),
    [`SELECT ';' AS a`, `SELECT $x$;$x$, ";" FROM t`],
  )

  assert.deepEqual(splitStatements(`SELECT 'it''s; ok'; SELECT E'\\';'`).length, 2)
  assert.equal(stripComments(`SELECT '--x' -- y`).trim(), `SELECT '--x'`)
})

test('gives a long name one colour, also when it ends like a keyword', () => {
  const name = `${'x'.repeat(64)}order`
  assert.deepEqual(highlightSql(`SELECT 1 AS ${name}`).at(-1), ` ${name}`)
})

test('prints values the way psql does', async () => {
  await db.reset('example')

  const { statements } =
    await db.run(`SELECT 9007199254740993 AS big, NULL::text AS n, true AS t, '{"a": 1}'::jsonb AS j,
    ARRAY[1,2] AS arr, '2026-11-01T02:15:00Z'::timestamptz AS ts, 5 / 2.0 AS d`)

  assert.deepEqual(statements[0]!.rows, [
    ['9007199254740993', null, 't', '{"a": 1}', '{1,2}', '2026-11-01 02:15:00+00', '2.5000000000000000'],
  ])

  assert.equal(statements[0]!.columns![0]!.type, 'bigint')
})

test('reports errors on the reader’s line and carries on', async () => {
  await db.reset('example')

  const { statements } = await db.run(
    `SELECT 1;\n-- comment\nSELECT\n  nope FROM orders;\nSELECT count(*) FROM orders;`,
  )

  assert.equal(statements[1]!.error!.line, 4)
  assert.deepEqual(statements[2]!.rows, [['20']])
})

test('counts writes, and a reset undoes them along with roles and settings', async () => {
  await db.reset('example')

  const { statements } = await db.run(
    `UPDATE orders SET attempts = 2 WHERE id < 5004; SET ROLE app_user; SET timezone = 'Asia/Jakarta'; BEGIN;`,
  )

  assert.equal(statements[0]!.command, 'UPDATE')
  assert.equal(statements[0]!.count, 3)
  await db.reset('example')
  const after = await db.run(`SELECT sum(attempts), current_user, current_setting('timezone') FROM orders`)
  assert.deepEqual(after.statements[0]!.rows, [['20', 'postgres', 'UTC']])
})

test('a role from an example doesn’t reach the playground, which keeps its own', async () => {
  const run = async (sql: string) => {
    const { statements } = await db.run(sql)

    assert.deepEqual(
      statements.flatMap((s) => s.error?.message ?? []),
      [],
    )

    return statements.at(-1)!.rows
  }

  await db.enter('playground')
  await run('CREATE TABLE mine (id int); INSERT INTO mine VALUES (1);')

  // The example “An analyst who can look but not touch” in episode 17.
  await db.reset('example')
  await run('GRANT SELECT ON orders, roasteries TO analyst;')
  await run(`SET ROLE analyst; SET timezone = 'Asia/Jakarta'; SELECT count(*) AS orders FROM orders;`)

  await db.enter('playground')
  assert.deepEqual(await run('SELECT count(*) FROM orders;'), [['20']])
  assert.deepEqual(await run('CREATE TABLE more (id int); SELECT * FROM mine;'), [['1']])
  assert.deepEqual(await run(`SELECT current_user, current_setting('timezone');`), [['postgres', 'UTC']])

  await run(`SET ROLE app_user; SET app.roastery_id = '2';`)
  await db.enter('playground')
  assert.deepEqual(await run(`SELECT current_user, current_setting('app.roastery_id');`), [['app_user', '2']])
})

const drill: DrillSpec = {
  solution: `SELECT id, total_idr / 1000.0 FROM orders WHERE status = 'pending'`,
  hidden: `UPDATE orders SET status = 'pending' WHERE id = 5001;`,
}

/** Strip verbose result rows from a verdict when asserting only status and metadata. */
const short = (v: Verdict) => {
  const { result: _, ...rest } = v as Verdict & { result?: unknown }

  return rest
}

test('grades by result, not by spelling', async () => {
  const ok = await db.grade(
    drill,
    `select o.id, round(total_idr * 0.001, 1) as thousands from orders o where not (status <> 'pending') order by 2`,
  )

  assert.deepEqual(short(ok), { ok: true, code: 'correct', reordered: false })
  const hardCoded = await db.grade(drill, `SELECT id, total_idr / 1000.0 FROM orders WHERE id IN (5005, 5014, 5019)`)
  assert.ok(hardCoded.code === 'mismatch' && hardCoded.dataset === 'hidden')
  const broken = await db.grade(drill, `SELECT id, thousands\nFROM orders\nWHERE nope`)
  assert.ok(broken.code === 'postgres-error')
  assert.deepEqual([broken.dataset, broken.error.line], ['visible', 1])

  // Only the status value in the hidden rows cannot be cast to a number.
  const surprised = await db.grade(
    drill,
    `SELECT id, total_idr / 1000.0 FROM orders WHERE status = 'pending' AND (id <> 5001 OR status::int = 1)`,
  )

  assert.ok(surprised.code === 'postgres-error' && surprised.dataset === 'hidden')
  const wrong = await db.grade(drill, `SELECT id, total_idr / 1000.0 FROM orders WHERE status = 'refunded'`)
  assert.ok(wrong.code === 'mismatch' && wrong.dataset === 'visible' && wrong.difference.code === 'rows')

  assert.deepEqual(
    [wrong.difference.missing, wrong.difference.extra, wrong.difference.sample.missing.length],
    [3, 2, 3],
  )

  assert.deepEqual(await db.grade(drill, '-- nothing'), { ok: false, code: 'empty' })

  // Key order is insignificant in JSON, even though the `json` type preserves input order.
  const json = {
    ...drill,
    solution: `SELECT json_build_object('id', 1, 'bean', json_build_object('kg', 2, 'name', 'Gayo'))`,
  }

  const otherKeys = await db.grade(
    json,
    `SELECT json_build_object('bean', json_build_object('name', 'Gayo', 'kg', 2), 'id', 1)`,
  )

  assert.ok(otherKeys.ok)

  const otherValue = await db.grade(
    json,
    `SELECT json_build_object('bean', json_build_object('name', 'Gayo', 'kg', 3), 'id', 1)`,
  )

  assert.equal(otherValue.ok, false)
})

test('says how the shape of an answer differs', async () => {
  const difference = async (spec: DrillSpec, sql: string) => {
    const v = await db.grade(spec, sql)
    assert.ok(v.code === 'mismatch', v.code)

    return v.difference
  }

  assert.deepEqual(await difference(drill, `UPDATE orders SET attempts = 1`), { code: 'no-result' })

  assert.deepEqual(await difference({ ...drill, solution: `SELECT id, status FROM orders` }, `SELECT id FROM orders`), {
    code: 'column-count',
    expected: ['id', 'status'],
    got: 1,
  })

  const ordered = { ...drill, ordered: true, solution: `SELECT id FROM orders ORDER BY id DESC` }
  assert.deepEqual(await difference(ordered, `SELECT id FROM orders ORDER BY id`), { code: 'order' })
})

test('cuts a long result for the page, but compares all of it', async () => {
  const everything = `SELECT o.id, o.total_idr FROM orders o, products p, roasteries r`
  const v = await db.grade({ ...drill, solution: 'SELECT id, total_idr FROM orders' }, everything)
  assert.ok(v.code === 'mismatch' && v.difference.code === 'rows')
  const all = v.result.statements[0]!.count!
  assert.ok(all > 200)
  assert.deepEqual([v.difference.missing, v.difference.extra], [0, all - 20])
  assert.equal(v.result.statements[0]!.rows.length, 200)
})

test('names the text rule that an answer breaks', async () => {
  const rules: DrillSpec = { ...drill, text: [{ must: 'status' }, { mustNot: '\\blimit\\b' }] }
  assert.deepEqual(await db.grade(rules, `SELECT 1 -- status`), { ok: false, code: 'text-rule', rule: 0 })

  assert.deepEqual(
    await db.grade(rules, `SELECT id, total_idr / 1000.0 FROM orders WHERE status = 'pending' LIMIT 3`),
    { ok: false, code: 'text-rule', rule: 1 },
  )

  assert.ok((await db.grade(rules, drill.solution)).ok)
})

test('looks for an index in the plan', async () => {
  const indexed: DrillSpec = {
    ...drill,
    setup: 'CREATE INDEX by_bean ON orders (bean);',
    planUses: 'by_bean',
    solution: `SELECT id FROM orders WHERE bean = 'Gayo'`,
    hidden: '',
  }

  assert.ok((await db.grade(indexed, indexed.solution)).ok)
  assert.ok((await db.grade(indexed, `BEGIN; ${indexed.solution}; COMMIT;`)).ok)
  assert.equal((await db.grade(indexed, `SELECT id FROM orders WHERE bean || '' = 'Gayo'`)).code, 'wrong-plan')

  // Query plans for these answers depend on objects created by earlier statements.
  const gayo = `SELECT id FROM orders WHERE bean = 'Gayo'`
  assert.ok((await db.grade(indexed, `CREATE VIEW v AS ${gayo}; -- mine\nSELECT id FROM v -- all\n;`)).ok)
  assert.ok((await db.grade(indexed, `PREPARE q AS ${gayo}; EXECUTE q`)).ok)
  assert.equal((await db.grade(indexed, `CREATE TEMP TABLE t AS ${gayo}; SELECT id FROM t`)).code, 'wrong-plan')

  // Postgres cannot EXPLAIN a FETCH; treat it as a wrong plan rather than a crash that costs the reader their playground.
  const fetched = `BEGIN; DECLARE c CURSOR FOR ${gayo}; FETCH ALL FROM c; COMMIT`
  assert.equal((await db.grade(indexed, fetched)).code, 'wrong-plan')
})

test('blames the columns only when they can be the mistake', async () => {
  const latest: DrillSpec = {
    solution: `SELECT id, status FROM orders WHERE bean IS NULL ORDER BY created_at DESC LIMIT 1`,
    hidden: `UPDATE orders SET created_at = '2026-12-01T09:00:00Z' WHERE id = 5006;`,
  }

  const rows = async (sql: string) => {
    const v = await db.grade(latest, sql)
    assert.ok(v.code === 'mismatch' && v.difference.code === 'rows')

    return [v.dataset, v.difference.expectedColumns]
  }

  assert.deepEqual(await rows(`SELECT id, status FROM orders WHERE bean IS NULL ORDER BY id DESC LIMIT 1`), [
    'hidden',
    undefined,
  ])

  assert.deepEqual(await rows(`SELECT id, status FROM orders WHERE bean IS NULL ORDER BY created_at LIMIT 1`), [
    'visible',
    undefined,
  ])

  assert.deepEqual(await rows(`SELECT id, bean FROM orders WHERE bean IS NULL ORDER BY created_at DESC LIMIT 1`), [
    'visible',
    ['id', 'status'],
  ])
})

test('accepts the columns in another order, but not under the wrong name', async () => {
  const swapped = await db.grade(
    drill,
    `SELECT total_idr / 1000.0 AS thousands, id FROM orders WHERE status = 'pending'`,
  )

  assert.deepEqual(short(swapped), { ok: true, code: 'correct', reordered: true })

  const prices = {
    ...drill,
    solution: `SELECT roastery_id, min(price_idr) AS lowest, max(price_idr) AS highest FROM products GROUP BY 1`,
  }

  const byName = await db.grade(
    prices,
    `SELECT max(price_idr) AS highest, roastery_id, min(price_idr) AS lowest FROM products GROUP BY 2`,
  )

  assert.ok(byName.ok)

  // Columns are reordered and one roastery is missing; report one missing row rather than failing every row by position
  // and misleading the reader.
  const incomplete = await db.grade(
    prices,
    `SELECT max(price_idr) AS highest, roastery_id, min(price_idr) AS lowest FROM products WHERE roastery_id <> 1 GROUP BY 2`,
  )

  assert.ok(incomplete.code === 'mismatch' && incomplete.difference.code === 'rows')
  assert.deepEqual([incomplete.difference.missing, incomplete.difference.extra], [1, 0])

  const mixedUp = await db.grade(
    prices,
    `SELECT roastery_id, max(price_idr) AS lowest, min(price_idr) AS highest FROM products GROUP BY 1`,
  )

  assert.equal(mixedUp.ok, false)

  // The probe inspects values stored in specific columns, so swapping them must fail.
  const write = {
    ...drill,
    solution: `INSERT INTO order_items VALUES (5002, 5, 3, 90000)`,
    probe: `SELECT qty, product_id FROM order_items WHERE order_id = 5002 AND unit_idr = 90000`,
  }

  assert.equal((await db.grade(write, `INSERT INTO order_items VALUES (5002, 3, 5, 90000)`)).ok, false)
})

test('an atomic drill refuses an answer that a crash can cut in half', async () => {
  const both: DrillSpec = {
    ...drill,
    atomic: true,
    hidden: `UPDATE inventory SET bags = 20 WHERE product_id = 1;`,
    solution: `BEGIN; UPDATE inventory SET bags = bags - 1 WHERE product_id = 1; UPDATE orders SET status = 'shipped' WHERE id = 5020; COMMIT`,
    probe: `SELECT (SELECT bags FROM inventory WHERE product_id = 1), (SELECT status FROM orders WHERE id = 5020)`,
  }

  const cut = await db.grade(
    both,
    `UPDATE inventory SET bags = bags - 1 WHERE product_id = 1; UPDATE orders SET status = 'shipped' WHERE id = 5020`,
  )

  assert.deepEqual(short(cut), { ok: false, code: 'half-done', after: 1 })

  for (const sql of [
    both.solution,
    `SELECT 1; ${both.solution}; SELECT 2`,
    `WITH a AS (UPDATE inventory SET bags = bags - 1 WHERE product_id = 1) UPDATE orders SET status = 'shipped' WHERE id = 5020`,
  ]) {
    assert.ok((await db.grade(both, sql)).ok, sql)
  }
})
