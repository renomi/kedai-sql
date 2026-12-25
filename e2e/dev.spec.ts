import { expect, inIndonesian, isSettled, KINDS, midway, open, test } from './fixtures'

/**
 * Runs against the dev server, where React reports every difference between the prerendered HTML and the initial client
 * render (production builds suppress most of them).
 */
for (const [who, saved] of [
  ['a new reader', null],
  ['somebody in the middle of the year', midway],
] as const) {
  test.describe(`for ${who}`, () => {
    test.use({ saved })

    for (const path of KINDS) {
      test(`opens ${path} without a complaint`, async ({ page }) => {
        await open(page, path)
        await isSettled(page)
        await open(page, inIndonesian(path))
        await expect(page.locator('html')).toHaveAttribute('lang', 'id')
        await isSettled(page)
      })
    }
  })
}
