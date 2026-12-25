import type { PGliteInterface, Results } from '@electric-sql/pglite'

import { invariant } from './assert.ts'
import { columnOrders, compare, isReordered, wrongRows } from './grade.ts'
import { lineAt, splitStatements, stripComments } from './sql.ts'
import type {
  Cell,
  Dataset,
  Difference,
  DrillSpec,
  PgError,
  RunResult,
  Seed,
  StatementResult,
  Verdict,
  Workspace,
} from './types.ts'

/** Row cap displayed on the page; drill grading still compares the full result. */
const MAX_ROWS = 200

const cut = ({ statements, ms }: RunResult): RunResult => ({
  statements: statements.map((s) => ({ ...s, rows: s.rows.slice(0, MAX_ROWS) })),
  ms,
})

/** Passing state for an answer on a single dataset. */
type Fit = {
  /** Result on the visible dataset shown on the page. */
  result: RunResult
  /** All column permutations in which the answer matches the solution. */
  orders: number[][]
}

/**
 * Runs SQL against an isolated copy of the Kedai dataset.
 * Shared by the browser worker, build pipeline, and tests so the page never diverges from tested behavior.
 */
export class Engine {
  readonly version: string
  private readonly db: PGliteInterface
  private readonly seed: Seed
  private readonly typeNames: Map<number, string>
  private readonly asText: Record<number, (v: string) => string>
  /** Last workspace to use this session, whose role and settings remain active. */
  private lastWorkspace: Workspace | undefined

  private constructor(db: PGliteInterface, seed: Seed, version: string, typeNames: Map<number, string>) {
    this.db = db
    this.seed = seed
    this.version = version
    this.typeNames = typeNames
    this.asText = Object.fromEntries([...typeNames.keys()].map((oid) => [oid, (v: string) => v]))
  }

  static async create(db: PGliteInterface, seed: Seed): Promise<Engine> {
    await db.exec(`
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      CREATE EXTENSION IF NOT EXISTS vector;
      CREATE ROLE app_user NOLOGIN;
      CREATE ROLE analyst NOLOGIN;
    `)

    const types = await db.query<{ oid: number; name: string }>(
      'SELECT oid::int AS oid, format_type(oid, NULL) AS name FROM pg_type',
    )

    const { rows } = await db.query<{ version: string }>(`SELECT current_setting('server_version') AS version`)
    const { version } = invariant(rows[0], 'Postgres doesn’t say which version it is.')

    return new Engine(db, seed, version, new Map(types.rows.map((r) => [r.oid, r.name])))
  }

  /** Drops and reloads the workspace with fresh original data (takes about 30 ms). */
  async reset(workspace: Workspace): Promise<void> {
    await this.leaveTransaction()
    await this.resetSession()

    await this.db.exec(`
      SET client_min_messages = warning;
      DROP SCHEMA IF EXISTS ${workspace} CASCADE;
      CREATE SCHEMA ${workspace};
      RESET client_min_messages;
      SET search_path = ${workspace}, public;
      GRANT USAGE ON SCHEMA ${workspace} TO app_user, analyst;
      ${this.seed.schema}
      ${this.seed.rows}
      ANALYZE customers, products, orders, order_items;
    `)

    this.lastWorkspace = workspace
  }

  /**
   * Resumes an existing workspace. Because all workspaces share one session, resets session roles and settings when
   * switching from a different workspace while preserving them within the same one.
   */
  async enter(workspace: Workspace): Promise<void> {
    await this.leaveTransaction()
    const found = await this.db.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [workspace])
    if (found.rows.length === 0) return this.reset(workspace)

    if (this.lastWorkspace !== workspace) await this.resetSession()

