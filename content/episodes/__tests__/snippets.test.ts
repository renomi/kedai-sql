import assert from 'node:assert/strict'

import { PGlite, type ParserOptions } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'
import { Kysely, PostgresDialect } from 'kysely'
import { DatabaseError, type Client, type Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, test } from 'vitest'

import * as writes from '#content/episodes/01-writes/snippets.ts'
import * as grouping from '#content/episodes/02-grouping/snippets.ts'
import * as search from '#content/episodes/03-search/snippets.ts'
import * as joins from '#content/episodes/04-joins/snippets.ts'
import * as fanOut from '#content/episodes/05-fan-out/snippets.ts'
import * as schema from '#content/episodes/06-schema/snippets.ts'
import * as reports from '#content/episodes/07-reports/snippets.ts'
import * as windows from '#content/episodes/08-windows/snippets.ts'
import * as nulls from '#content/episodes/09-nulls/snippets.ts'
import * as ctes from '#content/episodes/10-ctes/snippets.ts'
import * as transactions from '#content/episodes/11-transactions/snippets.ts'
import * as locks from '#content/episodes/12-locks/snippets.ts'
import * as jsonb from '#content/episodes/13-jsonb/snippets.ts'
import * as procedures from '#content/episodes/14-procedures/snippets.ts'
import * as indexes from '#content/episodes/15-indexes/snippets.ts'
import * as explain from '#content/episodes/16-explain/snippets.ts'
import * as migrations from '#content/episodes/17-migrations/snippets.ts'
import * as operations from '#content/episodes/18-operations/snippets.ts'
import * as toolbox from '#content/episodes/19-toolbox/snippets.ts'
import { episodes } from '#content/episodes/index.ts'

import { seed } from '../../../scripts/postgres.ts'

// The TypeScript on the page talks to `pg`. Here, a thin adapter answers from PGlite instead. It converts values in the
// same way as `pg`: BIGINT and NUMERIC arrive as strings, and TIMESTAMPTZ as a Date.
type QueryConfig = {
  text: string
  values?: unknown[]
  rowMode?: 'array'
  types?: { getTypeParser(oid: number, format: 'text'): (value: string) => unknown }
}

const BIGINT = 20
const NUMERIC = 1700
const CONVERTED = [BIGINT, NUMERIC, 1082, 1114, 1184]

let db: PGlite
let pool: Pool

function adapter(): Pool {
  const query = async (q: string | QueryConfig, params?: unknown[]) => {
    const config = typeof q === 'string' ? { text: q } : q
    const parsers: ParserOptions = { [BIGINT]: (v) => v, [NUMERIC]: (v) => v }
    if (config.types) for (const oid of CONVERTED) parsers[oid] = config.types.getTypeParser(oid, 'text')

    try {
      const result = await db.query(config.text, params ?? config.values ?? [], {
        parsers,
        ...(config.rowMode && { rowMode: config.rowMode }),
      })

      return {
        rows: result.rows,
        rowCount: result.affectedRows ?? result.rows.length,
        command: config.text.trim().split(/\s/)[0]!.toUpperCase(),
        fields: result.fields,
      }
    } catch (e) {
      const { message, code, constraint } = e as Error & { code?: string; constraint?: string }
      throw Object.assign(new DatabaseError(message, 0, 'error'), { code, constraint })
    }
  }

  return { query, connect: async () => ({ query, release() {} }), end: async () => {} } as unknown as Pool
}

beforeAll(async () => {
  db = await PGlite.create({ extensions: { pg_trgm, vector } })
  await db.exec(seed.schema)
  await db.exec(seed.rows)
  pool = adapter()
})

afterAll(() => db.close())

test('typed-query', async () => {
  const rows = await writes.example(pool)
  assert.equal(rows[0]!.id + 1, '50011')
  assert.equal(typeof rows[0]!.total_idr, 'number')
  assert.ok(rows[0]!.created_at instanceof Date)
})

test('count-is-a-string', async () => {
  const totals = await grouping.example(pool)
  assert.equal(totals[0]!.rupiah, 1210000n)
  assert.equal(typeof totals[0]!.orders, 'number')
})

test('safe-search', async () => {
  const find = async (q: string, sort = 'newest') => (await search.searchOrders(pool, { q, sort })).rows
  assert.equal((await find('')).length, 20)
  assert.ok((await find('kintamani')).length > 0)
  assert.equal((await find('%')).length, 0, 'a percent sign is a letter here, not a pattern')
  assert.deepEqual(await find('', 'id; DROP TABLE orders'), await find(''))
  const prices = (await find('', 'price')).map((r) => r.total_idr)

  assert.deepEqual(
    prices,
    prices.toSorted((a, b) => b - a),
  )
})

