import type { Locator, Page } from '@playwright/test'

import { card, expect, finished, FIRST_QUERY, open, test } from './fixtures'
import { drill, option, questions } from './steps'

const { drills } = finished('tables')
const { 'first-filter': _, ...otherDrills } = drills
test.use({ saved: { progress: { drills: otherDrills } } })

/**
 * Presses Tab until `target` receives focus, asserting focus never drops to `document.body` along the way.
 */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (await target.evaluate((node) => node === document.activeElement)) return

    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => document.activeElement !== document.body), 'The focus is lost.').toBe(true)
  }

  throw new Error(`The Tab key doesn’t get to ${target}.`)
}

test('goes through a whole episode, and the focus is never lost', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

  const example = card(page, 'Ask the orders table a question')
  const editor = example.getByRole('textbox')
  await tabTo(page, editor)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('SELECT count(*) AS n FROM orders;')
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(example.getByText('in your browser')).toBeVisible(FIRST_QUERY)
  await expect(editor).toBeFocused()

  for (let left = 5; left > 0; left--) {
    const right = await option(page, 'tables', 'right')
    await tabTo(page, right)
    await page.keyboard.press('Space')
    await expect(questions(page).getByText('Right.')).toBeVisible()
    const next = questions(page).getByRole('button', { name: left > 1 ? 'Next question' : 'See how it went' })
    await tabTo(page, next)
    await page.keyboard.press('Enter')
  }

  await expect(questions(page).getByText('All 5 right on the first try')).toBeFocused()

  const { ticket, editor: ticketEditor, spec } = drill(page, 'tables', 'first-filter')
  await tabTo(page, ticketEditor)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(spec.solution)
  await page.keyboard.press('ControlOrMeta+Enter')
  await expect(ticket.getByText('Correct, on both datasets.')).toBeVisible()
  await expect(ticketEditor).toBeFocused()

  await tabTo(page, page.getByRole('button', { name: 'Stamp this episode as done' }))
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Stamped as done' })).toBeFocused()
  await tabTo(page, page.getByRole('link', { name: /^Next: episode 1/ }))
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/episodes/writes')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

  // Next Tab must stay inside `<main>` rather than jumping back to the top of the page.
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => document.activeElement!.closest('main') !== null)).toBe(true)
})

test('uses the sound panel and a popover, and comes back from each', async ({ page }) => {
  await open(page, '/episodes/tables')
  await page.keyboard.press('Tab')
  const bar = page.getByRole('banner')

  for (const { button, inside } of [
    {
      button: bar.getByRole('button', { name: 'Sound: off' }),
      inside: page.getByRole('button', { name: 'Turn the sound on' }),
    },
    {
      button: page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first(),
      inside: page.getByRole('dialog', { name: 'Query' }).getByRole('link', { name: 'Glossary' }),
    },
  ]) {
    await tabTo(page, button)
    await page.keyboard.press('Enter')
    await expect(inside).toBeVisible()
    await tabTo(page, inside)
    await page.keyboard.press('Escape')
    await expect(inside).toBeHidden()
    await expect(button).toBeFocused()
  }
})
