import type { Page } from '@playwright/test'

import { card, expect, isAlive, isSettled, open, test } from './fixtures'

const TITLE = 'Maya’s query, one clause at a time'
const STEPS = ['FROM', 'WHERE', 'GROUP BY', 'HAVING', 'SELECT', 'ORDER BY']

/** Records the pathname of every `.js` request made from this point forward. */
function scriptsOf(page: Page): string[] {
  const scripts: string[] = []

  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.endsWith('.js')) scripts.push(pathname)
  })

  return scripts
}

const isItsCode = expect.stringMatching(/\/walkthrough-[^/]+\.js$/)

test('moves through the steps with the buttons', async ({ page }) => {
  const scripts = scriptsOf(page)
  await open(page, '/episodes/grouping')
  expect(scripts).toContainEqual(isItsCode)
  const walkthrough = card(page, TITLE)
  const [back, next] = ['Back', 'Next step'].map((name) => walkthrough.getByRole('button', { name }))
  await expect(back!).toHaveAttribute('aria-disabled', 'true')

  for (const [i, step] of STEPS.entries()) {
    if (i > 0) await next!.click()

    await expect(walkthrough.getByRole('tab', { name: step })).toHaveAttribute('aria-selected', 'true')
    await expect(walkthrough.getByRole('status').filter({ hasText: `Step ${i + 1} of 6, ${step}:` })).toBeAttached()
    await expect(walkthrough.getByRole('table', { name: `Rows after ${step}` })).toBeVisible()
  }

  // Keep Next focusable via `aria-disabled` on the last step so keyboard focus isn't dropped.
  await expect(next!).toHaveAttribute('aria-disabled', 'true')
  await expect(next!).toBeFocused()
  await back!.click()
  await expect(walkthrough.getByRole('tab', { name: 'SELECT' })).toHaveAttribute('aria-selected', 'true')

  // Arrow keys also step through the walkthrough while a stepper button is focused, keeping focus on that button.
  await page.keyboard.press('ArrowLeft')
  await expect(walkthrough.getByRole('tab', { name: 'HAVING' })).toHaveAttribute('aria-selected', 'true')
  await expect(back!).toBeFocused()

  // Cloned ghost rows animating over the table during step transitions must be removed once the motion ends.
  await expect(walkthrough.locator('[data-moving]')).toHaveCount(0)
  await expect(walkthrough.locator('.walk-ghosts > *')).toHaveCount(0)
})

