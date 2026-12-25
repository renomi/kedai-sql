import { devices } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

import { card, expect, FIRST_QUERY, isSettled, open, test } from './fixtures'

/** Cross-browser navigation and input-comfort checks (also run in Firefox and WebKit). */

/** Tabs up to `stops` times and returns HTML snippets for any focused element without a visible focus ring. */
async function hiddenFocus(page: Page, stops: number): Promise<string[]> {
  const hidden: string[] = []

  for (let i = 0; i < stops; i++) {
    await page.keyboard.press('Tab')

    const found = await page.evaluate(() => {
      const node = document.activeElement
      if (!node || node === document.body) return 'end'

      // Focus rings on inputs may be drawn by an ancestor wrapper rather than the element itself.
      const rings = [node, node.parentElement!, node.parentElement!.parentElement!].map((n) => getComputedStyle(n))
      const isShown = rings.some((s) => s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2)

      return isShown ? '' : node.outerHTML.slice(0, 120)
    })

    if (found === 'end') break
    if (found) hidden.push(found)
  }

  return hidden
}

for (const [size, viewport] of Object.entries({
  'a wide screen': { width: 1280, height: 800 },
  'a phone': { width: 390, height: 844 },
})) {
  test.describe(`on ${size}`, () => {
    test.use({ viewport })

    for (const path of ['/episodes/joins', '/episodes/explain', '/cheatsheet']) {
      test(`sees where the Tab key is on ${path}`, async ({ page }) => {
        await open(page, path)
        expect(await hiddenFocus(page, 70)).toEqual([])
      })
    }
  })
}

test('clicks somewhere in the text, and Tab goes on from there', async ({ page }) => {
  await open(page, '/episodes/joins')
  const heading = page.locator('main h2').nth(2)
  await heading.scrollIntoViewIfNeeded()
  await heading.locator('xpath=following::p[1]').click({ position: { x: 4, y: 8 } })
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(1000)
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before - 900)
  expect(await page.evaluate(() => document.activeElement!.getBoundingClientRect().top)).toBeGreaterThan(-200)
})

for (const [name, path] of [
  ['Choose a starting point', '/'],
  ['Delete my progress', '/practice'],
] as const) {
  test(`clicks “${name}”, closes the dialog with Escape, and the focus is back on the button`, async ({ page }) => {
    await open(page, path)
    const button = page.getByRole('button', { name, exact: true })
    await button.click()
    await expect(page.getByRole('dialog').locator(':focus')).toBeAttached()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(button).toBeFocused()
  })
}

test('reads what an icon does, with the mouse and with the keyboard', async ({ page, browserName }) => {
  await open(page, '/episodes/tables')
  const example = card(page, 'Ask the orders table a question')
  const tip = page.getByText('Open in the playground', { exact: true })
  const button = example.getByRole('button', { name: /^Open .* in the playground$/ })
  await button.hover()
  await expect(tip).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(tip).toBeHidden()

  // In Safari, Tab skips buttons unless the user enables it in browser settings.
  if (browserName === 'webkit') return

  await example.getByRole('button', { name: /^Copy/ }).focus()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  await expect(tip).toBeVisible()
})

test('sees that a long result goes on below, until its last row', async ({ page }) => {
  await open(page, '/playground')
  const box = page.getByRole('region', { name: 'SQL playground' })

  const shadow = () =>
    box
      .locator('.scroller')
      .last()
      .evaluate((node) => parseFloat(getComputedStyle(node, '::after').opacity))

  await box.getByRole('textbox').fill('SELECT n FROM generate_series(1, 40) AS n;')
  await box.getByRole('button', { name: 'Run' }).click()
  await expect(box.getByText('40 rows ·')).toBeVisible(FIRST_QUERY)
  await expect.poll(shadow).toBe(1)

  await box
    .locator('.scroller')
    .last()
    .evaluate((node) => node.scrollTo({ top: node.scrollHeight }))

  await expect.poll(shadow).toBe(0)
  await box.getByRole('textbox').fill('SELECT n FROM generate_series(1, 3) AS n;')
  await box.getByRole('button', { name: 'Run' }).click()
  await expect(box.getByText('3 rows ·')).toBeVisible()
  await expect.poll(shadow).toBe(0)
})

