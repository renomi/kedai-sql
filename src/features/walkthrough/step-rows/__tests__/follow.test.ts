import { describe, expect, test } from 'vitest'

import { follow, type Rows } from '../follow'

const table = (names: string, ...rows: (string | null)[][]): Rows => ({
  columns: names.split(' ').map((name) => ({ name })),
  rows,
})

const same = (row: number) => ({ row, isSame: true })
const outOf = (row: number) => ({ row, isSame: false })

describe('follow', () => {
  test('a filter keeps some rows, and the others go nowhere', () => {
    const before = table('id status', ['1', 'paid'], ['2', 'refunded'], ['3', 'paid'])
    const after = table('id status', ['1', 'paid'], ['3', 'paid'])

    expect(follow(before, after)).toEqual({
      columns: [0, 1],
      origins: [same(0), same(2)],
      targets: [0, undefined, 1],
    })
  })

  test('columns are found by their name, wherever they stand', () => {
    const before = table('id total parcels', ['1', '145', '2'])
    const after = table('parcels id units', ['2', '1', '3'])
    expect(follow(before, after)).toEqual({ columns: [2, 0, undefined], origins: [same(0)], targets: [0] })
  })

  test('GROUP BY takes many rows into one', () => {
    const before = table('id customer', ['1', '105'], ['2', '105'], ['3', '107'], ['4', '105'])
    const after = table('customer spent', ['105', '510'], ['107', '205'])

    expect(follow(before, after)).toEqual({
      columns: [1, undefined],
      origins: [same(0), same(2)],
      targets: [0, 0, 1, 0],
    })
  })

  test('without GROUP BY, the rows come out of their group again', () => {
    const before = table('customer spent', ['105', '510'], ['107', '205'])
    const after = table('id customer', ['1', '105'], ['2', '105'], ['3', '107'])
    expect(follow(before, after).origins).toEqual([same(0), outOf(0), same(1)])
  })

  test('a column without a single common value says nothing', () => {
    const before = table('customer spent', ['105', '510'], ['107', '205'])
    const after = table('id customer spent', ['1', '105', '715'], ['2', '105', '715'], ['3', '107', '715'])
    expect(follow(before, after).origins).toEqual([same(0), outOf(0), same(1)])
  })

  test('rows that look alike are paired in their order', () => {
    const before = table('parcels', ['1'], ['1'], ['2'], ['1'])
    const after = table('parcels units', ['2', '9'], ['1', '9'], ['1', '9'])

    expect(follow(before, after)).toEqual({
      columns: [0, undefined],
      origins: [same(2), same(0), same(1)],
      targets: [1, 2, 0, 2],
    })
  })

  test('an empty cell equals another empty cell, and not an empty text', () => {
    const before = table('a b', [null, 'x'], ['', 'x'])
    const after = table('a c', ['', 'y'], [null, 'y'])
    expect(follow(before, after).targets).toEqual([1, 0])
  })

  test('results without a common column have nothing to do with each other', () => {
    const before = table('id revenue', ['1', '5'], ['2', '6'])
    const after = table('order_id parcels', ['1', '2'])

    expect(follow(before, after)).toEqual({
      columns: [undefined, undefined],
      origins: [undefined],
      targets: [undefined, undefined],
    })
  })
})