for (const { where, width } of [
  { where: 'on a wide screen', width: 1280 },
  { where: 'on a phone', width: 390 },
]) {
  test(`does not move the page below while the steps change, ${where}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.emulateMedia({ reducedMotion: 'reduce' })

    for (const path of ['/episodes/grouping', '/episodes/windows', '/episodes/ctes', '/']) {
      await open(page, path)
      const walkthrough = page.getByRole('article').filter({ has: page.getByRole('button', { name: 'Next step' }) })
      const steps = walkthrough.getByRole('tab')

      const heights = new Set<number>()

      for (const step of await steps.all()) {
        await step.click()
        await expect(step).toHaveAttribute('aria-selected', 'true')
        heights.add(Math.round((await walkthrough.boundingBox())!.height))
      }

      expect([...heights], path).toHaveLength(1)
    }

    // Measure height throughout row transitions while the expanded query and old table overlap.
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await open(page, '/episodes/grouping')
    const next = page.getByRole('button', { name: 'Next step' })

    const heights = await next.evaluate(async (button: HTMLElement) => {
      const box = button.closest('article')!
      const seen = new Set<number>()

      for (let step = 1; step < box.querySelectorAll('[role=tab]').length; step++) {
        button.click()

        do {
          await new Promise(requestAnimationFrame)
          seen.add(Math.round(box.getBoundingClientRect().height))
        } while (box.querySelector('[data-moving]'))
      }

      return [...seen]
    })

    expect(heights, 'while the rows move').toHaveLength(1)
  })
}

test('does not load the code of the walkthrough for an episode without one', async ({ page }) => {
  const scripts = scriptsOf(page)
  await open(page, '/episodes/tables')
  expect(scripts.length).toBeGreaterThan(5)
  expect(scripts).not.toContainEqual(isItsCode)

  // Walkthrough must render alongside the episode title so content below doesn't shift afterward.
  const cameWithTitle = page.evaluate((name) => {
    const { promise, resolve } = Promise.withResolvers<boolean>()

    new MutationObserver((_, observer) => {
      if (!document.querySelector('h1')?.textContent.startsWith('Grouping')) return

      observer.disconnect()
      resolve(document.querySelector('main')!.textContent.includes(name))
    }).observe(document.body, { childList: true, characterData: true, subtree: true })

    return promise
  }, TITLE)

  // Navigating via the episode list triggers router preloading of the walkthrough chunk before showing the page.
  await page
    .getByRole('navigation', { name: 'Episodes' })
    .getByRole('link', { name: /Grouping, and the order/ })
    .click()

  await expect(card(page, TITLE)).toBeVisible()
  expect(await cameWithTitle).toBe(true)
  expect(scripts).toContainEqual(isItsCode)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('reads the first step, the query and its rows', async ({ page }) => {
    await page.goto('/episodes/grouping')
    const walkthrough = card(page, TITLE)
    for (const step of STEPS) await expect(walkthrough.getByRole('tab', { name: step })).toBeVisible()
    await expect(walkthrough.getByRole('table', { name: 'Rows after FROM' })).toBeVisible()
    await expect(walkthrough.getByText('Step 1 of 6, FROM:')).toBeAttached()
    await expect(walkthrough.locator('pre').first()).toContainText('FROM')
  })
})

test.describe('when its code does not arrive', () => {
  test.use({ expectedProblems: /ERR_FAILED/ })

  test('shows the first step, and asks for the code again after a click', async ({ page }) => {
    const scripts = scriptsOf(page)
    await page.route('**/assets/walkthrough-*.js', (route) => route.abort())
    const lost = page.waitForEvent('requestfailed')
    await page.goto('/episodes/grouping')
    await lost
    await isSettled(page)
    const walkthrough = card(page, TITLE)
    await expect(walkthrough.getByRole('table', { name: 'Rows after FROM' })).toBeVisible()

    // Failed chunk load must not auto-retry in a loop (which would drain mobile battery offline).
    expect(scripts.filter((path) => isItsCode.asymmetricMatch(path))).toHaveLength(1)
    await page.unroute('**/assets/walkthrough-*.js')
    await walkthrough.getByRole('button', { name: 'Next step' }).click()
    await isAlive(page)
    await walkthrough.getByRole('button', { name: 'Next step' }).click()
    await expect(walkthrough.getByRole('tab', { name: 'WHERE' })).toHaveAttribute('aria-selected', 'true')
  })
})

test.describe('before the page is ready', () => {
  for (const { what, path, press, after } of [
    {
      what: 'presses “Next step”',
      path: '/episodes/grouping',
      press: (page: Page) => card(page, TITLE).getByRole('button', { name: 'Next step' }),
      after: async (page: Page) => {
        await expect(card(page, TITLE).getByRole('tab', { name: 'FROM' })).toHaveAttribute('aria-selected', 'true')
        await card(page, TITLE).getByRole('button', { name: 'Next step' }).click()
        await expect(card(page, TITLE).getByRole('tab', { name: 'WHERE' })).toHaveAttribute('aria-selected', 'true')
      },
    },
    {
      what: 'presses “Run”',
      path: '/episodes/fan-out',
      press: (page: Page) => card(page, 'Order 5001, step by step').getByRole('button', { name: 'Run', exact: true }),
      after: async (page: Page) => {
        const example = card(page, 'Order 5001, step by step')
        await expect(example.getByText(/^Recorded on Postgres/)).toBeVisible()
        await example.getByRole('button', { name: 'Run', exact: true }).click()
        await expect(example.getByText('in your browser')).toBeVisible({ timeout: 20_000 })
      },
    },
  ]) {
    test(`${what} too early, and nothing breaks`, async ({ page }) => {
      // Hold JS chunks until after the click to simulate interacting before hydration.
      const clicked = Promise.withResolvers<void>()

      await page.route('**/assets/*.js', async (route) => {
        await clicked.promise
        await route.continue()
      })

      await page.goto(path, { waitUntil: 'commit' })
      await press(page).click()
      clicked.resolve()
      await isAlive(page)

      // Pre-hydration click is ignored by React, leaving initial state intact so the post-hydration click counts.
      await after(page)
    })
  }

  test('reads on and runs a query while the walkthrough is still loading', async ({ page }) => {
    const enough = Promise.withResolvers<void>()

    await page.route('**/assets/walkthrough-*.js', async (route) => {
      await enough.promise
      await route.continue()
    })

    await page.goto('/episodes/grouping', { waitUntil: 'commit' })
    const walkthrough = card(page, TITLE)
    const example = page.getByRole('main').getByRole('textbox').first()

    // Page queries must remain interactive without waiting for the walkthrough chunk.
    await expect(async () => {
      await example.fill('SELECT 7 AS lucky;')
      await example.press('ControlOrMeta+Enter')
      await expect(page.getByRole('columnheader', { name: 'lucky' })).toBeVisible({ timeout: 5000 })
    }).toPass()

    await walkthrough.getByRole('button', { name: 'Next step' }).click()
    enough.resolve()
    await isAlive(page)
    await walkthrough.getByRole('button', { name: 'Next step' }).click()
    await expect(walkthrough.getByRole('tab', { name: 'WHERE' })).toHaveAttribute('aria-selected', 'true')
  })
})
