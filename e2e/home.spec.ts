import { card, expect, FIRST_QUERY, isAlive, open, test } from './fixtures'

const GREETING = 'A database guide for frontend developers'

test.describe('on the first visit', () => {
  test.use({ saved: null })

  test('is greeted once, and picks a starting point', async ({ page }) => {
    await open(page, '/')
    const greeting = page.getByRole('dialog', { name: GREETING })

    // On narrow screens, focus starts on the heading so the dialog opens scrolled to the top.
    await expect(greeting.getByRole('heading', { name: GREETING })).toBeFocused()
    await greeting.getByRole('link', { name: /^I can write a simple SELECT/ }).click()
    await expect(page).toHaveURL('/episodes/grouping')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(greeting).toBeHidden()

    await page.getByRole('banner').getByRole('link', { name: 'Kedai SQL' }).click()
    await expect(page.getByRole('link', { name: 'Continue with episode 2' })).toBeVisible()
    await expect(greeting).toBeHidden()
  })

  test('only looks around, and can still ask for a starting point later', async ({ page }) => {
    await open(page, '/')
    const greeting = page.getByRole('dialog', { name: GREETING })
    await greeting.getByRole('button', { name: 'Just look around' }).click()
    await expect(greeting).toBeHidden()
    await page.reload()
    await isAlive(page)
    await expect(page.getByRole('link', { name: 'Start with episode 0' })).toBeVisible()
    await expect(greeting).toBeHidden()

    const button = page.getByRole('button', { name: 'Choose a starting point' })
    await button.click()
    await expect(greeting).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(greeting).toBeHidden()
    await expect(button).toBeFocused()
  })
})

test('prints the next order, straight from Postgres', async ({ page }) => {
  await open(page, '/')
  await expect(page.getByRole('table', { name: 'order 5001' })).toContainText('Bali Kintamani')
  await page.getByRole('button', { name: 'Print the next order' }).click()
  await expect(page.getByText(/^Order 5002, from Postgres \d+\.\d+ in this tab$/)).toBeVisible(FIRST_QUERY)
  await expect(page.getByRole('table', { name: 'order 5002' })).toBeVisible()
  await expect(page.getByRole('table', { name: 'order 5001' })).toBeHidden()
})

test('goes through the walkthrough with the arrow keys', async ({ page }) => {
  await open(page, '/')
  const walkthrough = card(page, 'Which coffee runs out first?')
  await walkthrough.getByRole('tab', { name: 'FROM' }).focus()

  for (const step of ['JOIN', 'WHERE', 'ORDER BY', 'LIMIT']) {
    await page.keyboard.press('ArrowRight')
    await expect(walkthrough.getByRole('tab', { name: step })).toBeFocused()
    await expect(walkthrough.getByRole('table', { name: `Rows after ${step}` })).toBeVisible()
  }

  await expect(walkthrough.getByText('3 rows')).toBeVisible()

  // ArrowRight stops at the last step rather than wrapping to the first.
  await page.keyboard.press('ArrowRight')
  await expect(walkthrough.getByRole('tab', { name: 'LIMIT' })).toBeFocused()
})

// Unlinked asset served to satisfy third-party software and font license notice requirements.
test('the site has the licences of everything it ships', async ({ request }) => {
  const text = await (await request.get('/licenses.txt')).text()
  const names = ['PostgreSQL', 'pgvector', '@electric-sql/pglite', 'jetbrains-mono', 'patrick-hand', 'react']
  expect(names.filter((name) => !text.includes(name))).toEqual([])
})
