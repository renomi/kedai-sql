import { readdirSync } from 'node:fs'

import { expect, test } from 'vitest'

import { recipes } from '#content/cheatsheet/cheatsheet.ts'
import { episodes } from '#content/episodes/index.ts'
import { ORDERS, receiptSql } from '#content/home/receipt.ts'
import { homeWalkthrough } from '#content/home/walkthrough.ts'
import { playgroundSql } from '#content/playground/playground.ts'

import { snippetsOf } from '../../scripts/compile/snippets.ts'

/**
 * All code that a reader sees has to look the same: two spaces for each level, and nothing lined up with the line
 * above.
 * The formatter takes care of TypeScript, but it doesn't touch SQL, not even a query inside of TypeScript.
 */

type Shown = {
  where: string
  lang: string
  code: string
}

/** The fields of a block that contain SQL for the reader. */
const SQL = new Set(['sql', 'setup', 'starter', 'solution'])

function shownIn(value: unknown, where: string): Shown[] {
  if (typeof value !== 'object' || value === null) return []

  const { id, lang, code } = value as Record<string, unknown>
  const place = typeof id === 'string' ? `${where} › ${id}` : where

  return [
    ...(typeof lang === 'string' && typeof code === 'string' ? [{ where: place, lang, code }] : []),
    ...Object.entries(value).flatMap(([key, child]) => {
      // The proof of an answer is only for the tests, so no reader sees it.
      if (key === 'proof') return []
      if (SQL.has(key) && typeof child === 'string') return [{ where: `${place} › ${key}`, lang: 'sql', code: child }]

      return shownIn(child, place)
    }),
  ]
}

const folder = 'content/episodes'

const all: Shown[] = [
  ...episodes.flatMap((e) => shownIn(e.blocks, e.id)),
  ...shownIn(recipes, 'cheat sheet'),
  ...shownIn(homeWalkthrough, 'home'),
  { where: 'home › receipt', lang: 'sql', code: receiptSql(ORDERS.first) },
  { where: 'playground', lang: 'sql', code: playgroundSql },
  ...readdirSync(new URL(`../../${folder}`, import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name }) =>
      Object.entries(snippetsOf(`${folder}/${name}`)).map(([id, code]) => ({
        where: `${name} › ${id}`,
        lang: 'ts',
        code,
      })),
    ),
]

const depthOf = (line: string) => /^ */.exec(line)![0].length

/** Lists what is wrong with the style of a piece of code, with the line of each problem. */
function flawsOf({ where, lang, code }: Shown): string[] {
  let above = 0

  return code.split('\n').flatMap((line) => {
    const depth = depthOf(line)
    const leap = depth - above
    if (line) above = depth

    const flaws = [
      line.includes('\t') && 'has a tab',
      /\s$/.test(line) && 'ends with a space',
      line.length > 80 && 'is longer than 80 characters',
      depth % 2 === 1 && 'starts with an odd number of spaces',
      leap > 2 && 'goes more than two spaces deeper at once',
    ].filter((flaw) => flaw !== false)

    return flaws.map((flaw) => `${where} (${lang}) ${flaw}: ${line}`)
  })
}

test('all code is indented by two spaces, and no line is too long', () => {
  // Make sure that the test has found enough code. Otherwise, it could pass because there was nothing to check.
  for (const [lang, least] of [
    ['sql', 350],
    ['ts', 15],
    ['sh', 1],
  ] as const)
    expect(all.filter((shown) => shown.lang === lang).length, lang).toBeGreaterThanOrEqual(least)
  expect(all.flatMap(flawsOf)).toEqual([])
})
