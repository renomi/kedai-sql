import { expect, test } from 'vitest'

import { prefersIndonesian } from '../prefers-indonesian'

// Readers can configure an ordered list of preferred browser languages; Playwright only sets a single locale, so
// browser tests cannot cover multi-language lists.
test.each([
  [['jv', 'ID-id', 'en'], true],
  [['de', 'en-GB', 'id'], false],
])('%j → %s', (languages, expected) => {
  expect(prefersIndonesian(languages)).toBe(expected)
})
