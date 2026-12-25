import { expect, open, test } from './fixtures'

test('opens the explanation of a word, reads it and goes on', async ({ page }) => {
  await open(page, '/episodes/tables')
  const word = page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first()
  await word.focus()
  await page.keyboard.press('Enter')
  const explanation = page.getByRole('dialog', { name: 'Query' })
  await expect(explanation).toContainText('A question to the database, written in SQL.')
  await page.keyboard.press('Escape')
  await expect(explanation).toBeHidden()
  await expect(word).toBeFocused()
})

test('explains a word while the mouse is on it', async ({ page }) => {
  await open(page, '/episodes/tables')
  const word = page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first()
  const explanation = page.getByRole('dialog', { name: 'Query' })
  await word.hover()
  await expect(explanation).toBeVisible()

  // Keep focus on the page body so hovering doesn't pull the reader away from their place.
  await expect(page.locator('body')).toBeFocused()

  // Clicking the trigger word must keep the popover open; wait past the post-open grace window that ignores presses.
  await page.waitForTimeout(700)
  await page.mouse.down()
  await page.mouse.up()
  await expect(explanation).toBeVisible()

  const link = (await explanation.getByRole('link', { name: 'Glossary' }).boundingBox())!
  await page.mouse.move(link.x + 5, link.y + 5, { steps: 10 })

  // Wait past the popover's close delay.
  await page.waitForTimeout(400)
  await expect(explanation).toBeVisible()
  await page.mouse.move(0, 0)
  await expect(explanation).toBeHidden()
})

test('closes the explanation with a click next to it', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first().click()
  const explanation = page.getByRole('dialog', { name: 'Query' })
  await expect(explanation).toBeVisible()
  await page.getByRole('heading', { level: 1 }).click()
  await expect(explanation).toBeHidden()
})

test('goes from a word to its place in the glossary', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first().click()
  await page.getByRole('dialog', { name: 'Query' }).getByRole('link', { name: 'Glossary' }).click()
  await expect(page).toHaveURL('/glossary#query')
  await expect(page.getByRole('dialog')).toBeHidden()
  const entry = page.locator('#query')
  await expect(entry).toBeFocused()
  await expect(entry).toBeInViewport()

  // Targeted glossary entry must be visually distinguished from surrounding entries.
  await expect(entry).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await expect(page.locator('#role')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
})
