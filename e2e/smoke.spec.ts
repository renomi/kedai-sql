import { card, expect, FIRST_QUERY, isAlive, open, test } from './fixtures'
import { answer, drill, questions } from './steps'

/** Browser-sensitive smoke tests (also run in Firefox and WebKit). */

test('runs a query in the Postgres of the browser', async ({ page }) => {
  await open(page, '/episodes/fan-out')
  const example = card(page, 'Order 5001, step by step')
  await example.getByRole('textbox').fill('SELECT count(*) AS orders FROM orders;')
  await example.getByRole('button', { name: 'Run' }).click()
  await expect(example.getByRole('status').filter({ hasText: '1 row' })).toContainText('in your browser', FIRST_QUERY)
  await expect(example.getByRole('cell', { name: '20' })).toBeVisible()
})

test('explains a word of the glossary', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first().click()
  const explanation = page.getByRole('dialog', { name: 'Query' })
  await expect(explanation).toContainText('A question to the database, written in SQL.')
  await page.keyboard.press('Escape')
  await expect(explanation).toBeHidden()
})

test('solves a drill, on both datasets', async ({ page }) => {
  await open(page, '/episodes/tables')
  const { solve, ticket } = drill(page, 'tables', 'first-filter')
  await solve()
  await expect(ticket.getByText('Solved', { exact: true })).toBeVisible()
})

test('follows a word to its place in the glossary', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first().click()
  await page.getByRole('dialog', { name: 'Query' }).getByRole('link', { name: 'Glossary' }).click()
  await expect(page).toHaveURL('/glossary#query')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.locator('#query')).toBeFocused()
  await expect(page.locator('#query')).toBeInViewport()
})

test('keeps the chosen theme after a reload', async ({ page }) => {
  await open(page, '/')
  const lightness = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  const light = await lightness()
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click()
  await expect.poll(lightness).not.toBe(light)
  const dark = await lightness()
  await page.reload()
  expect(await lightness()).toBe(dark)
  await isAlive(page)
  await expect(page.getByRole('button', { name: 'Switch to the light theme' })).toBeVisible()
})

test('switches the language and stays on the same page', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('banner').getByRole('link', { name: 'Bahasa Indonesia' }).click()
  await expect(page).toHaveURL('/id/episodes/tables')
  await isAlive(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
})

test('moves through a walkthrough', async ({ page }) => {
  await open(page, '/')
  const walkthrough = card(page, 'Which coffee runs out first?')
  await walkthrough.getByRole('button', { name: 'Next step' }).click()
  await expect(walkthrough.getByRole('tab', { name: 'JOIN' })).toHaveAttribute('aria-selected', 'true')
  await expect(walkthrough.getByRole('table', { name: 'Rows after JOIN' })).toBeVisible()
})

test('answers a question', async ({ page }) => {
  await open(page, '/episodes/tables')
  await answer(page, 'tables', 'wrong')
  await answer(page, 'tables', 'right')
  await questions(page).getByRole('button', { name: 'Next question' }).click()
  await expect(questions(page).getByRole('group', { name: /^Question 2 of 5 / })).toBeVisible()
})
