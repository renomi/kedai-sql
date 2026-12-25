/**
 * Captures what browser PGlite cannot reproduce: 10M-row query plans and concurrent session lock traces, written to
 * `database/` for builds to consume. Run against a disposable EMPTY database:
 *
 *   DATABASE_URL=postgres://postgres@localhost:5432/scratch node scripts/record-plans.ts
 */
import { writeFileSync } from 'node:fs'

import { Client, type CustomTypesConfig, type DatabaseError, type QueryResult } from 'pg'

import type { TraceStep } from '#content/types.ts'
import { invariant } from '#engine/assert.ts'

const connectionString = process.env.DATABASE_URL
if (!connectionString) throw new Error('Set DATABASE_URL to an empty database.')

const save = (name: string, value: unknown) =>
  writeFileSync(new URL(`../database/${name}.json`, import.meta.url), `${JSON.stringify(value, null, 1)}\n`)

// Return raw text for every column so values match Postgres display output.
const types = { getTypeParser: () => (v: string) => v } as unknown as CustomTypesConfig

const connect = async () => {
  const c = new Client({ connectionString, types })
  await c.connect()
  await c.query(`SET timezone = 'UTC'`)

  return c
}

const db = await connect()
const { rows: existing } = await db.query(`SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = 'public'`)
if (existing[0].n !== '0' && !process.argv.includes('--reuse')) throw new Error('This database is not empty.')

// ---------------------------------------------------------------- 10 million orders

const ROWS = 10_000_000

if (existing[0].n === '0') {
  await db.query(`
    CREATE EXTENSION pg_trgm;
    CREATE UNLOGGED TABLE orders (
      id          BIGINT GENERATED ALWAYS AS IDENTITY,
      customer_id BIGINT NOT NULL,
      roastery_id BIGINT NOT NULL,
      bean        TEXT,
      status      TEXT NOT NULL,
      total_idr INT NOT NULL,
      created_at  TIMESTAMPTZ NOT NULL
    ) WITH (autovacuum_enabled = off);
    SELECT setseed(0.42);
    INSERT INTO orders (customer_id, roastery_id, bean, status, total_idr, created_at)
    SELECT 1 + floor(random() * 200000)::bigint,
           1 + floor(random() * 4)::bigint,
           CASE WHEN n % 50000 = 0 THEN 'Balinese Peaberry'
                ELSE (ARRAY['Bali Kintamani','Gayo Honey','Flores Bajawa','Java Preanger','Aceh Gayo','Toraja Sapan','Decaf Blend'])[1 + floor(random() * 7)::int] END,
           CASE WHEN random() < 0.005 THEN 'pending' WHEN random() < 0.04 THEN 'refunded' WHEN random() < 0.5 THEN 'shipped' ELSE 'paid' END,
           75000 + 5000 * floor(random() * 40)::int,
           timestamptz '2026-02-01' + n * interval '2.6 seconds'
    FROM generate_series(1, ${ROWS}) AS n;
  `)

  await db.query('ALTER TABLE orders ADD PRIMARY KEY (id)')

  await db.query(
    `CREATE UNLOGGED TABLE customers AS SELECT n AS id, 'customer' || n || '@mail.dev' AS email FROM generate_series(1::bigint, 200000) AS n`,
  )

  await db.query('ALTER TABLE customers ADD PRIMARY KEY (id)')
  await db.query('VACUUM (ANALYZE) orders')
  await db.query('VACUUM (ANALYZE) customers')
}

const plans: Record<string, string[]> = {}
const ms: Record<string, number> = {}

/**
 * Runs `EXPLAIN (ANALYZE)` three times and records the fastest plan to ensure warm-cache measurements.
 */
async function plan(key: string, sql: string) {
  let best = Infinity

  for (let i = 0; i < 3; i++) {
    const { rows } = await db.query(`EXPLAIN (ANALYZE) ${sql}`)
    const lines = rows.map((r) => r['QUERY PLAN'] as string)
    const time = Number(/Execution Time: ([\d.]+)/.exec(lines.join('\n'))?.[1] ?? 0)

    if (time < best) {
      best = time
      plans[key] = lines
      ms[key] = time
    }
  }
}

const pendingQuery = `SELECT id, customer_id, total_idr, created_at
FROM orders
WHERE roastery_id = 3 AND status = 'pending'
ORDER BY created_at
LIMIT 50`