test('left-join-types', async () => {
  const [byHand, byKysely] = await joins.example(pool)
  assert.ok(byHand!.some((r) => r.order_id === null))
  assert.equal(byHand!.length, byKysely!.length)
})

test('fan-out-ts', () => {
  const { wrong, right } = fanOut.example({ id: 5001, totalIdr: 145000, items: ['a', 'b'], shipments: ['x', 'y'] })
  assert.equal(wrong, 580000)
  assert.deepEqual(right, { totalIdr: 145000, items: 2, shipments: 2 })
})

test('constraint-errors', async () => {
  assert.deepEqual(await schema.signUp(pool, 'new@example.com', 'newbie'), { ok: true })

  assert.deepEqual(await schema.signUp(pool, 'new@example.com', 'other'), {
    ok: false,
    message: 'This email already has an account.',
  })

  assert.deepEqual(await schema.signUp(pool, 'other@example.com', 'newbie'), {
    ok: false,
    message: 'This handle is taken.',
  })

  await db.query(`DELETE FROM customers WHERE handle = 'newbie'`)
})

test('report-types', async () => {
  const days = await reports.dailyRevenue(pool, 'Asia/Jakarta')
  assert.match(days[0]!.day, /^\d{4}-\d\d-\d\d$/)

  // Node writes a space after “Rp” and Bun doesn't, so remove it.
  assert.equal(days[0]!.total.replace(/\s/, ''), 'Rp145.000')
})

test('lag-in-ts', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h))

  const rows = windows.withHistory([
    { id: '2', customerId: 'a', totalIdr: 50, createdAt: at(5) },
    { id: '1', customerId: 'a', totalIdr: 100, createdAt: at(2) },
    { id: '3', customerId: 'b', totalIdr: 7, createdAt: at(1) },
  ])

  assert.deepEqual(
    rows.map((r) => [r.id, r.running, r.hoursSinceLast]),
    [
      ['1', 100, undefined],
      ['2', 150, 3],
      ['3', 7, undefined],
    ],
  )
})

test('null-types', () => {
  assert.deepEqual(nulls.example({ nickname: null, full_name: 'Nadia Tan', handle: 'ntan' }, null), {
    greeting: 'Nadia Tan',
    wrong: 0,
    right: null,
  })
})

test('sets-in-ts', () => {
  const { all, unique, both, only } = ctes.example([1, 2], [2, 3])
  assert.deepEqual([all, [...unique], [...both], [...only]], [[1, 2, 2, 3], [1, 2, 3], [2], [1]])
})

