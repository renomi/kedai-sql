import type { Pool } from 'pg'

export async function example(pool: Pool) {
  // #region typed-query
  type OrderRow = {
    id: string // BIGINT arrives as a string
    bean: string | null // the column allows NULL
    total_idr: number // INT fits in a JavaScript number
    created_at: Date // TIMESTAMPTZ becomes a Date
  }

  const { rows } = await pool.query<OrderRow>(
    'SELECT id, bean, total_idr, created_at FROM orders WHERE customer_id = $1',
    [101],
  )
  // rows[0].id + 1 is '50011', not 5002.
  // Keep ids as strings and never calculate with them.
  // #endregion
  return rows
}
