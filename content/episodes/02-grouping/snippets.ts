import type { Pool } from 'pg'
import { z } from 'zod'

export async function example(pool: Pool) {
  // #region count-is-a-string
  const Row = z.object({
    roastery_id: z.string(),
    orders: z.number(), // count(*)::int arrives as a number
    rupiah: z.string().transform(BigInt), // sum() can grow, so keep it exact
  })

  const { rows } = await pool.query(`
    SELECT roastery_id, count(*)::int AS orders, sum(total_idr) AS rupiah
    FROM orders
    WHERE status IN ('paid', 'shipped')
    GROUP BY roastery_id
    ORDER BY roastery_id`)

  const totals = rows.map((row) => Row.parse(row))
  // totals[0].rupiah is 1210000n
  // #endregion
  return totals
}