    await this.db.exec(`SET search_path = ${workspace}, public;`)
    this.lastWorkspace = workspace
  }

  /** Resets session-scoped state (roles, settings, prepared statements, temp tables) not owned by a workspace. */
  private async resetSession(): Promise<void> {
    await this.db.exec(`
      RESET SESSION AUTHORIZATION;
      RESET ROLE;
      RESET ALL;
      DEALLOCATE ALL;
      DISCARD TEMP;
      SET timezone = 'UTC';
    `)
  }

  /** Executes a script statement by statement, continuing past errors like psql. */
  async run(sql: string, params?: string[]): Promise<RunResult> {
    return cut(await this.runInFull(sql, params))
  }

  private async runInFull(sql: string, params?: string[]): Promise<RunResult> {
    const statements: StatementResult[] = []
    const t0 = performance.now()

    for (const { text, start } of splitStatements(sql)) {
      const notices: string[] = []

      const options = {
        rowMode: 'array' as const,
        parsers: this.asText,
        onNotice: (n: { severity?: string; message?: string }) => {
          notices.push(`${n.severity ?? 'NOTICE'}: ${n.message ?? ''}`)
        },
      }

      try {
        const res = params?.length
          ? await this.db.query<Cell[]>(text, params, options)
          : (await this.db.exec(text, options)).at(-1)

        statements.push(this.describe(text, res as Results<Cell[]>, notices))
      } catch (e) {
        statements.push({
          command: labelOf(text),
          columns: null,
          rows: [],
          count: null,
          notices,
          error: toPgError(e, sql, start),
        })
      }
    }

    const ms = performance.now() - t0
    await this.leaveTransaction()

    // Stack overflows in Postgres look like empty results and corrupt subsequent queries; verify the engine is still alive.
    const { rows } = await this.db.query('SELECT 1')
    if (rows.length !== 1) throw new Error('Postgres has crashed.')

    return { statements, ms }
  }

  private describe(sql: string, res: Results<Cell[]>, notices: string[]): StatementResult {
    const label = labelOf(sql)
    const hasRows = res.fields.length > 0

    return {
      // Prefer Postgres's command tag here: it reports the inner command for `WITH ... INSERT` and `ROLLBACK` on failed `COMMIT`.
      command: label === 'WITH' || label === 'COMMIT' ? (res.command ?? label) : label,
      columns: hasRows
        ? res.fields.map((f) => ({ name: f.name, type: this.typeNames.get(f.dataTypeID) ?? 'unknown' }))
        : null,
      rows: hasRows ? res.rows : [],
      count: res.rowCount ?? null,
      notices,
    }
  }

  close(): Promise<void> {
    return this.db.close()
  }

  private async leaveTransaction(): Promise<void> {
    await this.db.exec('ROLLBACK;', { onNotice: () => {} })
  }

  /** Grades an answer by its result, first against the visible dataset and then with the hidden dataset. */
  async grade(drill: DrillSpec, answer: string): Promise<Verdict> {
    const statements = splitStatements(answer)
    if (statements.length === 0) return { ok: false, code: 'empty' }

    const written = stripComments(answer)

    const rule = (drill.text ?? []).findIndex(
      ({ must, mustNot }) =>
        (must !== undefined && !new RegExp(must, 'i').test(written)) ||
        (mustNot !== undefined && new RegExp(mustNot, 'i').test(written)),
    )

    if (rule !== -1) return { ok: false, code: 'text-rule', rule }

    const visible = await this.gradeOn('visible', drill, answer)
    if ('code' in visible) return visible

    const hidden = await this.gradeOn('hidden', drill, answer, visible)
    if ('code' in hidden) return hidden

    const { result, orders } = hidden

    if (drill.atomic) {
      const after = await this.crash(
        drill,
        statements.map((s) => s.text),
      )

      if (after !== null) return { ok: false, code: 'half-done', after, result }
    }

    if (drill.planUses) {
      const texts = statements.map((s) => s.text)
      // Statement that produced the result set (not always the last, as a COMMIT may follow).
      const at = result.statements.findLastIndex((s) => s.columns)
      const query = texts[at]

      if (query === undefined || !(await this.planUses(drill, drill.planUses, texts.slice(0, at), query))) {
        return { ok: false, code: 'wrong-plan', result }
      }
    }

    return { ok: true, code: 'correct', reordered: orders.every(isReordered), result }
  }

  /**
   * Grades an answer against the solution on one dataset, returning a `Verdict` on failure. `before` carries the valid
   * column orders from the prior dataset so both datasets require the same column mapping.
   */
  private async gradeOn(dataset: Dataset, drill: DrillSpec, answer: string, before?: Fit): Promise<Fit | Verdict> {
    const prepare = [drill.setup, dataset === 'hidden' ? drill.hidden : ''].filter(Boolean).join('\n')
    const want = await this.outcome(drill, prepare, drill.solution)
    const got = await this.outcome(drill, prepare, answer)
    const error = got.run.statements.find((s) => s.error)?.error
    if (error) return { ok: false, code: 'postgres-error', dataset, error }

    const { result, orders } = before ?? {
      result: cut(got.run),
      // Probes verify specific stored columns, so column reordering is disallowed.
      orders: columnOrders(want.answer, got.answer, !drill.probe),
    }

    const fitting: number[][] = []
    const differences: Difference[] = []

    for (const order of orders) {
      const difference = compare(want.answer, got.answer, drill, order, dataset)
      if (difference) differences.push(difference)
      else fitting.push(order)
    }

    if (fitting.length > 0) return { result, orders: fitting }

    const difference = differences.reduce((a, b) => (wrongRows(b) < wrongRows(a) ? b : a))

    return { ok: false, code: 'mismatch', dataset, difference, result }
  }

  /**
   * Simulates a crash after each statement to verify all-or-nothing atomicity. Returns the 1-based statement index of
   * the first partial state, or null if atomic.
   */
  private async crash(drill: DrillSpec, statements: string[]): Promise<number | null> {
    const left = async (count: number) => {
      const { answer } = await this.outcome(drill, drill.setup ?? '', statements.slice(0, count).join(';\n'))

      return JSON.stringify(answer?.rows)
    }

    const allowed = [await left(0), await left(statements.length)]
    for (let n = 1; n < statements.length; n++) if (!allowed.includes(await left(n))) return n

    return null
  }

  private async outcome(drill: DrillSpec, prepare: string, sql: string) {
    await this.reset('drill')
    if (prepare) await this.db.exec(prepare)

    const run = await this.runInFull(sql)
    if (!drill.probe) return { run, answer: run.statements.findLast((s) => s.columns) }

    await this.db.exec(`RESET ROLE; SET search_path = drill, public; SET timezone = 'UTC';`)

    return { run, answer: (await this.runInFull(drill.probe)).statements.at(-1) }
  }

  /**
   * Returns whether `query`'s execution plan includes `text`. Runs `before` statements first so prerequisite objects
   * (such as views) exist.
   */
  private async planUses(drill: DrillSpec, text: string, before: string[], query: string): Promise<boolean> {
    await this.reset('drill')
    if (drill.setup) await this.db.exec(drill.setup)

    // The practice table fits on one page so sequential scans always win; disabling them tests whether the query *can*
    // use the index (as with 10 million rows). LOCAL scopes the setting to this transaction so playground plans stay
    // unchanged.
    const { statements } = await this.runInFull(
      [
        ...before,
        'BEGIN',
        'SET LOCAL enable_seqscan = off',
        'SET LOCAL enable_bitmapscan = off',
        `EXPLAIN ${query}`,
        // Place semicolons on a new line so trailing `--` comments do not swallow them.
      ].join('\n;'),
    )

    const plan = invariant(statements.at(-1), 'EXPLAIN has not run.')

    // Postgres cannot EXPLAIN all row-returning statements (e.g., FETCH); those yield no rows.
    return plan.rows.some(([line]) => line?.includes(text))
  }
}

/** Extracts a statement's command label, including object kind for DDL (e.g., `CREATE TABLE` rather than `CREATE`). */
const labelOf = (sql: string): string => {
  const words =
    stripComments(sql)
      .trim()
      .toUpperCase()
      .match(/[A-Z]+/g) ?? []

  const noise = new Set(['UNIQUE', 'OR', 'REPLACE', 'TEMP', 'TEMPORARY', 'UNLOGGED'])
  const [first = '', ...rest] = words
  if (!['CREATE', 'ALTER', 'DROP', 'REFRESH'].includes(first)) return first

  const kind = rest.find((w) => !noise.has(w)) ?? ''

  return `${first} ${kind === 'MATERIALIZED' ? 'MATERIALIZED VIEW' : kind}`
}

function toPgError(e: unknown, source: string, start: number): PgError {
  const err = e as { message?: string; detail?: string; hint?: string; position?: string }
  const position = Number(err.position)

  return {
    message: err.message ?? String(e),
    ...(err.detail && { detail: err.detail }),
    ...(err.hint && { hint: err.hint }),
    ...(position > 0 && { line: lineAt(source, start + position - 1) }),
  }
}
