import { expect, test } from 'vitest'

import { lostMarks } from '../translations.ts'

test('a translation keeps the code, the terms and the links of the English text', () => {
  const english = 'Use `GROUP BY` with an [[aggregate]], as in {ep:joins}.'

  expect(lostMarks(english, 'Pakai `GROUP BY` bareng [[aggregate]], kayak di {ep:joins}.')).toEqual({
    lost: [],
    added: [],
  })

  expect(lostMarks(english, 'Pakai `GROUP` bareng aggregate, kayak di {ep:joins}.')).toEqual({
    lost: ['[[aggregate]]', '`GROUP BY`'],
    added: ['`GROUP`'],
  })
})