const page = (offset: number) =>
  `SELECT id, created_at, total_idr FROM orders ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET ${offset}`

const {
  rows: [cursor],
} = await db.query(`SELECT created_at, id FROM orders ORDER BY id DESC OFFSET 24949 LIMIT 1`)

await plan('pk', 'SELECT * FROM orders WHERE id = 4982104')
await plan('no-index', `SELECT * FROM orders WHERE customer_id = 4242`)
await plan('incident', pendingQuery)
await plan('page500-no-index', page(24_950))
await plan('like-rare-seq', `SELECT id FROM orders WHERE bean ILIKE '%balinese%'`)
await plan('like-common-seq', `SELECT count(*) FROM orders WHERE bean ILIKE '%bali%'`)

await db.query(`CREATE INDEX orders_customer_id_idx ON orders (customer_id)`)
await db.query(`CREATE INDEX orders_pending_idx ON orders (roastery_id, created_at) WHERE status = 'pending'`)
await db.query(`CREATE INDEX orders_created_id_idx ON orders (created_at DESC, id DESC)`)
await db.query(`CREATE INDEX orders_bean_trgm_idx ON orders USING gin (bean gin_trgm_ops)`)
await db.query(`CREATE INDEX orders_roastery_created_idx ON orders (roastery_id, created_at) INCLUDE (total_idr)`)
await db.query('ANALYZE orders')

await plan('customer-index', `SELECT * FROM orders WHERE customer_id = 4242`)
await plan('incident-fixed', pendingQuery)
await plan('page500-index', page(24_950))
await plan('page100k-index', page(4_999_950))

await plan(
  'keyset',
  `SELECT id, created_at, total_idr FROM orders
WHERE (created_at, id) < ('${cursor.created_at}', ${cursor.id})
ORDER BY created_at DESC, id DESC LIMIT 50`,
)

await plan('like-rare-trgm', `SELECT id FROM orders WHERE bean ILIKE '%balinese%'`)
await db.query('SET enable_seqscan = off')
await plan('like-common-trgm', `SELECT count(*) FROM orders WHERE bean ILIKE '%bali%'`)
await db.query('RESET enable_seqscan')

await plan(
  'skip-scan',
  `SELECT count(*), sum(total_idr) FROM orders WHERE created_at >= '2026-06-01' AND created_at < '2026-06-01 01:00'`,
)

await plan('sargable-no', `SELECT count(*) FROM orders WHERE date_trunc('day', created_at, 'UTC') = '2026-06-01'`)
await plan('sargable-yes', `SELECT count(*) FROM orders WHERE created_at >= '2026-06-01' AND created_at < '2026-06-02'`)

const revenue = `SELECT sum(total_idr) FROM orders
WHERE roastery_id = 3 AND created_at >= '2026-06-01' AND created_at < '2026-06-08'`

await plan('index-only', revenue)

await db.query(
  `UPDATE orders SET status = 'shipped' WHERE status = 'paid' AND created_at >= '2026-06-01' AND created_at < '2026-06-08'`,
)

await plan('index-only-stale', revenue)
await db.query('VACUUM orders')

// Skew table statistics: update 400,000 rows to a status unknown to the planner.
await db.query(`UPDATE orders SET status = 'on_hold' WHERE id BETWEEN 9000000 AND 9399999`)

const onHold = `SELECT o.id, c.email
FROM orders o
JOIN customers c ON c.id = o.customer_id
WHERE o.status = 'on_hold'`

await plan('stats-stale', onHold)
await db.query('ANALYZE orders')
await plan('stats-fresh', onHold)

const {
  rows: [size],
} = await db.query(`
  SELECT relpages, pg_size_pretty(pg_table_size('orders')) AS heap,
         pg_size_pretty(pg_relation_size('orders_pending_idx')) AS pending_idx,
         pg_size_pretty(pg_relation_size('orders_roastery_created_idx')) AS full_idx,
         pg_size_pretty(pg_relation_size('orders_bean_trgm_idx')) AS trgm_idx, version() AS version
  FROM pg_class WHERE oid = 'orders'::regclass`)

save('plans', plans)
save('measurements', { ...size, ms })
console.table(ms)
console.log(size)

// ---------------------------------------------------------------- concurrent sessions

const sleep = (t: number) => new Promise((r) => setTimeout(r, t))
type Script = [who: TraceStep['who'], sql: string, note?: string, tone?: TraceStep['tone'], onceUnblocked?: string][]

