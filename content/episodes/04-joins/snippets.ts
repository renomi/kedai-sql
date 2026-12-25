import { Kysely, PostgresDialect } from 'kysely'
import type { Pool } from 'pg'

type Database = {
  customers: { id: string; email: string }
  orders: { id: string; customer_id: string; status: string }
}

export async function example(pool: Pool) {
  // #region left-join-types
  // By hand: you must remember the null yourself.
  type Row = {
    email: string
    order_id: string | null
  }

  const { rows } = await pool.query<Row>(`
    SELECT c.email, o.id AS order_id
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id`)

  // Kysely infers { email: string; order_id: string | null }[]
  const db = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) })

  const same: Row[] = await db
    .selectFrom('customers as c')
    .leftJoin('orders as o', 'o.customer_id', 'c.id')
    .select(['c.email', 'o.id as order_id'])
    .execute()
  // #endregion
  return [rows, same]
}
