import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { episodes } from '#content/episodes/index.ts'
import { receiptSql, ORDERS } from '#content/home/receipt.ts'
import { homeWalkthrough } from '#content/home/walkthrough.ts'
import { playgroundSql } from '#content/playground/playground.ts'
import type { Block, Example } from '#content/types.ts'
import { anatomySql } from '#content/widgets/widgets.ts'
import { invariant } from '#engine/assert.ts'
import type { Engine } from '#engine/core.ts'
import type { RunResult } from '#engine/types.ts'

import type { SchemaTable } from './compile/types.ts'
import { createEngine, seed } from './postgres.ts'

type Run = {
  key: string
  sql: string
  setup?: string
  params?: string[]
  /** Expect at least one statement to fail in Postgres. */
  fails?: boolean
}

export type Recordings = {
  /** Postgres version used for the recordings. */
  version: string
  /** Shop tables introspected from `pg_catalog` after seeding so the schema map stays in sync. */
  tables: SchemaTable[]
  /** Recorded Postgres outputs keyed by `<blockId>/<part>`. */
  runs: Record<string, RunResult>
}

/** Interpolates an example's knob value into its SQL template. */
const fill = ({ knob }: Pick<Example, 'knob'>, sql: string): string =>
  knob ? sql.replaceAll(`{{${knob.id}}}`, () => knob.value) : sql

/** Extracts every query in a block that requires a recorded result. */
function runsOf(block: Block): Run[] {
  switch (block.t) {
    case 'example':
      return block.presets.map((p, i) => ({
        key: `${block.id}/${i}`,
        sql: fill(block, p.sql),
        setup: block.setup,
        params: p.bind && [invariant(block.knob, `${block.id}: an example without a knob has no value for $1`).value],
        fails: p.fails,
      }))
    case 'comparison':
      return (['weaker', 'better'] as const)
        .filter((side) => !block[side].still)
        .map((side) => ({
          key: `${block.id}/${side}`,
          sql: block[side].sql,
          setup: block.setup,
          fails: block[side].fails,
        }))
    case 'walkthrough':
      return block.steps.map((s, i) => ({ key: `${block.id}/${i}`, sql: s.sql }))
    default:
      return []
  }
}

const allRuns = (): Run[] => [
  { key: 'home/receipt', sql: receiptSql(ORDERS.first) },
  { key: 'playground/start', sql: playgroundSql },
  { key: 'tables/anatomy', sql: anatomySql },
  ...runsOf(homeWalkthrough),
  ...episodes.flatMap((e) => e.blocks.flatMap(runsOf)),
]

/** Resets the `example` schema and executes a single recorded query. */
async function perform(db: Engine, { key, sql, setup, params }: Run): Promise<RunResult> {
  await db.reset('example')

  if (setup) {
    const error = (await db.run(setup)).statements.find((s) => s.error)?.error
    if (error) throw new Error(`${key}: the setup fails: ${error.message}`)
  }

  const run = await db.run(sql, params)

  return { ...run, ms: Math.round(run.ms * 10) / 10 }
}

/** Validates a run against its expected failure flag, returning an error message on mismatch. */
function problemWith(run: Run, { statements }: RunResult): string | undefined {
  const errors = statements.flatMap((s) => (s.error ? [s.error.message] : []))
  if (errors.length > 0 && !run.fails) return `${run.key}: ${errors.join(' / ')}`
  if (errors.length === 0 && run.fails) return `${run.key}: marked as failing, but it runs`

  return undefined
}

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const CACHE = fileURLToPath(new URL('.cache/recordings.json', root))

/**
 * Fingerprint of the seed data, engine sources, recorder script, and PGlite packages; invalidates the recording cache
 * whenever any of them change.
 */
const foundation = (): string =>
  JSON.stringify([
    seed,
    ...['core', 'sql', 'types'].map((name) => read(`engine/${name}.ts`)),
    read('scripts/record.ts'),
    ...['pglite', 'pglite-pgvector'].map(
      (name) => (JSON.parse(read(`node_modules/@electric-sql/${name}/package.json`)) as { version: string }).version,
    ),
  ])

/**
 * Executes all content queries in Postgres and fails if any query violates its expected pass/fail contract.
 * Reuses cached results for unchanged SQL locally; disabled in CI so every example is verified from scratch.
 */
export async function record({ cache = !process.env.CI } = {}): Promise<{ recordings: Recordings; performed: number }> {
  const known: Record<string, unknown> = cache && existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {}
  const kept: Record<string, unknown> = {}
  const base = foundation()
  let db: Promise<Engine> | undefined
  let performed = 0

  const remember = async <T>(about: unknown, work: (engine: Engine) => Promise<T>): Promise<T> => {
    const key = createHash('sha256').update(base).update(JSON.stringify(about)).digest('hex')

    if (!(key in known)) {
      performed++
      known[key] = await work(await (db ??= createEngine()))
    }

    kept[key] = known[key]

    return known[key] as T
  }

  try {
    const runs: Record<string, RunResult> = {}
    const problems: string[] = []

    for (const run of allRuns()) {
      if (runs[run.key]) problems.push(`${run.key}: used twice`)

      const result = await remember([run.sql, run.setup, run.params], (engine) => perform(engine, run))
      runs[run.key] = result
      const problem = problemWith(run, result)
      if (problem) problems.push(problem)
    }

    if (problems.length > 0) throw new Error(`Some examples do not behave as the page says:\n${problems.join('\n')}`)

    const version = await remember('version', async (engine) => engine.version)
    const tables = await remember('tables', readTables)

    if (cache) {
      mkdirSync(new URL('.cache/', root), { recursive: true })
      writeFileSync(CACHE, JSON.stringify(kept))
    }

    return { recordings: { version, tables, runs }, performed }
  } finally {
    await (await db)?.close()
  }
}

async function readTables(db: Engine): Promise<SchemaTable[]> {
  await db.reset('example')

  const { statements } = await db.run(`
    SELECT c.relname,
      (SELECT jsonb_agg(jsonb_build_object(
          'name', a.attname, 'type', format_type(a.atttypid, a.atttypmod), 'nullable', NOT a.attnotnull,
          'default', CASE WHEN a.attidentity <> '' THEN 'next number' ELSE pg_get_expr(d.adbin, d.adrelid) END,
          'pk', EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'p' AND a.attnum = ANY (k.conkey)),
          'unique', EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'u' AND k.conkey = ARRAY[a.attnum]),
          'references', (SELECT k.confrelid::regclass::text FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum]),
          'onDelete', (SELECT CASE k.confdeltype WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN 'SET NULL' END FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.conkey = ARRAY[a.attnum])
        ) ORDER BY a.attnum)
       FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
       WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped) AS columns,
      (SELECT coalesce(jsonb_agg(pg_get_expr(k.conbin, k.conrelid) ORDER BY k.conname), '[]')
       FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'c') AS checks
    FROM pg_class c WHERE c.relnamespace = 'example'::regnamespace AND c.relkind = 'r' ORDER BY c.relname`)

  const tidy = (check: string) =>
    check
      .replace(/^\((.*)\)$/, '$1')
      .replaceAll('::text', '')
      .replace(/(\w+) = ANY \(ARRAY\[(.+)\]\)/, '$1 IN ($2)')

  return statements.flatMap(({ rows }) =>
    rows.map(([name, columns, checks]) => {
      if (!name || !columns || !checks) throw new Error(`The catalogs don’t describe the table ${name} completely.`)

      return { name, columns: JSON.parse(columns), checks: (JSON.parse(checks) as string[]).map(tidy) }
    }),
  )
}
