import { chromium } from '@playwright/test'

import { expect, KINDS, open, test } from './fixtures'

/**
 * Tests layout when the reader increases the browser's default font size. Launches a dedicated browser instance because
 * this setting applies process-wide.
 */

for (const [size, percent] of [
  [24, 150],
  [32, 200],
] as const) {
  test(`everything fits on a phone with letters at ${percent}%`, async ({ baseURL }) => {
    const browser = await chromium.launch({ args: [`--blink-settings=defaultFontSize=${size}`, '--mute-audio'] })
    const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 } })
    const tooWide: Record<string, number> = {}

    for (const path of KINDS) {
      await open(page, path)

      const extra = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )

      if (extra > 0) tooWide[path] = extra
    }

    await browser.close()
    expect(tooWide).toEqual({})
  })
}
