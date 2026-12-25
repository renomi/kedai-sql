import type { Locator } from '@playwright/test'

import { expect, midway, open, test } from './fixtures'

/**
 * Verifies scroll-driven CSS effects (`fade-edges` and header progress bar), which CSS minification has previously
 * broken in production builds.
 */

const fades = (box: Locator) =>
  box.evaluate((node) => {
    const style = getComputedStyle(node)

    return [style.getPropertyValue('--fade-start'), style.getPropertyValue('--fade-end')].map(parseFloat)
  })

const scrollBox = (box: Locator, share: number) =>
  box.evaluate((node, by) => node.scrollTo({ left: (node.scrollWidth - node.clientWidth) * by }), share)

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 800 }, saved: midway })

  test('long lines fade out only on the side where they go on', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    const all = page.locator('.fade-edges')

    const wide = await all.evaluateAll((nodes) =>
      nodes.flatMap((node, i) => (node.scrollWidth > node.clientWidth + 100 ? [i] : [])),
    )

    expect(wide.length).toBeGreaterThan(2)

    for (const i of wide) {
      const box = all.nth(i)
      await scrollBox(box, 0)
      await expect.poll(() => fades(box)).toEqual([0, 44])
      await scrollBox(box, 0.5)
      await expect.poll(() => fades(box)).toEqual([44, 44])
      await scrollBox(box, 1)
      await expect.poll(() => fades(box)).toEqual([44, 0])
    }
  })
})

test('the line under the top bar grows from nothing to all of its width', async ({ page }) => {
  await open(page, '/episodes/fan-out')

  const grownAt = (share: number) => async () => {
    const scale = await page.evaluate((by) => {
      scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * by, behavior: 'instant' })

      return new Promise<string>((done) =>
        requestAnimationFrame(() => done(getComputedStyle(document.querySelector('header')!, '::after').scale)),
      )
    }, share)

    // Computed `scale` has two axes (`x y`), or `none` when both equal 1.
    return scale === 'none' ? 1 : parseFloat(scale)
  }

  await expect.poll(grownAt(0)).toBe(0)
  await expect.poll(grownAt(0.5)).toBeCloseTo(0.5, 1)
  await expect.poll(grownAt(1)).toBeCloseTo(1, 2)
})
