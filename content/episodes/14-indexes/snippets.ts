import type { Pool } from 'pg'

// #region keyset-cursor
type Row = {
  id: string
  total_idr: number
  at: string // created_at as text, microseconds included
}

type Cursor = Pick<Row, 'at' | 'id'>

export async function listOrders(pool: Pool, after: Cursor | null) {
  const { rows } = await pool.query<Row>(
    `SELECT id, total_idr, created_at::text AS at
    FROM orders
    ${after ? 'WHERE (created_at, id) < ($1::timestamptz, $2::bigint)' : ''}
    ORDER BY created_at DESC, id DESC
    LIMIT 51`, // one extra row tells you whether there is a next page
    after ? [after.at, after.id] : [],
  )

  const page = rows.slice(0, 50)

  return { page, next: rows.length > 50 ? page.at(-1)! : null }
}
// #endregion
