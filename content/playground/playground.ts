/** The query that the playground starts with. The page puts a translated comment above it. */
export const playgroundSql = `SELECT c.handle, count(o.id) AS orders, sum(o.total_idr) AS rupiah
FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
GROUP BY c.id
ORDER BY rupiah DESC NULLS LAST;`
