import { describe, expect, test } from 'vitest'

import type { Walkthrough } from '@generated'

import { shapeOf } from '../shape'

const step = (lines: string[], rows: number) =>
  ({
    sql: lines.join('\n'),
    recording: { statements: [{ rows: Array.from({ length: rows }, () => ['1']) }] },
  }) as unknown as Walkthrough['steps'][number]

describe('shapeOf', () => {
  test('a long result scrolls, and shows half a row to say so', () => {
    const eight = shapeOf({ steps: [step(['a'], 8)] })
    const twenty = shapeOf({ steps: [step(['a'], 20)] })
    expect(eight.scrolls).toBe(false)
    expect(twenty.scrolls).toBe(true)
    expect(twenty.rows).toBeLessThan(eight.rows)
  })

  test('the query moves to where it leaves no hole', () => {
    expect(shapeOf({ steps: [step(['a', 'b'], 8)] }).place).toBe('beside')

    expect(
      shapeOf({
        steps: [
          step(
            Array.from({ length: 15 }, () => 'a'),
            4,
          ),
        ],
      }).place,
    ).toBe('under')

    expect(shapeOf({ steps: [step(['a'.repeat(60)], 8)] }).place).toBe('above')
  })
})
