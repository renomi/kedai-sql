import type { Pool, QueryResultRow } from 'pg'

// #region slow-query-log
export async function timed<T extends QueryResultRow>(
  pool: Pool,
  name: string,
  sql: string,
  params: unknown[] = [],
) {
  const start = performance.now()

  try {
    // The comment shows up in pg_stat_activity and in the server log.
    return await pool.query<T>(`/* ${name} */ ${sql}`, params)
  } finally {
    const ms = performance.now() - start
    // Never log the params, because they hold personal data.
    if (ms > 200) console.warn({ query: name, ms: Math.round(ms) })
  }
}
// #endregion
