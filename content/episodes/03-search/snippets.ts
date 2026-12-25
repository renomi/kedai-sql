import type { Pool } from 'pg'

// #region safe-search
const SORTS = new Map([
  ['newest', 'created_at DESC, id DESC'],
  ['price', 'total_idr DESC, id DESC'],
])

export async function searchOrders(
  pool: Pool,
  input: { q: string; sort: string },
) {
  const orderBy = SORTS.get(input.sort) ?? SORTS.get('newest')!
  const q = input.q.trim()
  const pattern = q === '' ? null : `%${q.replace(/[\\%_]/g, '\\$&')}%`

  return pool.query(
    `SELECT id, bean, total_idr FROM orders
    WHERE $1::text IS NULL OR bean ILIKE $1
    ORDER BY ${orderBy}
    LIMIT 50`, // orderBy comes from our own list, never from the user
    [pattern],
  )
}
// #endregion
