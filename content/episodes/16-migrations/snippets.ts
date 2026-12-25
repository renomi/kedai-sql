import { setTimeout as sleep } from 'node:timers/promises'

import { DatabaseError, type Client } from 'pg'

// #region migration-runner
const LOCK_NOT_AVAILABLE = '55P03'

export async function migrate(client: Client, sql: string, attempts = 5) {
  await client.query(`SET lock_timeout = '2s'`)

  for (let attempt = 1; ; attempt++) {
    try {
      return await client.query(sql)
    } catch (e) {
      const busy = e instanceof DatabaseError && e.code === LOCK_NOT_AVAILABLE
      if (!busy || attempt === attempts) throw e

      await sleep(1000 * 2 ** attempt) // give checkout some air, then try again
    }
  }
}
// #endregion
