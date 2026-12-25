import { expect, FIRST_QUERY, isAlive, open, test } from './fixtures'
import { drill } from './steps'

const below = (price: string) => `SELECT name, price_idr FROM products WHERE price_idr ${price};`

test.beforeEach(({ page }) => open(page, '/episodes/tables'))

test('solves one, and reads when it comes back', async ({ page }) => {
  const { ticket, solve, outcome, editor, starter } = drill(page, 'tables', 'first-filter')
  await expect(ticket.getByText('Solved', { exact: true })).toBeHidden()
  await solve()
  await expect(outcome).toContainText('It comes back on the practice page in 1 day.')
  await expect(ticket.getByText('Solved', { exact: true })).toBeVisible()

  await page.reload()
  await isAlive(page)
  await expect(ticket.getByText('Solved', { exact: true })).toBeVisible()
  await expect(editor).toHaveValue(starter)
})

test('gives an answer that only fits the rows on the screen, and hears about the second dataset', async ({ page }) => {
  const { check, outcome, ticket } = drill(page, 'tables', 'first-filter')

  // In the hidden dataset, one product costs Rp 89.999, so `< 89999` fails there.
  await check(below('< 89999'))
  await expect(outcome).toContainText('This fits the rows you can see, but not a second dataset.', FIRST_QUERY)
  await expect(outcome).toContainText('Almost.')
  await expect(outcome).toContainText('There you have 1 row missing.')
  await expect(ticket.getByRole('table', { name: 'Missing from your result' })).toBeVisible()

  // Omit "Your result" when the visible dataset already matches, to avoid confusion.
  await expect(ticket.getByRole('table', { name: 'Your result', exact: true })).toBeHidden()
  await expect(ticket.getByText('Solved', { exact: true })).toBeHidden()
})

test('sees which rows are missing and which should not be there', async ({ page }) => {
  const { check, outcome, ticket } = drill(page, 'tables', 'first-filter')
  await check(below('> 90000'))

  await expect(outcome).toContainText(
    /Not yet\.\s*\d+ rows missing and \d+ rows that should not be there\./,
    FIRST_QUERY,
  )

  for (const name of ['Missing from your result', 'Should not be there', 'Your result']) {
    await expect(ticket.getByRole('table', { name, exact: true })).toBeVisible()
  }
})

test('makes a mistake in the SQL, and reads what Postgres says', async ({ page }) => {
  const { check, outcome } = drill(page, 'tables', 'first-filter')
  await check('SELECT name, price\nFROM products;')
  await expect(outcome).toContainText('Postgres rejected this (line 1): column "price" does not exist', FIRST_QUERY)

  // Re-submitting the same invalid query must render a fresh reply so the reader sees feedback.
  const last = await outcome.getByText(/^Postgres rejected this/).elementHandle()
  await check('SELECT name, price\nFROM products;')
  await expect.poll(() => last!.evaluate((node) => node.isConnected)).toBe(false)
  await expect(outcome).toContainText('Postgres rejected this (line 1): column "price" does not exist')
})

test('looks at the result first, without an answer', async ({ page }) => {
  const { ticket, editor, outcome } = drill(page, 'tables', 'first-filter')
  await editor.fill(below('< 60000'))
  await ticket.getByRole('button', { name: 'Run' }).click()
  await expect(outcome).toContainText('This is what your query returns. Press Check when it looks right.', FIRST_QUERY)
  await expect(ticket.getByRole('table', { name: 'Your result', exact: true })).toBeVisible()
})

test('takes the hints one by one and then the solution, so it comes back tomorrow', async ({ page }) => {
  const { ticket, hints, solve, outcome } = drill(page, 'tables', 'first-filter')
  const button = ticket.getByRole('button', { name: 'Hint' })

  for (const [i] of hints.entries()) {
    await expect(ticket.getByRole('listitem')).toHaveCount(i)
    await button.click()
  }

  await expect(ticket.getByRole('listitem')).toHaveCount(hints.length)
  await expect(ticket.getByRole('listitem').last()).toBeFocused()
  await expect(button).toBeDisabled()

  await ticket.getByRole('button', { name: 'Solution' }).click()
  await expect(ticket.getByText('One way to write it')).toBeFocused()
  await solve()
  await expect(outcome).toContainText('You looked at the solution, so it comes back tomorrow.')
})

test('leaves a draft, comes back and goes on, and starts over', async ({ page }) => {
  const { ticket, editor, starter } = drill(page, 'tables', 'first-filter')
  await editor.fill('SELECT name -- not finished')

  // Navigate away immediately to simulate a phone closing the page right after the last keystroke.
  await page.goto('/glossary')
  await open(page, '/episodes/tables')
  await expect(editor).toHaveValue('SELECT name -- not finished')

  await ticket.getByRole('button', { name: 'Start over' }).click()
  await expect(editor).toHaveValue(starter)
  await expect(editor).toBeFocused()
  await page.reload()
  await isAlive(page)
  await expect(editor).toHaveValue(starter)
})
