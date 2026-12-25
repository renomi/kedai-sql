import initdb from '@electric-sql/pglite/initdb.wasm?url'
import wasm from '@electric-sql/pglite/pglite.wasm?url'

import { m } from '@/i18n/paraglide/messages'
import { setEngineState } from '@/stores/ui'
import { EngineClient, EngineError } from '@engine/client'
import data from '@generated/pglite.data.bin?url'

export { EngineError }

/** Shared singleton Postgres instance; boots on the first query or when `warmUp` is called. */
export const postgres = new EngineClient({
  spawn: () => new Worker(new URL('../../engine/worker.ts', import.meta.url), { type: 'module' }),
  assets: async () => ({ wasm, initdb, data, seed: (await import('@generated/seed.json')).default }),
  script: import.meta.url,
  onState: setEngineState,
})

/**
 * Preloads Postgres (~6 MB) ahead of the first query so the first Run feels immediate.
 * Call only when a query is imminent; no-ops if already booted, failed, or the browser has Save-Data enabled
 * (in which case the next Run triggers the load).
 */
export function warmUp(): void {
  // `navigator.connection` is Chromium-only and absent from standard DOM types.
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (postgres.state === 'cold' && !connection?.saveData) postgres.boot().catch(() => {})
}

/** Formats engine-level failures for the reader; SQL errors are returned as query results and never reach this. */
export function explainFailure(e: unknown): string {
  if (!(e instanceof EngineError)) return e instanceof Error ? e.message : String(e)

  const reasons = {
    offline: m.engine_offline,
    stale: m.engine_stale,
    timeout: m.engine_timeout,
    crash: e.isAtStart ? m.engine_cannot_start : m.engine_crashed,
  }

  return reasons[e.kind]()
}
