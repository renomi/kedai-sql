import { invariant } from './assert.ts'
import type { DrillSpec, EngineAssets, EngineCall, EngineReply, RunResult, Verdict, Workspace } from './types.ts'

export type EngineState = 'cold' | 'booting' | 'ready' | 'failed'

/** Cold boot downloads about 6 MB and needs a much longer timeout than queries (both in milliseconds). */
const BOOT_TIMEOUT = 90_000
const QUERY_TIMEOUT = 8_000

/**
 * Timeout (ms) for probing whether a server file still exists. The HEAD response has no body, so even a mobile
 * connection with a 2-second delay needs less; without a limit, a dropped connection stalls the reader for minutes.
 */
const PROBE_TIMEOUT = 5_000

/**
 * `offline`: Postgres failed to load. `stale`: load failed because a newer release replaced the requested assets.
 * `timeout`: query exceeded the time limit and was terminated. `crash`: Postgres failed on a query or cannot run in
 * this browser.
 */
type Kind = 'offline' | 'stale' | 'timeout' | 'crash'

export class EngineError extends Error {
  readonly kind: Kind
  /** True when Postgres failed during startup before reaching any query. */
  readonly isAtStart: boolean
  constructor(kind: Kind, message: string, isAtStart = false) {
    super(message)
    this.kind = kind
    this.isAtStart = isAtStart
  }
}

/**
 * Returns true if the server responds 404 for `url`, or false on timeout/error. `no-store` bypasses the browser cache,
 * which might still hold the file.
 */
export const isGone = (url: string): Promise<boolean> =>
  fetch(url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT) }).then(
    ({ status }) => status === 404,
    () => false,
  )

type RunOptions = {
  params?: string[]
  /** SQL run before the script; its output is excluded from the result. */
  setup?: string
  /** Reset the workspace to its original data before running the script. */
  fresh?: boolean
}

/**
 * Serialized RPC client for Postgres in a Web Worker (all requests share one session). Because PGlite cannot cancel an
 * in-flight query, timeouts terminate the worker so the next request spawns a fresh instance.
 */
export class EngineClient {
  state: EngineState = 'cold'
  /** Number of Postgres worker boots; changes made before the latest start are lost. */
  starts = 0
  /**
   * Whether this Postgres instance may hold reader mutations. Only non-`fresh` runs (used solely by the playground)
   * persist changes across calls, so a reset clears this flag.
   */
  holdsChanges = false
  private worker: Worker | undefined
  private ready: Promise<void> | undefined
  private waiting: { resolve: (value: unknown) => void; reject: (reason: Error) => void } | undefined
  private queue: Promise<unknown> = Promise.resolve()
  private readonly spawn: () => Worker
  private readonly assets: () => Promise<EngineAssets>
  private readonly script: string
  private readonly onState: (state: EngineState) => void

  constructor(options: {
    spawn: () => Worker
    assets: () => Promise<EngineAssets>
    /**
     * URL of the script containing `spawn` and `assets`. Its name changes whenever any file they load changes, so a
     * missing script on the server means the page is from an older release.
     */
    script: string
    onState: (state: EngineState) => void
  }) {
    this.spawn = options.spawn
    this.assets = options.assets
    this.script = options.script
    this.onState = options.onState
  }

  boot(): Promise<void> {
    return (this.ready ??= this.start())
  }

  run(workspace: Workspace, sql: string, options: RunOptions = {}): Promise<RunResult> {
    return this.inTurn({ op: 'run', workspace, sql, ...options }) as Promise<RunResult>
  }

  grade(drill: DrillSpec, answer: string): Promise<Verdict> {
    return this.inTurn({ op: 'grade', drill, answer }) as Promise<Verdict>
  }

  async reset(workspace: Workspace): Promise<void> {
    await this.inTurn({ op: 'reset', workspace })
  }

  /** Enqueues a request to run after prior requests finish; its timeout starts only upon dispatch. */
  private inTurn(call: EngineCall): Promise<unknown> {
    const turn = this.queue.then(async () => {
      await this.boot()
      if (call.op === 'run' && !call.fresh) this.holdsChanges = true
      if (call.op === 'reset') this.holdsChanges = false

      return this.send(call, QUERY_TIMEOUT)
    })

    this.queue = turn.catch(() => {})

    return turn
  }

  private async start(): Promise<void> {
    this.set('booting')

    try {
      const assets = await this.assets()
      const worker = this.spawn()
      this.worker = worker

      // SQL errors return as normal results; any other failure leaves this Postgres instance untrustworthy.
      worker.onmessage = ({ data }: MessageEvent<EngineReply>) => {
        if (data.ok) this.waiting?.resolve(data.value)
        else this.fail(data.kind, data.error)
      }

      // During boot, worker errors indicate the worker script failed to load.
      worker.onerror = (e) => this.fail(this.state === 'booting' ? 'offline' : 'crash', e.message)
      await this.send({ op: 'boot', assets }, BOOT_TIMEOUT)
      this.starts++
      this.set('ready')
    } catch (e) {
      // Tear down the dead worker immediately instead of holding its memory while probing the server.
      this.stop()

      // Browsers omit script load failure reasons, so probe the server (skip after a timeout, when another request would stall).
      const cause = e instanceof EngineError ? e.kind : 'offline'
      const isStale = cause !== 'timeout' && (await isGone(this.script))
      const kind = isStale ? 'stale' : cause === 'timeout' ? 'offline' : cause

      // Clear `ready` only after cleanup completes so concurrent callers cannot boot two Postgres instances.
      this.ready = undefined
      this.set('failed')
      throw new EngineError(kind, e instanceof Error ? e.message : String(e), true)
    }
  }

  private send(call: EngineCall, timeout: number): Promise<unknown> {
    const worker = invariant(this.worker, 'Postgres has to start before it can answer.')
    const { promise, resolve, reject } = Promise.withResolvers<unknown>()
    this.waiting = { resolve, reject }
    const timer = setTimeout(() => this.fail('timeout', `Stopped after ${timeout / 1000} seconds.`), timeout)
    worker.postMessage(call)

    return promise.finally(() => clearTimeout(timer))
  }

  /**
   * Terminates the worker and rejects the in-flight request so the next call boots a fresh instance. During boot,
   * `start` handles teardown after diagnosing the load failure.
   */
  private fail(kind: Kind, message: string): void {
    const { waiting } = this

    if (this.state !== 'booting') {
      this.stop()
      this.ready = undefined
      this.set('cold')
    }

    waiting?.reject(new EngineError(kind, message))
  }

  private stop(): void {
    if (this.worker) this.worker.onmessage = this.worker.onerror = null

    this.worker?.terminate()
    this.worker = undefined
    this.waiting = undefined
    this.holdsChanges = false
  }

  private set(state: EngineState): void {
    this.state = state
    this.onState(state)
  }
}
