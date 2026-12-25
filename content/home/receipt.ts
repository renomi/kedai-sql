/**
 * The query on the home page. The number of the order is part of its text, so the reader sees exactly the query that
 * runs.
 */
export const receiptSql = (order: number | string): string => `SELECT i.qty, p.name,
  i.qty * i.unit_idr AS rupiah
FROM order_items i
JOIN products p ON p.id = i.product_id
WHERE i.order_id = ${order}
ORDER BY p.id;`

export const ORDERS = { first: 5001, last: 5020 }
