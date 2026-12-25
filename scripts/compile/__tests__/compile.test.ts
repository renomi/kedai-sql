import assert from 'node:assert/strict'

import { beforeAll, describe, test } from 'vitest'

import { parsePassage } from '#content/markup/markup.ts'
import type { Prose, Rich } from '#content/markup/rich.ts'

import { record } from '../../record.ts'
import { lostMarks } from '../../translations.ts'
import { codeStyles, highlight } from '../code.ts'
import { addresses, type Compiled, compile, locales, references as refs } from '../index.ts'
import { readPo, writePo } from '../po.ts'
import type { Translator } from '../translate.ts'
import type { Locale } from '../types.ts'

test('PO files survive being written and read', () => {
  const entries = [
    { id: 'Say "hi" \\ now', text: 'Bilang "hai"', note: 'text' },
    { id: '- a\n- b', text: '- x\n- y' },
    { id: 'open', text: '' },
  ]

  assert.deepEqual(readPo(writePo(entries), 'x.po'), entries)
  assert.throws(() => readPo('msgid "a"\nmsgstr broken', 'x.po'), /x\.po:2/)
})

test('a translation that a PO editor has only guessed never gets onto a page', () => {
  assert.throws(() => readPo('#. text\n#, fuzzy, c-format\nmsgid "a"\nmsgstr "b"', 'x.po'), /x\.po:2: .*fuzzy/)
  assert.throws(() => readPo('msgid "a"\nmsgstr "b"\n\n#~ msgid "c"\n#~ msgstr "d"', 'x.po'), /x\.po:4/)
})

test('highlighting keeps every character, and colours the SQL inside TypeScript', () => {
  const lines = highlight(
    'const rows = await db.query(`\n  SELECT id, total_idr FROM orders\n  WHERE status = $1 AND total_idr > 100\n`)',
    'ts',
  )

  assert.deepEqual(lines[1]!.slice(0, 2), ['  ', ['kw', 'SELECT']])
  assert.ok(lines[2]!.some((t) => t[0] === 'param' && t[1] === '$1'))

  // Light/dark colour pair for a token; the generated stylesheet must define a matching class.
  const [colours, word] = lines[0]![0]!
  assert.equal(word, 'const')
  assert.match(colours!, /^[\da-f]{6}-[\da-f]{6}$/)
  assert.ok(codeStyles().includes(`.tok-${colours} { color: light-dark(`))
})

describe('compiled', () => {
  const all = {} as Record<Locale, { output: Compiled; translators: Translator[] }>

  beforeAll(async () => {
    const { recordings } = await record()
    for (const locale of locales) all[locale] = compile(locale, recordings)
  })

  test.each(locales)('no markup is left over in %s', (locale) => {
    const visible = (rich: Rich): string =>
      rich.map((x) => (typeof x === 'string' ? x : 'c' in x ? visible(x.c) : '')).join('')

    for (const { passages, known } of all[locale].translators) {
      for (const passage of passages.keys()) {
        const block: Prose[number] = parsePassage(known.get(passage) ?? passage, refs)
        for (const line of block.t === 'p' ? [block.c] : block.items)
          assert.doesNotMatch(visible(line), /\*\*|\[\[|\]\]|\{ep:|`|["']/, passage)
      }
    }
  })

  test('both languages have the same blocks, sections and links', () => {
    for (const id of Object.keys(all.en.output.episodes)) {
      const blocks = (l: Locale) =>
        all[l].output.episodes[id]!.blocks.map((b) => [
          b.t,
          'id' in b ? b.id : '',
          b.t === 'questions'
            ? b.items.map((q) => [q.id, q.options.map((o) => o.ok), q.read.episode.id, q.read.section?.id])
            : '',
        ])

      assert.deepEqual(blocks('id'), blocks('en'), id)
    }
  })

  test('the place of the right answer gives nothing away', () => {
    const at = [0, 0, 0, 0]
    for (const e of Object.values(all.en.output.episodes))
      for (const b of e.blocks)
        if (b.t === 'questions') for (const q of b.items) at[q.options.findIndex((o) => o.ok)]!++
    const total = at.reduce((a, b) => a + b, 0)
    assert.equal(total, 117)
    for (const n of at.slice(0, 3)) assert.ok(n > total / 6 && n < total / 2, `right answers by place: ${at}`)
  })

  test('nothing that only the tests need reaches the pages', () => {
    const pages = JSON.stringify(all.en.output)
    for (const key of ['"accept"', '"reject"', '"proof"']) assert.ok(!pages.includes(key), key)
  })

  test('every translation still has its English passage', () => {
    const lost = all.id.translators.flatMap((t) =>
      [...t.known.keys()].filter((k) => !t.passages.has(k)).map((k) => `${t.file}: ${k}`),
    )

    assert.deepEqual(lost, [])
  })

  test('every translation keeps the code, the glossary words and the links of its English passage', () => {
    const changed = all.id.translators.flatMap(({ file, passages, known }) =>
      [...known].flatMap(([english, text]) => {
        if (!passages.has(english)) return []

        const { lost, added } = lostMarks(english, text)

        return lost.length + added.length > 0 ? [{ file, english, lost, added }] : []
      }),
    )

    assert.deepEqual(changed, [])
  })
})

test('every page exists in both languages, under the same slug', () => {
  const pages = addresses()
  assert.equal(pages.length, 2 * (1 + 21 + 4 + 1 + 43))
  assert.equal(new Set(pages.map((p) => p.path)).size, pages.length)

  assert.deepEqual(
    pages.find((p) => p.path === '/id/episodes/nulls'),
    {
      path: '/id/episodes/nulls',
      locale: 'id',
      alternates: { en: '/episodes/nulls', id: '/id/episodes/nulls' },
      index: true,
    },
  )
})
