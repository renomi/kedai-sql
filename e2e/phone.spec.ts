import { card, distance, expect, FIRST_QUERY, isAlive, isSettled, open, test } from './fixtures'
import { answer, drill, questions } from './steps'

/** Phone projects (Pixel/Chromium and iPhone/WebKit) are configured in `playwright.config.ts`. */

test('opens the list of episodes and goes to one', async ({ page }) => {
  await open(page, '/episodes/fan-out')
  await page.getByRole('button', { name: 'Open the episode list' }).tap()
  const drawer = page.getByRole('dialog', { name: 'Episodes' })
  await expect(drawer.getByRole('link', { name: 'Cheat sheet' })).toBeInViewport()
  await expect(drawer.getByRole('link', { name: 'Practice' })).toBeInViewport()
  await expect(drawer.getByRole('link', { name: /Fan-out/ })).toHaveAttribute('aria-current', 'page')
  await expect(drawer.getByRole('link', { name: /Fan-out/ })).toBeInViewport()
  await drawer.getByRole('link', { name: /JOINs from zero/ }).tap()
  await expect(drawer).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'JOINs from zero' })).toBeInViewport()
  await expect(page).toHaveURL('/episodes/joins')
})

test('closes the list again and stays on the page', async ({ page }) => {
  await open(page, '/episodes/fan-out')
  const button = page.getByRole('button', { name: 'Open the episode list' })
  await button.tap()
  await page.getByRole('dialog', { name: 'Episodes' }).getByRole('button', { name: 'Close' }).tap()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(button).toBeFocused()
})

test('runs a query, and the result fits on the screen', async ({ page, browserName }) => {
  await open(page, '/episodes/fan-out')
  const example = card(page, 'Order 5001, step by step')
  const run = example.getByRole('button', { name: 'Run', exact: true })
  const before = await distance(run, example.getByRole('table'))
  await example.getByRole('textbox').fill('SELECT * FROM orders ORDER BY id LIMIT 3;')
  await expect(example.getByRole('button', { name: 'Undo my changes' })).toBeVisible()
  expect(await distance(run, example.getByRole('table'))).toEqual(before)
  await run.tap()
  await expect(example.getByText('3 rows ·')).toBeVisible(FIRST_QUERY)

  // Wide results collapse into cards with each cell labeled by column name.
  const key = example.getByRole('cell', { name: 'BEAN-01' })
  await key.scrollIntoViewIfNeeded()
  // Verify full visibility; Safari rounds to whole pixels, so allow 1px tolerance across the 327px cell width.
  await expect(key).toBeInViewport({ ratio: browserName === 'webkit' ? 326 / 327 : 1 })

  // Confirm no horizontal overflow on the page or inside any card.
  const moved = () => [...document.querySelectorAll('*')].filter((node) => node.scrollLeft > 0).length
  expect(await page.evaluate(moved)).toBe(0)
})

test('answers a question and solves a drill', async ({ page }) => {
  await open(page, '/episodes/tables')
  await answer(page, 'tables', 'right')
  const next = questions(page).getByRole('button', { name: 'Next question' })
  await next.tap()
  await expect(questions(page).locator('legend')).toBeInViewport()
  const { solve, ticket } = drill(page, 'tables', 'first-filter')
  await solve()
  await expect(ticket.getByText('Solved', { exact: true })).toBeVisible()
})

test('explains a word after a tap, and closes the explanation with a tap next to it', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first().tap()
  const explanation = page.getByRole('dialog', { name: 'Query' })
  await expect(explanation).toContainText('A question to the database, written in SQL.')
  await page.getByRole('heading', { name: 'Ask a question', exact: true }).tap()
  await expect(explanation).toBeHidden()
})

test('ends a line with the dot between two facts, and never starts one with it', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await open(page, '/episodes/explain')

  const lines = await page.getByRole('main').evaluate((main) => {
    const texts = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    const [dots, starts]: string[][] = [[], []]
    let before: DOMRect | undefined

    while (texts.nextNode()) {
      const node = texts.currentNode as Text

      for (const { 0: letter, index } of node.data.matchAll(/\S/g)) {
        const range = document.createRange()
        range.setStart(node, index)
        range.setEnd(node, index + 1)
        const box = range.getClientRects()[0]
        if (!box) continue
        if (letter === '·') (before && box.top > before.bottom - 4 ? starts! : dots!).push(node.data)

        before = box
      }
    }

    return { dots: dots!.length, starts }
  })

  expect(lines.dots).toBeGreaterThan(3)
  expect(lines.starts).toEqual([])
})

test('changes the sound and the language from the top bar', async ({ page, browserName }) => {
  await open(page, '/episodes/fan-out')
  const bar = page.getByRole('banner')
  await bar.getByRole('button', { name: 'Sound: off' }).tap()
  const panel = page.getByRole('dialog', { name: 'Sound' })
  await panel.getByRole('button', { name: 'Turn the sound on' }).tap()
  await expect(panel.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuetext', '70%')
  await expect(panel.getByRole('switch')).toHaveCount(0)

  // Playwright lacks high-level touch drags, so use CDP touch events on Chromium to drag the volume slider down.
  if (browserName === 'chromium') {
    const { x, y, width, height } = (await panel.getByRole('slider').locator('..').boundingBox())!
    const finger = await page.context().newCDPSession(page)

    const touch = (type: 'touchStart' | 'touchMove', left: number) =>
      finger.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: [{ x: x + width / 2 - left, y: y + height / 2, id: 1 }],
      })

    await touch('touchStart', 0)
    for (let left = 10; left <= 100; left += 10) await touch('touchMove', left)

    // Pause at the final position before lifting the finger so Linux Chromium's velocity tracker doesn't treat the
    // slider drag as a horizontal fling and suppress the tap that follows.
    await page.waitForTimeout(150)
    await touch('touchMove', 100)
    await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await finger.detach()
    await isSettled(page)
  }

  const volume = (await panel.getByRole('slider').getAttribute('aria-valuetext'))!
  if (browserName === 'chromium') expect(volume).toMatch(/^[1-3]\d%$/)

  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await bar.getByRole('link', { name: 'Bahasa Indonesia' }).tap()
  await expect(page).toHaveURL('/id/episodes/fan-out')
  await isAlive(page)
  await expect(page.getByRole('banner').getByRole('button', { name: `Suara: ${volume}` })).toBeVisible()
})

test.describe('when the episode list is slow or does not arrive', () => {
  test.use({ expectedProblems: /Failed to load resource|Failed to fetch|ERR_FAILED|Loading|import/i })

  test('opens as soon as it is there', async ({ page }) => {
    const enough = Promise.withResolvers<void>()

    await page.route('**/assets/episodes-drawer-*.js', async (route) => {
      await enough.promise
      await route.continue()
    })

    await open(page, '/episodes/fan-out')
    await page.getByRole('button', { name: 'Open the episode list' }).tap()
    enough.resolve()
    await expect(page.getByRole('dialog', { name: 'Episodes' })).toBeVisible()
  })

  test('opens on another try', async ({ page }) => {
    await page.route('**/assets/episodes-drawer-*.js', (route) => route.abort())
    await open(page, '/episodes/fan-out')
    const button = page.getByRole('button', { name: 'Open the episode list' })
    await button.tap()
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await page.unroute('**/assets/episodes-drawer-*.js')
    await button.tap()
    await expect(page.getByRole('dialog', { name: 'Episodes' })).toBeVisible()
  })
})
