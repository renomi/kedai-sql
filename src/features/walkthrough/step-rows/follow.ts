import type { Cell, Column } from '@generated'

export type Rows = {
  columns: Pick<Column, 'name'>[]
  rows: Cell[][]
}

/** Index mapping of columns and rows between two consecutive step results. */
export type Follow = {
  /** Index of each new column (by name) in the previous result, or `undefined` if new. */
  columns: (number | undefined)[]
  /**
   * Source row index in the previous result for each new row. When `isSame` is false, it points to the collapsed group
   * row the new row expanded from.
   */
  origins: ({ row: number; isSame: boolean } | undefined)[]
  /** Destination row index in the new result for each old row, or the group row it collapsed into. */
  targets: (number | undefined)[]
}

/**
 * Matches rows and columns between two results using cell values (since Postgres rows have no inherent identity). A
 * shared column with all-unique values acts as an ID; otherwise all shared columns form the key and identical rows
 * pair in order. Remaining duplicate-key rows are linked to their group row to support `GROUP BY` transitions.
 */
export function follow(before: Rows, after: Rows): Follow {
  const columns = after.columns.map(({ name }) => {
    const old = before.columns.findIndex((c) => c.name === name)

    return old === -1 ? undefined : old
  })

  const targets: Follow['targets'] = before.rows.map(() => undefined)

  const shared = columns.flatMap((old, now) => {
    if (old === undefined) return []

    const was = new Set(before.rows.map((row) => row[old]))
    const is = new Set(after.rows.map((row) => row[now]))
    if (was.isDisjointFrom(is)) return []

    return [{ old, now, isId: was.size === before.rows.length && is.size === after.rows.length }]
  })

  if (shared.length === 0) return { columns, origins: after.rows.map(() => undefined), targets }

  const id = shared.find((c) => c.isId)
  const compared = id ? [id] : shared
  const oldKeys = before.rows.map((row) => JSON.stringify(compared.map((c) => row[c.old])))
  const oldRows = Map.groupBy(oldKeys.keys(), (i) => oldKeys[i])

  const origins = after.rows.map((row, i) => {
    const alike = oldRows.get(JSON.stringify(compared.map((c) => row[c.now]))) ?? []
    const same = alike.find((old) => targets[old] === undefined)
    const origin = same ?? alike.at(-1)
    if (origin === undefined) return undefined
    if (same !== undefined) targets[same] = i

    return { row: origin, isSame: same !== undefined }
  })

  for (const alike of oldRows.values()) {
    const group = alike.map((old) => targets[old]).findLast((now) => now !== undefined)
    for (const old of alike) targets[old] ??= group
  }

  return { columns, origins, targets }
}
