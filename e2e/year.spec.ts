import type { Page } from '@playwright/test'

import guide from '@generated/en/guide.json' with { type: 'json' }

import { expect, finished, FIRST_QUERY, open, test } from './fixtures'

const review = { step: 0, due: Date.now() + 86_400_000 }
const receipt = (page: Page) => page.getByRole('dialog', { name: 'Your year on a receipt' })
const printIt = (page: Page) => page.getByRole('button', { name: 'Print my receipt' }).filter({ visible: true }).click()

test('has nothing to print before the first stamp', async ({ page }) => {
  await open(page, '/episodes/tables')
  await expect(page.getByText('0 of 21').filter({ visible: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Print my receipt' })).toHaveCount(0)
})

test.describe('with two stamps', () => {
  const { questions, drills } = finished('tables', 'writes')
  const [missed] = guide.episodes.find(({ id }) => id === 'grouping')!.questions

  test.use({
    saved: {
      progress: {
        // `tables/units` counts as answered (not first-try); exclude `grouping/${missed}` (still unanswered) and `gone` (removed drill).
        questions: {
          ...questions,
          'tables/units': { answered: true, review },
          [`grouping/${missed}`]: { answered: false, review },
        },
        drills: { ...drills, gone: review },
        stamps: ['tables', 'writes'],
      },
    },
  })

  test('prints a receipt of the year so far', async ({ page }) => {
    await open(page, '/episodes/grouping')
    await printIt(page)
    await expect(receipt(page).getByRole('heading')).toBeFocused()
    await expect(receipt(page).getByText('Printed by Postgres')).toBeVisible(FIRST_QUERY)

    await expect(receipt(page).getByRole('row')).toHaveText([
      /^Quantity ?Item ?Price$/,
      /^2 × ?Warm-up ?2 ?2 beans$/,
      /^Total ?2 ?2 beans$/,
    ])

    const all = Object.keys(questions).length

    await expect(receipt(page).getByRole('definition')).toHaveText([
      `${all} of 117`,
      String(all - 1),
      `${Object.keys(drills).length} of 43`,
    ])

    await expect(receipt(page).getByText('19 more episodes, and it’s paid.')).toBeVisible()
    await expect(receipt(page).getByText('Paid', { exact: true })).toHaveCount(0)

    await page.keyboard.press('Escape')
    await expect(receipt(page)).toBeHidden()
    await expect(page.getByRole('button', { name: 'Print my receipt' }).filter({ visible: true })).toBeFocused()
  })

  test('puts only the receipt on paper', async ({ page }) => {
    const asked = Promise.withResolvers<void>()
    await page.exposeFunction('print', asked.resolve)
    await open(page, '/episodes/grouping')
    await printIt(page)
    await expect(receipt(page).getByText('Printed by Postgres')).toBeVisible(FIRST_QUERY)
    await receipt(page).getByRole('button', { name: 'Print it on paper' }).click()
    await asked.promise
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByText('Kedai', { exact: true })).toBeVisible()

    for (const role of ['banner', 'main', 'contentinfo', 'button', 'heading'] as const) {
      await expect(page.getByRole(role).filter({ visible: true })).toHaveCount(0)
    }
  })

  test.describe('and no connection', () => {
    test.use({ expectedProblems: /Failed to load resource|Failed to fetch|ERR_FAILED|Loading|import/i })

    test('says that the printer is missing, and prints when the connection is back', async ({ page }) => {
      await open(page, '/episodes/grouping')
      await page.route('**/year-receipt-*.js', (route) => route.abort())
      await printIt(page)
      await expect(page.getByText('The printer could not be loaded.').filter({ visible: true })).toBeVisible()
      await page.unroute('**/year-receipt-*.js')
      await printIt(page)
      await expect(receipt(page).getByText('Printed by Postgres')).toBeVisible(FIRST_QUERY)
    })
  })
})

test.describe('with all stamps', () => {
  const ids = guide.episodes.map((episode) => episode.id)
  test.use({ saved: { progress: { ...finished(...ids), stamps: ids } } })

  test('gets the stamp “Paid”, and asks the table something else in the playground', async ({ page }) => {
    // Run twice so the second visit exercises opening the receipt while `my_year` from the first visit still exists.
    for (const visit of [1, 2]) {
      await open(page, '/episodes/last-tickets')
      await printIt(page)
      await expect(receipt(page).getByRole('row', { name: 'Total 53 beans' })).toBeVisible(FIRST_QUERY)

      await expect(receipt(page).getByRole('row')).toHaveText([
        /^Quantity ?Item ?Price$/,
        /^2 × ?Warm-up ?2 ?2 beans$/,
        /^4 × ?The first day ?5 ?5 beans$/,
        /^5 × ?The first month ?10 ?10 beans$/,
        /^4 × ?Busy days ?12 ?12 beans$/,
        /^5 × ?Ten million orders ?20 ?20 beans$/,
        /^1 × ?On your own ?4 ?4 beans$/,
        /^Total ?53 ?53 beans$/,
      ])

      await expect(receipt(page).getByText('Paid', { exact: true })).toHaveCSS('opacity', '1')
      await receipt(page).getByRole('button', { name: 'Open in the playground' }).click()
      await expect(page).toHaveURL('/playground')
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
      const editor = page.getByRole('textbox', { name: 'SQL' })
      await expect(editor).toHaveValue(/CREATE TABLE my_year/)
      await page.getByRole('button', { name: 'Run', exact: true }).click()
      await expect(page.getByRole('cell', { name: 'Ten million orders' })).toBeVisible(FIRST_QUERY)
      await expect(page.getByText(/error/i), `visit ${visit}`).toHaveCount(0)
    }

    await page.getByRole('textbox', { name: 'SQL' }).fill('SELECT sum(questions - first_try) AS second FROM my_year;')
    await page.getByRole('button', { name: 'Run', exact: true }).click()
    await expect(page.getByRole('cell', { name: '0', exact: true })).toBeVisible()
  })
})