const show = (res: QueryResult): string => {
  if (res.fields.length === 0)
    return ['INSERT', 'UPDATE', 'DELETE'].includes(res.command) ? `${res.command} ${res.rowCount}` : res.command

  const head = res.fields.map((f) => f.name)
  const body = res.rows.map((r) => head.map((h) => r[h] ?? 'NULL'))
  const width = head.map((h, i) => Math.max(h.length, ...body.map((b) => b[i].length)))

  const line = (cells: string[]) =>
    cells
      .map((c, i) => c.padEnd(invariant(width[i], 'A row has more cells than there are columns.')))
      .join(' | ')
      .trimEnd()

  return [
    line(head),
    width.map((w) => '-'.repeat(w)).join('-+-'),
    ...body.map(line),
    res.rows.length === 0 ? '(0 rows)' : '',
  ]
    .filter(Boolean)
    .join('\n')
}

async function trace(setup: string, script: Script): Promise<TraceStep[]> {
  await db.query(`DROP TABLE IF EXISTS inventory, email_jobs, shop_orders CASCADE; ${setup}`)
  const sessions = { A: await connect(), B: await connect(), C: await connect() }
  const steps: TraceStep[] = []
  const waiting: Partial<Record<TraceStep['who'], true>> = {}

  for (const [who, sql, note, tone, onceUnblocked] of script) {
    let settled = false

    const finish = (out: string, bad: boolean) => {
      settled = true
      const blocked = waiting[who]
      delete waiting[who]

      steps.push({
        who,
        sql: blocked ? '' : sql,
        out,
        ...(bad ? { tone: 'bad' as const } : tone && !blocked ? { tone } : {}),
        ...((blocked ? onceUnblocked : note) && { note: blocked ? onceUnblocked : note }),
      })
    }

    sessions[who].query(sql).then(
      (r) => finish(show(r), false),
      (e: DatabaseError) => finish(`ERROR:  ${e.message}`, true),
    )

    await sleep(350)

    if (!settled) {
      waiting[who] = true
      steps.push({ who, sql, out: 'waiting for a lock…', tone: 'wait', ...(note && { note }) })
    }
  }

  await sleep(1500)
  await Promise.all(Object.values(sessions).map((c) => c.end()))

  return steps
}

const stock = `CREATE TABLE inventory (product_id BIGINT PRIMARY KEY, bags INT NOT NULL CHECK (bags >= 0)); INSERT INTO inventory VALUES (1, 12), (7, 1);`
const jobs = `CREATE TABLE email_jobs (id BIGINT PRIMARY KEY, template TEXT, status TEXT); INSERT INTO email_jobs VALUES (1,'receipt','queued'),(2,'shipped','queued'),(3,'reminder','queued');`
const claim = `SELECT id, template FROM email_jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED`

