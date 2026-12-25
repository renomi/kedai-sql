import type { Pool } from 'pg'

// #region call-procedure
type Restock = {
  productId: string
  bags: number
  reason: 'delivery' | 'refund'
}

export async function restockProduct(pool: Pool, restock: Restock) {
  const { productId, bags, reason } = restock

  // A procedure returns no rows. If it fails, this throws like any other query.
  await pool.query('CALL restock_product($1, $2, $3)', [
    productId,
    bags,
    reason,
  ])
}
// #endregion