test.describe('with a row of tabs that is wider than the phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('sees all of the tab that was chosen', async ({ page }) => {
    await open(page, '/episodes/joins')
    const tabs = page.getByRole('tab', { name: 'Forgot the ON' })
    await tabs.click({ position: { x: 5, y: 10 } })

    const hidden = () =>
      tabs.evaluate((tab) => {
        const [row, box] = [tab.closest('[role=tablist]')!.getBoundingClientRect(), tab.getBoundingClientRect()]

        return Math.max(0, box.right - row.right, row.left - box.left)
      })

    await expect.poll(hidden).toBe(0)
  })
})

test('with the high contrast of Windows, sees the section they are in', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can pretend to have it.')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ forcedColors: 'active' })
  await open(page, '/episodes/joins')
  const contents = page.getByRole('navigation', { name: 'On this page' })

  await page
    .locator('main h2')
    .nth(2)
    .evaluate((heading) => heading.scrollIntoView())

  await expect(contents.locator('[aria-current]')).toHaveCount(1)
  const edgeOf = (links: Locator) => links.first().evaluate((link) => getComputedStyle(link).borderInlineStartColor)
  const others = await edgeOf(contents.locator('a:not([aria-current])'))
  await expect.poll(() => edgeOf(contents.locator('[aria-current]'))).not.toBe(others)
})

test.describe('nothing is sent anywhere, and the browser makes sure of it', () => {
  test.use({ expectedProblems: /example\.com/ })

  test('neither from a page nor from the Postgres in it', async ({ page }) => {
    const send = () =>
      fetch('https://example.com/', { mode: 'no-cors' }).then(
        () => 'sent',
        () => 'refused',
      )

    const working = page.waitForEvent('worker')
    await open(page, '/playground')
    expect(await page.evaluate(send)).toBe('refused')
    const box = page.getByRole('region', { name: 'SQL playground' })
    await box.getByRole('button', { name: 'Run' }).click()
    await expect(box.getByText('in your browser')).toBeVisible(FIRST_QUERY)
    expect(await (await working).evaluate(send)).toBe('refused')
  })
})

test.describe('with a finger', () => {
  const { defaultBrowserType: _, ...pixel } = devices['Pixel 7']
  test.use({ viewport: pixel.viewport, hasTouch: true })

  test('scrolls the page with a swipe that starts on a slider', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium can be given a real swipe.')
    await open(page, '/episodes/jsonb')
    await isSettled(page)
    const slider = page.getByRole('slider').first()
    await slider.scrollIntoViewIfNeeded()
    const box = (await slider.locator('xpath=ancestor::*[contains(@class, "h-9")]').boundingBox())!
    const before = await page.evaluate(() => scrollY)
    const session = await page.context().newCDPSession(page)
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]

    const touch = (type: 'touchStart' | 'touchMove', up: number) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: y - up, id: 1 }] })

    await touch('touchStart', 0)
    for (let up = 20; up <= 200; up += 20) await touch('touchMove', up)

    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await session.detach()
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 100)
  })
})

test('prints a drill with all of its query', async ({ page }) => {
  // Printable width of an A4 page excluding margins.
  await page.setViewportSize({ width: 718, height: 1000 })
  await open(page, '/episodes/fan-out')
  await page.emulateMedia({ media: 'print' })

  const cut = await page.locator('main [data-card] pre:not(.sr-only)').evaluateAll((all) =>
    all
      .filter((pre) => {
        const edge = pre.closest('[data-card]')!.getBoundingClientRect().right

        return pre.scrollWidth > pre.clientWidth + 1 || pre.getBoundingClientRect().right > edge
      })
      .map((pre) => pre.textContent),
  )

  expect(cut).toEqual([])
})