const traces: Record<string, TraceStep[]> = {
  oversell: await trace(stock, [
    ['A', `SELECT bags FROM inventory WHERE product_id = 7`, 'Checkout A reads the stock in TypeScript. One bag left.'],
    ['B', `SELECT bags FROM inventory WHERE product_id = 7`, 'Checkout B reads the same number a moment later.'],
    ['A', `UPDATE inventory SET bags = 0 WHERE product_id = 7`, '`bags - 1` was computed in Node: 1 - 1 = 0.', 'good'],
    [
      'B',
      `UPDATE inventory SET bags = 0 WHERE product_id = 7`,
      'B computed the same 0. Two customers bought one bag, and no error was raised.',
      'bad',
    ],
  ]),
  guarded: await trace(stock, [
    ['A', `BEGIN`],
    ['B', `BEGIN`],
    [
      'A',
      `UPDATE inventory SET bags = bags - 1 WHERE product_id = 7 AND bags > 0 RETURNING bags`,
      'A takes the last bag and holds the row lock.',
      'good',
    ],
    [
      'B',
      `UPDATE inventory SET bags = bags - 1 WHERE product_id = 7 AND bags > 0 RETURNING bags`,
      'B wants the same row, so it queues behind A.',
      undefined,
      'B wakes up, checks `bags > 0` again on the new value, and matches nothing.',
    ],
    ['A', `COMMIT`, 'The lock is released.'],
    ['B', `ROLLBACK`, 'Zero rows means sold out. The application tells the customer.'],
  ]),
  deadlock: await trace(stock, [
    ['A', `BEGIN`],
    ['B', `BEGIN`],
    ['A', `UPDATE inventory SET bags = bags - 1 WHERE product_id = 1`, 'A locks product 1.'],
    ['B', `UPDATE inventory SET bags = bags - 1 WHERE product_id = 7`, 'B locks product 7.'],
    [
      'A',
      `UPDATE inventory SET bags = bags - 1 WHERE product_id = 7`,
      'A needs the row that B holds.',
      undefined,
      'Postgres picked A as the victim. Its whole transaction is rolled back.',
    ],
    [
      'B',
      `UPDATE inventory SET bags = bags - 1 WHERE product_id = 1`,
      'B needs the row that A holds. Nobody can move, so after `deadlock_timeout` (1 s) Postgres cancels one of them.',
      undefined,
      'B gets the row and carries on. The application should retry A.',
    ],
  ]),
  queue: await trace(jobs, [
    ['A', `BEGIN`],
    ['B', `BEGIN`],
    ['A', claim, 'Worker A claims the oldest job and locks it.', 'good'],
    ['B', claim, 'Worker B does not wait. It skips the locked row and takes the next one.', 'good'],
    ['A', `UPDATE email_jobs SET status = 'sent' WHERE id = 1`],
    ['A', `COMMIT`],
    ['B', `ROLLBACK`, 'Worker B crashes before it commits. Its lock disappears with it.', 'bad'],
    [
      'A',
      claim,
      'Job 2 is available again, so no job is lost. If B had already sent the email, the customer gets two.',
    ],
  ]),
  repeatable: await trace(stock, [
    ['A', `BEGIN ISOLATION LEVEL REPEATABLE READ`],
    ['A', `SELECT bags FROM inventory WHERE product_id = 1`, 'A gets a snapshot of the database.'],
    ['B', `UPDATE inventory SET bags = 5 WHERE product_id = 1`, 'B changes the row and commits.'],
    [
      'A',
      `SELECT bags FROM inventory WHERE product_id = 1`,
      'A still sees 12. Under the default, READ COMMITTED, it would see 5.',
      'good',
    ],
    [
      'A',
      `UPDATE inventory SET bags = bags - 1 WHERE product_id = 1`,
      'Writing on top of a change it cannot see is refused. The application must retry the whole transaction.',
    ],
  ]),
  migration: await trace(`CREATE TABLE shop_orders (id BIGINT PRIMARY KEY); INSERT INTO shop_orders VALUES (5001);`, [
    ['A', `BEGIN`],
    [
      'A',
      `SELECT count(*) FROM shop_orders`,
      'A forgotten psql tab or a slow report. It holds only a light read lock.',
    ],
    [
      'B',
      `ALTER TABLE shop_orders ADD COLUMN gift BOOLEAN`,
      'The migration needs an exclusive lock for a few milliseconds, so it queues behind A.',
      undefined,
      'The change itself took milliseconds. The waiting was the problem.',
    ],
    [
      'C',
      `SELECT count(*) FROM shop_orders`,
      'An ordinary checkout query now queues behind the migration. This is the outage.',
      'bad',
      'Checkout works again.',
    ],
    ['A', `COMMIT`, 'Only when A finishes does the queue move.'],
  ]),
  'lock-timeout': await trace(
    `CREATE TABLE shop_orders (id BIGINT PRIMARY KEY); INSERT INTO shop_orders VALUES (5001);`,
    [
      ['A', `BEGIN`],
      ['A', `SELECT count(*) FROM shop_orders`, 'The same forgotten transaction.'],
      ['B', `SET lock_timeout = '200ms'`, 'The migration now gives up quickly instead of queueing.'],
      [
        'B',
        `ALTER TABLE shop_orders ADD COLUMN gift BOOLEAN`,
        'It fails after 200 ms. Your migration script waits a little and tries again.',
      ],
      ['C', `SELECT count(*) FROM shop_orders`, 'Checkout never noticed.', 'good'],
    ],
  ),
}

save('lock-traces', traces)

for (const [k, steps] of Object.entries(traces)) {
  console.log(`\n== ${k}`)
  for (const s of steps) console.log(`${s.who} ${s.sql}\n    → ${s.out.replaceAll('\n', '\n      ')} [${s.tone ?? ''}]`)
}

await db.query('DROP TABLE IF EXISTS inventory, email_jobs, shop_orders')
await db.end()
