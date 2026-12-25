import type { Pool, PoolClient } from 'pg'

// #region with-transaction
export async function withTransaction<T>(
  pool: Pool,
  work: (tx: PoolClient) => Promise<T>,
): Promise<T> {
  const tx = await pool.connect()
  let failed: Error | undefined

  try {
    await tx.query('BEGIN')
    const result = await work(tx)
    await tx.query('COMMIT')

    return result
  } catch (e) {
    await tx.query('ROLLBACK').catch((err: Error) => (failed = err))
    throw e
  } finally {
    tx.release(failed) // a broken connection must not go back into the pool
  }
}

// await withTransaction(pool, async (tx) => {
//   await tx.query('INSERT INTO orders …')       // use tx, not pool
//   await tx.query('INSERT INTO order_items …')
// })
// #endregion
