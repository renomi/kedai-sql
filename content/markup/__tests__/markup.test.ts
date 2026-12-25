import assert from 'node:assert/strict'

import { test } from 'vitest'

import { parseLine, parsePassage, passagesOf } from '#content/markup/markup.ts'
import { plain } from '#content/markup/rich.ts'

import { references as refs } from '../../../scripts/compile/index.ts'

test('quotes become typographic, except in code', () => {
  assert.equal(plain(parseLine(`It's "fine" in \`a = 'b'\`, isn't it?`, refs)), `It’s “fine” in a = 'b', isn’t it?`)
  assert.equal(plain(parseLine('Say "`x`" twice', refs)), 'Say “x” twice')
})

test('markup becomes data', () => {
  assert.deepEqual(parseLine('It costs **Rp 90.000**.', refs), [
    'It costs ',
    { t: 'strong', c: ['Rp\u00a090.000'] },
    '.',
  ])

  assert.equal(plain(parseLine('8 KB in 0.5 ms, 9 seconds', refs)), '8\u00a0KB in 0.5\u00a0ms, 9 seconds')
  assert.equal(plain(parseLine('#general · Friday', refs)), '#general\u00a0· Friday')

  assert.deepEqual(parseLine('*Every* `a*b` is **one `x` two**', refs), [
    { t: 'em', c: ['Every'] },
    ' ',
    { t: 'code', text: 'a*b' },
    ' is ',
    { t: 'strong', c: ['one ', { t: 'code', text: 'x' }, ' two'] },
  ])

  assert.deepEqual(
    parseLine('An [[aggregate|agregat]], see {ep:joins} or [the docs](https://example.com/a_b).', refs),
    [
      'An ',
      { t: 'term', id: 'aggregate', c: ['agregat'] },
      ', see ',
      { t: 'episode', id: 'joins', n: 4 },
      ' or ',
      { t: 'link', href: 'https://example.com/a_b', c: ['the docs'] },
      '.',
    ],
  )

  assert.throws(() => parseLine('[[nonsense]]', refs), /Unknown glossary term/)
  assert.throws(() => parseLine('{ep:nonsense}', refs), /Unknown episode/)
})

test('a passage is a paragraph or a whole list', () => {
  assert.deepEqual(passagesOf('One\n  goes on.\n\n- a\n  b\n- c\n\nLast'), ['One goes on.', '- a b\n- c', 'Last'])
  assert.deepEqual(parsePassage('1. a\n2. b', refs), { t: 'ol', items: [['a'], ['b']] })
})
