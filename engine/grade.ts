import { invariant } from './assert.ts'
import type { Cell, Column, Dataset, Difference, DrillSpec, StatementResult } from './types.ts'

/**
 * Compares an answer's result against the solution without touching Postgres (`Engine` in `core.ts` executes both and
 * supplies the outputs).
 */

const NUMERIC = /^(smallint|integer|bigint|numeric|real|double precision)/

/**
 * Normalizes equivalent cell representations (e.g., `24.0` vs `24.00` or JSON key order); `'24'` and `24` already match
 * as text.
 */
const canonical = (cell: Cell, type: string): Cell => {
  if (cell === null) return null
  if (type === 'json' || type === 'jsonb') return JSON.stringify(sortKeys(JSON.parse(cell)))
  if (!NUMERIC.test(type) || !/^-?\d+(\.\d+)?$/.test(cell)) return cell

  return cell.includes('.') ? cell.replace(/\.?0+$/, '') : cell
}

const sortKeys = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortKeys)
  if (v === null || typeof v !== 'object') return v

  return Object.fromEntries(
    Object.entries(v)
      .toSorted(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => [k, sortKeys(x)]),
  )
}

/** Serializes a row into a canonical comparison key so equal rows produce identical strings. */
const keyOf = (row: Cell[], columns: Column[]) =>
  JSON.stringify(
    row.map((cell, i) => canonical(cell, invariant(columns[i], 'A row has more cells than there are columns.').type)),
  )

/** Reorders columns or row cells according to `order`. */
const inOrder = <T extends Column | Cell>(items: T[], order: number[]): T[] =>
  order.map((i) => {
    const item = items[i]
    // Null is a valid SQL cell value; only `undefined` indicates a missing column.
    if (item === undefined) throw new Error(`There is no column ${i + 1}.`)

    return item
  })

/** Returns true if `order` differs from the identity permutation. */
export const isReordered = (order: number[]): boolean => order.some((from, to) => from !== to)

/**
 * Determines candidate mappings from `got` columns to `want` columns, with the as-written order first. SQL column order
 * is arbitrary; without this, a swapped column would report "8 rows missing" and send the reader hunting for a join bug.
 */
export function columnOrders(
  want: StatementResult | undefined,
  got: StatementResult | undefined,
  free: boolean,
): number[][] {
  const wanted = want?.columns ?? []
  const own = wanted.map((_, i) => i)
  if (!free || !want || !got?.columns || got.columns.length !== wanted.length) return [own]

  // Match by column name when all names match; otherwise `max(price) AS lowest` could pass.
  const names = got.columns.map((c) => c.name)
  const byName = wanted.map((c) => names.indexOf(c.name))
  if (!byName.includes(-1) && new Set(byName).size === own.length) return isReordered(byName) ? [own, byName] : [own]

  // With differing column names, pair columns only if their multisets of values match.
  if (got.rows.length !== want.rows.length) return [own]

  const valuesOf = (columns: Column[], rows: Cell[][]): string[] =>
    columns.map((column, i) =>
      rows
        .map((row) => keyOf(inOrder(row, [i]), [column]))
        .toSorted()
        .join(),
    )

  const ours = valuesOf(wanted, want.rows)
  const theirs = valuesOf(got.columns, got.rows)
  const found: number[][] = []

  const place = (taken: number[]): void => {
    if (found.length === 20) return

    if (taken.length === own.length) {
      found.push(taken)

      return
    }

    for (const i of own) if (!taken.includes(i) && theirs[i] === ours[taken.length]) place([...taken, i])
  }

  place([])

  return [own, ...found.filter(isReordered)]
}

/** Total mismatched rows in a `Difference`, used to pick the closest column mapping. */
export const wrongRows = (d: Difference): number => (d.code === 'rows' ? d.missing + d.extra : 0)

export function compare(
  want: StatementResult | undefined,
  answer: StatementResult | undefined,
  { ordered, probe }: DrillSpec,
  order: number[],
  dataset: Dataset,
): Difference | null {
  if (!want?.columns) throw new Error('The solution returns no rows to compare. Add a probe to the drill.')
  if (!answer?.columns) return { code: 'no-result' }

  const { columns } = want

  const got =
    answer.columns.length === order.length
      ? { columns: inOrder(answer.columns, order), rows: answer.rows.map((row) => inOrder(row, order)) }
      : { columns: answer.columns, rows: answer.rows }

  const expected = columns.map((c) => c.name)
  const names = got.columns.map((c) => c.name)
  if (expected.length !== names.length) return { code: 'column-count', expected, got: names.length }

  const ours = want.rows.map((row) => ({ row, key: keyOf(row, columns) }))
  const theirs = got.rows.map((row) => ({ row, key: keyOf(row, got.columns) }))
  const missing = subtract(ours, theirs)
  const extra = subtract(theirs, ours)

  if (missing.length === 0 && extra.length === 0) {
    return ordered && ours.some(({ key }, i) => key !== theirs[i]?.key) ? { code: 'order' } : null
  }

  // If zero rows match and column names differ on the visible dataset, the reader likely selected the wrong column.
  const otherNames = dataset === 'visible' && expected.join() !== names.join()

  const nothingFits =
    !probe && otherNames && expected.length > 1 && got.rows.length > 0 && missing.length === want.rows.length

  return {
    code: 'rows',
    missing: missing.length,
    extra: extra.length,
    ...(nothingFits && { expectedColumns: expected }),
    sample: { columns, missing: missing.slice(0, 5), extra: extra.slice(0, 5) },
  }
}

/** A row paired with its canonical key from `keyOf`. */
type KeyedRow = { row: Cell[]; key: string }

/** Multiset difference: rows in `rows` absent from `other`, preserving duplicate counts. */
function subtract(rows: KeyedRow[], other: KeyedRow[]): Cell[][] {
  const left = new Map<string, number>()
  for (const { key } of other) left.set(key, (left.get(key) ?? 0) + 1)

  const missing = rows.filter(({ key }) => {
    const n = left.get(key) ?? 0
    left.set(key, n - 1)

    return n <= 0
  })

  return missing.map(({ row }) => row)
}
