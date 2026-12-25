/** Cell value formatted as Postgres prints it, keeping UI output consistent with psql. */
export type Cell = string | null

export type Column = {
  name: string
  type: string
}

export type PgError = {
  message: string
  detail?: string
  hint?: string
  /** 1-based line number of the error in the reader's SQL. */
  line?: number
}

export type StatementResult = {
  /** Postgres command tag (e.g., `SELECT` or `UPDATE`). */
  command: string
  /** Null when the statement doesn't return a result set. */
  columns: Column[] | null
  rows: Cell[][]
  /** Total rows returned or affected (`rows` may hold fewer due to the page display cap). */
  count: number | null
  notices: string[]
  error?: PgError
}

export type RunResult = {
  statements: StatementResult[]
  ms: number
}

/** Initial schema and rows loaded into every workspace. */
export type Seed = {
  schema: string
  rows: string
}

/**
 * Engine-facing drill specification without reader prose; the page maps the resulting verdict `code` to localized copy.
 */
export type DrillSpec = {
  solution: string
  /** Setup SQL executed before the answer on both datasets. */
  setup?: string
  /** SQL applied for the hidden dataset so answers tailored only to visible rows fail. */
  hidden: string
  /** Require output rows to match the solution's row order. */
  ordered?: boolean
  /** Query inspecting database state left behind by write or DDL answers. */
  probe?: string
  /** Text rules for the answer; use only when result comparison cannot distinguish right from wrong answers. */
  text?: { must?: string; mustNot?: string }[]
  /** Substring required in the answer's query plan (typically an index name). */
  planUses?: string
  /** Require all-or-nothing execution across statements if the server crashes mid-script (requires `probe`). */
  atomic?: boolean
}

export type Dataset = 'visible' | 'hidden'

/** Describes how an answer's result diverges from the solution. */
export type Difference =
  | { code: 'no-result' }
  | { code: 'column-count'; expected: string[]; got: number }
  | { code: 'order' }
  | {
      code: 'rows'
      missing: number
      extra: number
      /**
       * Expected column names; set only when zero rows match and names differ (indicating wrong column choice).
       */
      expectedColumns?: string[]
      /** Sample of missing and extra rows. */
      sample: { columns: Column[]; missing: Cell[][]; extra: Cell[][] }
    }

/** Grading outcome; the page maps each `code` to a localized message for the reader. */
export type Verdict =
  | {
      ok: true
      code: 'correct'
      /** True when columns match the solution in a different order. */ reordered: boolean
      result: RunResult
    }
  | { ok: false; code: 'empty' }
  | { ok: false; code: 'text-rule'; /** Index of the failed check in `DrillSpec.text`. */ rule: number }
  | { ok: false; code: 'postgres-error'; dataset: Dataset; error: PgError }
  | { ok: false; code: 'mismatch'; dataset: Dataset; difference: Difference; result: RunResult }
  | {
      ok: false
      code: 'half-done'
      /** 1-based statement index after which a partial state was observed. */ after: number
      result: RunResult
    }
  | { ok: false; code: 'wrong-plan'; result: RunResult }

/** Isolated database copies for examples, drills, and the playground. */
export type Workspace = 'example' | 'drill' | 'playground'

/**
 * Resolved URLs for Postgres assets passed from the page to the worker (only the bundler knows their final filenames).
 */
export type EngineAssets = {
  wasm: string
  initdb: string
  /** URL of the gzip-compressed `pglite.data` bundle. */
  data: string
  seed: Seed
}

export type EngineCall =
  | { op: 'boot'; assets: EngineAssets }
  | { op: 'run'; workspace: Workspace; sql: string; params?: string[]; setup?: string; fresh?: boolean }
  | { op: 'grade'; drill: DrillSpec; answer: string }
  | { op: 'reset'; workspace: Workspace }

export type EngineReply =
  | { ok: true; value: unknown }
  | {
      ok: false
      /** `offline`: Postgres assets failed to download. `crash`: assets loaded, but Postgres failed. */
      kind: 'offline' | 'crash'
      error: string
    }
