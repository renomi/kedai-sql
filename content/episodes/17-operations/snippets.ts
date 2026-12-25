import type { Pool, PoolClient } from 'pg'

import { withTransaction } from '../11-transactions/snippets.ts'

// #region rls-transaction
export const asRoastery = <T>(
  pool: Pool,
  roasteryId: string,
  work: (tx: PoolClient) => Promise<T>,
) =>
  withTransaction(pool, async (tx) => {
    // The third argument, true, means "only until this transaction ends".
    await tx.query(`SELECT set_config('app.roastery_id', $1, true)`, [
      roasteryId,
    ])

    return work(tx)
  })

// The id comes from the session, never from the request body:
// const orders = await asRoastery(pool, session.roasteryId, (tx) =>
//   tx.query('SELECT * FROM orders'),
// )
// #endregion
