import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

import { PGlite } from '@electric-sql/pglite'
import { desc } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { bigint, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type { Kysely } from 'kysely'
import type { Pool } from 'pg'

type Database = {
  orders: { id: string; roastery_id: string; status: string; total_idr: number }
  roasteries: { id: string; name: string }
}

export function kyselyExample(db: Kysely<Database>) {
  return (
    // #region kysely
    db
      .selectFrom('orders as o')
      .innerJoin('roasteries as r', 'r.id', 'o.roastery_id')
      .select((eb) => [
        'r.name',
        eb.fn
          .sum('o.total_idr')
          .filterWhere('o.status', 'in', ['paid', 'shipped'])
          .as('collected'),
        eb.fn
          .countAll()
          .filterWhere('o.status', '=', 'pending')
          .as('open_orders'),
      ])
      .groupBy('r.name')
      .execute()
    // #endregion
  )
}

// #region drizzle
const orders = pgTable('orders', {
  id: bigint({ mode: 'bigint' }).primaryKey().generatedAlwaysAsIdentity(),
  customerId: bigint('customer_id', { mode: 'bigint' }).notNull(),
  bean: text(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
})

export const latestOrders = (pool: Pool) =>
  drizzle({ client: pool })
    .selectDistinctOn([orders.customerId])
    .from(orders)
    .orderBy(orders.customerId, desc(orders.createdAt), desc(orders.id))
// #endregion

export function pgliteExample() {
  // #region pglite-test
  test('the same webhook twice creates one order', async () => {
    const db = new PGlite() // a fresh Postgres, in memory
    await db.exec(await readFile('schema.sql', 'utf8'))
    await db.exec(await readFile('rows.sql', 'utf8'))

    const insert = `
      INSERT INTO orders
        (customer_id, roastery_id, status, total_idr, idempotency_key)
      VALUES (104, 1, 'paid', 90000, 'BEAN-99')
      ON CONFLICT (idempotency_key) DO NOTHING`

    await db.query(insert)
    await db.query(insert)

    const { rows } = await db.query(
      `SELECT count(*)::int AS n FROM orders WHERE idempotency_key = 'BEAN-99'`,
    )

    assert.deepEqual(rows, [{ n: 1 }])
  })
  // #endregion
}
