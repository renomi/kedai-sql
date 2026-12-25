import pages from '@generated/pages.json' with { type: 'json' }

import { expect, isSettled, midway, open, test } from './fixtures'

/**
 * Opens every page of the guide at the narrowest supported width (320px), failing on console errors or unexpected
 * rendered HTML.
 */

/** Returns snippets of elements overflowing the right edge of the viewport; wide content must scroll inside its own box. */
const tooWide = () => {
  const room = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth <= room) return []

  const wide = [...document.querySelectorAll('body *')].filter((node) => node.getBoundingClientRect().right > room + 1)

  return wide.slice(0, 3).map((node) => node.outerHTML.slice(0, 160))
}

test.use({ viewport: { width: 320, height: 640 } })

const PARTS = 3

for (const [who, saved] of [
  ['a new reader', null],
  ['somebody in the middle of the year', midway],
] as const) {
  test.describe(`for ${who}`, () => {
    test.use({ saved })

    for (const locale of ['en', 'id']) {
      const all = pages.filter((page) => page.locale === locale)

      for (let part = 0; part < PARTS; part++) {
        test(`fits on 320 pixels and has no complaints, ${locale}, part ${part + 1} of ${PARTS}`, async ({ page }) => {
          for (const { path } of all.filter((_, i) => i % PARTS === part)) {
            await open(page, path)
            await isSettled(page)
            expect(await page.evaluate(tooWide), `${path} is too wide`).toEqual([])
          }
        })
      }
    }
  })
}
