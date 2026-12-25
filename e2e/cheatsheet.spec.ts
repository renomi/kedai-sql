import type { Page } from '@playwright/test'

import { expect, FIRST_QUERY, open, test } from './fixtures'

const cards = (page: Page) => page.getByRole('article')
const filter = (page: Page) => page.getByRole('searchbox', { name: 'Filter' })

test.beforeEach(({ page }) => open(page, '/cheatsheet'))

test('filters the cards while typing, and gets them all back', async ({ page }) => {
  await expect(cards(page)).toHaveCount(51)
  await filter(page).fill('grand total')
  await expect(cards(page).filter({ visible: true })).toHaveCount(1)
  await expect(page.getByRole('status').getByText('1 of 51')).toBeAttached()
  await expect(page.getByRole('article', { name: 'Add a line with the grand total' })).toBeInViewport()

  // Cards must contain every filter word, in any order.
  await filter(page).fill('total grand')
  await expect(cards(page).filter({ visible: true })).toHaveCount(1)
  await filter(page).fill('cappuccino')
  await expect(page.getByText('No card matches this.')).toBeVisible()
  await filter(page).clear()
  await expect(page.getByRole('status').getByText('51 cards')).toBeAttached()
  await expect(cards(page).filter({ visible: true })).toHaveCount(51)
})

test('goes back to a card that the filter hides, and sees it', async ({ page }) => {
  const hidden = page.locator('#grand-total')
  await page.getByRole('main').getByRole('link', { name: 'Add a grand total' }).click()
  await expect(hidden).toBeFocused()
  await page.goBack()
  await filter(page).fill('deadlock')
  await expect(hidden).toBeHidden()
  await page.goForward()
  await expect(page).toHaveURL('/cheatsheet#grand-total')
  await expect(filter(page)).toHaveValue('')
  await expect(hidden).toBeFocused()
  await expect(hidden).toBeInViewport()

  // Target card must sit below the top bar and filter field, not obscured behind them.
  const field = await page.getByRole('main').getByRole('search').boundingBox()
  expect((await hidden.boundingBox())!.y).toBeGreaterThanOrEqual(field!.y + field!.height)
})

test('goes from the table to a card, and takes its query to the playground', async ({ page }) => {
  await page.getByRole('main').getByRole('link', { name: 'Add a grand total' }).click()
  const wanted = page.getByRole('article', { name: 'Add a line with the grand total' })
  await expect(wanted).toBeFocused()
  await wanted.getByRole('button', { name: /^Open .* in the playground$/ }).click()
  await expect(page).toHaveURL('/playground')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'all', exact: true })).toBeVisible(FIRST_QUERY)
})