test('with-transaction', async () => {
  const count = async () => (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM roasteries')).rows[0]!.n
  const start = await count()
  const add = (tx: PoolClient) => tx.query(`INSERT INTO roasteries (slug, name, city) VALUES ('t', 'T', 'T')`)

  await assert.rejects(
    transactions.withTransaction(pool, async (tx) => {
      await add(tx)
      throw new Error('stop')
    }),
    /stop/,
  )

  assert.equal(await count(), start)
  await transactions.withTransaction(pool, add)
  assert.equal(await count(), start + 1)
})

test('queue-worker', async () => {
  const sent: string[] = []

  Object.assign(globalThis, {
    sendEmail: async (_: string, o: { idempotencyKey: string }) => void sent.push(o.idempotencyKey),
  })

  // One worker died ten minutes ago, and another one is still busy.
  const add = (minutes: number) =>
    db
      .query<{ id: string }>(
        `INSERT INTO email_jobs (customer_id, template, status, claimed_at)
    VALUES (101, 'receipt', 'sending', now() - $1 * interval '1 minute') RETURNING id::text`,
        [minutes],
      )
      .then((r) => `email-job-${r.rows[0]!.id}`)

  const [abandoned, busy] = [await add(10), await add(1)]
  while (await locks.workOnce(pool));
  assert.equal(new Set(sent).size, sent.length)
  assert.ok(sent.includes(abandoned))
  assert.ok(!sent.includes(busy))
  assert.equal(sent.length, 4)
})

test('jsonb-zod', async () => {
  const event = await jsonb.loadEvent(pool, 'evt_c44a')
  assert.equal(event.order_id, 'BEAN-99')
  assert.equal(event.gross_amount, 90000)
  await assert.rejects(jsonb.loadEvent(pool, 'evt_missing'))

  // `z.coerce` turns null and '' into 0, which must not pass as an amount.
  for (const amount of ['null', '""', '"90000.50"']) {
    await db.exec(
      `BEGIN; UPDATE webhook_events SET payload = payload || '{"gross_amount": ${amount}}' WHERE id = 'evt_c44a'`,
    )

    await assert.rejects(jsonb.loadEvent(pool, 'evt_c44a'), /gross_amount/)
    await db.exec('ROLLBACK')
  }
})

test('call-procedure', async () => {
  // The snippet calls the procedure that the reader writes in this drill, so the two have to fit together.
  const drills = episodes.flatMap((e) => e.blocks.filter((b) => b.t === 'drill'))
  const { setup, solution } = drills.find((d) => d.id === 'restock-procedure')!
  await db.exec(`BEGIN; ${setup} ${solution}`)

  await procedures.restockProduct(pool, { productId: '7', bags: 5, reason: 'delivery' })
  await procedures.restockProduct(pool, { productId: '9', bags: 2, reason: 'refund' })

  const { rows } = await db.query(
    `SELECT m.product_id::int, i.bags, m.delta, m.reason
    FROM stock_movements m JOIN inventory i ON i.product_id = m.product_id ORDER BY m.id`,
  )

  await db.exec('ROLLBACK')

  assert.deepEqual(rows, [
    { product_id: 7, bags: 6, delta: 5, reason: 'delivery' },
    { product_id: 9, bags: 2, delta: 2, reason: 'refund' },
  ])
})

test('keyset-cursor', async () => {
  await db.exec(`BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, created_at)
    SELECT 101, 1, 'paid', 100, '2026-06-01'::timestamptz + (g / 3) * interval '1 minute' FROM generate_series(1, 95) g`)

  const seen: string[] = []
  let cursor: Awaited<ReturnType<typeof indexes.listOrders>>['next'] = null

  do {
    const { page, next }: Awaited<ReturnType<typeof indexes.listOrders>> = await indexes.listOrders(pool, cursor)
    seen.push(...page.map((r) => r.id))
    cursor = next
  } while (cursor)

  await db.exec('ROLLBACK')
  assert.equal(seen.length, 115)
  assert.equal(new Set(seen).size, 115)
})

test('slow-query-log', async () => {
  assert.equal((await explain.timed(pool, 'one', 'SELECT $1::int AS n', [1])).rows[0]!.n, 1)
})

test('migration-runner', async () => {
  await migrations.migrate(pool as unknown as Client, 'ALTER TABLE orders ADD COLUMN note TEXT')

  const busy = {
    query: async (sql: string) => {
      if (!sql.startsWith('SET')) throw Object.assign(new DatabaseError('busy', 0, 'error'), { code: '55P03' })
    },
  }

  await assert.rejects(migrations.migrate(busy as unknown as Client, 'ALTER …', 1), /busy/)
  await db.exec('ALTER TABLE orders DROP COLUMN note; RESET lock_timeout')
})

test('rls-transaction', async () => {
  const setting = () =>
    db
      .query<{ v: string | null }>(`SELECT nullif(current_setting('app.roastery_id', true), '') AS v`)
      .then((r) => r.rows[0]!.v)

  const inside = await operations.asRoastery(pool, '3', async () => setting())
  assert.deepEqual([inside, await setting()], ['3', null])
})

test('kysely and drizzle', async () => {
  const kysely = new Kysely<any>({ dialect: new PostgresDialect({ pool }) })
  const perRoastery = await toolbox.kyselyExample(kysely)
  assert.ok(perRoastery.some((r) => r.collected === '1210000'))
  const latest = await toolbox.latestOrders(pool)
  assert.equal(new Set(latest.map((o) => o.customerId)).size, latest.length)
  assert.ok(latest[0]!.createdAt instanceof Date)
})

test('pglite-test: the seed files load into a plain PGlite', async () => {
  const plain = new PGlite()
  await plain.exec(seed.schema)
  await plain.exec(seed.rows)

  const insert = `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key)
                  VALUES (104, 1, 'paid', 90000, 'BEAN-99') ON CONFLICT (idempotency_key) DO NOTHING`

  await plain.query(insert)
  await plain.query(insert)

  assert.deepEqual(
    (await plain.query(`SELECT count(*)::int AS n FROM orders WHERE idempotency_key = 'BEAN-99'`)).rows,
    [{ n: 1 }],
  )

  await plain.close()
})
