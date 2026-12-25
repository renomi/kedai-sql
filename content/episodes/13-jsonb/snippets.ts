import type { Pool } from 'pg'
import { z } from 'zod'

// #region jsonb-zod
const Settlement = z.object({
  transaction_status: z.literal('settlement'),
  order_id: z.string(),
  customer: z.object({ email: z.email() }),
  // '90000.00' becomes 90000, but null would become 0. positive() refuses that.
  gross_amount: z.coerce.number().int().positive(),
})

export async function loadEvent(pool: Pool, id: string) {
  // unknown is the honest type here.
  const { rows } = await pool.query<{ payload: unknown }>(
    'SELECT payload FROM webhook_events WHERE id = $1',
    [id],
  )
  // Throws here, not three files later.
  return Settlement.parse(rows[0]?.payload)
}
// #endregion
