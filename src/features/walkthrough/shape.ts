import type { Walkthrough } from '@generated'

/** Line height of SQL in rem; must match `walkthrough.css`. */
const LINE = 1.4

/** Row height in rem, including its divider border. */
const ROW = 2.1625

/** Results exceeding this row count clamp to `CUT` rows and scroll. The trailing half-row signals overflow. */
const MOST_ROWS = 8
const CUT = 6.5

/** Queries with lines longer than this (in characters) span the full card width. */
const LONG_LINE = 46

type Step = Walkthrough['steps'][number]

const linesOf = (sql: string): string[] => sql.split('\n')
const countOf = ({ recording }: Step): number => recording.statements.at(-1)?.rows.length ?? 0

type Shape = {
  /**
   * Layout placement when space permits:
   * - `beside`: query beside the result, below the note.
   * - `under`: query beside the result with the note spanning above both (when the query is taller than its result).
   * - `above`: query stacked above the result, as on narrow viewports.
   */
  place: 'beside' | 'under' | 'above'
  /** Length of the longest SQL line across all steps, in characters. */
  letters: number
  /** Height in rem of the tallest query; `rows` is the corresponding height for the tallest result. */
  code: number
  rows: number
  /** Whether at least one step's result exceeds `MOST_ROWS` and scrolls. */
  scrolls: boolean
  /**
   * Per-step query height and remaining result height (in rem). Their sum is constant across steps so content below
   * does not shift.
   */
  steps: { code: number; rest: number }[]
}

/** Computes walkthrough dimensions statically without DOM measurement so prerendered HTML has exact layout sizes. */
export function shapeOf({ steps }: Pick<Walkthrough, 'steps'>): Shape {
  const letters = Math.max(...steps.flatMap((step) => linesOf(step.sql).map((line) => line.length)))
  const scrolls = steps.some((step) => countOf(step) > MOST_ROWS)
  const rowsOf = (step: Step) => (scrolls ? Math.min(countOf(step), CUT) : countOf(step))
  const heights = steps.map((step) => ({ code: linesOf(step.sql).length * LINE, rows: rowsOf(step) * ROW }))
  const code = Math.max(...heights.map((h) => h.code))
  const rows = Math.max(...heights.map((h) => h.rows))
  const both = Math.max(...heights.map((h) => h.code + h.rows))

  return {
    place: letters > LONG_LINE ? 'above' : rows >= code ? 'beside' : 'under',
    letters,
    code,
    rows,
    scrolls,
    steps: heights.map((h) => ({ code: h.code, rest: both - h.code })),
  }
}
