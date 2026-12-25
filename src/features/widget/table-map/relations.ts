import type { SchemaTable } from '@generated'

/** Grid coordinates of each table on the schema map, grouping related tables nearby. */
export const MAP = [
  ['roasteries', 'products', 'inventory', 'webhook_events'],
  ['customers', 'orders', 'order_items', 'shipments'],
  ['opt_outs', 'email_jobs'],
]

export type Relations = {
  /** Tables referenced by this table via foreign keys. */
  up: string[]
  /** Tables that reference this table via foreign keys. */
  down: string[]
  /** True for self-referential tables (e.g., `customers.referred_by`). */
  toItself: boolean
}

export function relationsOf(table: SchemaTable, tables: SchemaTable[]): Relations {
  const { name } = table
  const parents = ({ columns }: SchemaTable) => new Set(columns.flatMap((c) => c.references ?? []))
  const own = parents(table)

  return {
    up: [...own].filter((parent) => parent !== name),
    down: tables.filter((other) => other.name !== name && parents(other).has(name)).map((other) => other.name),
    toItself: own.has(name),
  }
}

/** Center coordinates of a table in unit grid space (1x1 per cell). */
function middleOf(name: string): { x: number; y: number } {
  for (const [y, names] of MAP.entries()) {
    const x = names.indexOf(name)
    if (x !== -1) return { x: x + 0.5, y: y + 0.5 }
  }

  throw new Error(`The table “${name}” has no place on the map.`)
}

/**
 * SVG cubic Bezier path between two table centers; table cards mask both endpoints so only the connecting segment shows.
 */
export function lineBetween(a: string, b: string): string {
  const from = middleOf(a)
  const to = middleOf(b)
  const isPastAnother = from.y === to.y && Math.abs(from.x - to.x) > 1

  // Route through the gap below the row when skipping over an intermediate table so the line does not appear to connect
  // to it.
  const via = isPastAnother ? from.y + 0.75 : (from.y + to.y) / 2

  return `M${from.x} ${from.y}C${from.x} ${via} ${to.x} ${via} ${to.x} ${to.y}`
}
