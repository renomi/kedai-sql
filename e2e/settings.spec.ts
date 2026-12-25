import type { Page } from '@playwright/test'

import { card, expect, inIndonesian, isAlive, midway, open, test } from './fixtures'
import { answer, drill, questions } from './steps'

/** Computed dark-mode `--paper` value. */
const DARK = 'oklch(0.191 0.017 54)'

test('switches to dark, and the page is dark from the first moment after a reload', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click()
  await expect(page.locator('body')).toHaveCSS('background-color', DARK)
  const button = page.getByRole('button', { name: 'Switch to the light theme' })
  await expect(button).toBeVisible()

  await page.addInitScript(() => {
    const colours = new Set<string>()

    const look = () => {
      if (document.body) colours.add(getComputedStyle(document.body).backgroundColor)

      document.documentElement.dataset.colours = [...colours].join('; ')
      requestAnimationFrame(look)
    }

    requestAnimationFrame(look)
  })

  await page.reload()
  await isAlive(page)
  await expect(button).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-colours', DARK)
  await button.click()
  await expect(page.locator('body')).not.toHaveCSS('background-color', DARK)
})

test('changes their mind while the light still spreads', async ({ page }) => {
  await open(page, '/')
  const { x, y, width, height } = (await page.getByRole('button', { name: 'Switch to the dark theme' }).boundingBox())!

  // Click by coordinates so Playwright doesn't wait for the theme transition to finish before the second click.
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.mouse.click(x + width / 2, y + height / 2)
  await expect(page.getByRole('button', { name: 'Switch to the dark theme' })).toBeVisible()
  await expect(page.locator('body')).not.toHaveCSS('background-color', DARK)
})

test('prints receipts on white paper, in the dark too', async ({ page }) => {
  await open(page, '/')
  const receipt = page.locator('.paper')

  const look = () =>
    receipt.evaluate((paper) =>
      [paper, ...paper.querySelectorAll('*')].map((node) => {
        const { color, backgroundColor, borderColor } = getComputedStyle(node)

        return [color, backgroundColor, borderColor].join(' ')
      }),
    )

  const light = await look()
  await page.getByRole('button', { name: 'Switch to the dark theme' }).click()
  await expect(page.locator('body')).toHaveCSS('background-color', DARK)
  expect(await look()).toEqual(light)
})

test('turns the sound on, and the volume is still there after a reload', async ({ page }) => {
  await open(page, '/')
  await page.getByRole('banner').getByRole('button', { name: 'Sound: off' }).click()
  const panel = page.getByRole('dialog', { name: 'Sound' })

  // Disable Playwright's retry auto-scroll; scrolling shifts the page under the top-bar panel, making it jump and miss clicks.
  const press = (name: string) => panel.getByRole('button', { name }).click({ scroll: 'none' })

  await press('Turn the sound on')
  const slider = panel.getByRole('slider', { name: 'Volume' })
  await expect(slider).toHaveAttribute('aria-valuetext', '70%')
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', '75%')

  // Toggling sound off and on preserves the reader's chosen volume.
  await press('Turn the sound off')
  await expect(slider).toHaveAttribute('aria-valuetext', 'Off')
  await press('Turn the sound on')
  await expect(slider).toHaveAttribute('aria-valuetext', '75%')
  await page.reload()
  await isAlive(page)
  await expect(page.getByRole('banner').getByRole('button', { name: 'Sound: 75%' })).toBeVisible()
})

test('changes the language in the middle of an episode, and keeps the place, the answers and the draft', async ({
  page,
}) => {
  await open(page, '/episodes/tables')
  await answer(page, 'tables', 'right')
  const { editor } = drill(page, 'tables', 'first-filter')
  await editor.fill('SELECT name -- not finished')
  await open(page, '/episodes/tables#keep-only-some-rows')
  const other = page.getByRole('banner').getByRole('link', { name: 'Bahasa Indonesia' })
  await other.click()

  await expect(page).toHaveURL('/id/episodes/tables#keep-only-some-rows')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page.locator('#keep-only-some-rows')).toBeInViewport()
  await expect(page.locator('#drill-first-filter').getByRole('textbox')).toHaveValue('SELECT name -- not finished')
  await expect(page.locator('#questions').getByRole('group')).toContainText(/2 dari 5/)

  await page.getByRole('banner').getByRole('link', { name: 'English' }).click()
  await expect(page).toHaveURL('/episodes/tables#keep-only-some-rows')
  await expect(questions(page).getByRole('group', { name: /^Question 2 of 5 / })).toBeVisible()
})

test.describe('with a browser that prefers Indonesian', () => {
  test.use({ locale: 'id-ID', saved: { settings: { languageOffered: false } } })
  const offer = (page: Page) => page.getByText('Panduan ini juga ada dalam bahasa Indonesia.')

  test('is offered Indonesian once, and stays in English', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    await expect(offer(page)).toBeVisible()
    await page.getByRole('button', { name: 'Nggak usah' }).click()
    await expect(offer(page)).toBeHidden()
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await open(page, '/episodes/tables')
    await expect(card(page, 'Ask the orders table a question')).toBeVisible()
    await expect(offer(page)).toBeHidden()
  })

  test('takes the offer, and reads the same page in Indonesian', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    await page.getByRole('link', { name: 'Ganti bahasa' }).click()
    await expect(page).toHaveURL('/id/episodes/fan-out')
    await isAlive(page)
    await expect(offer(page)).toBeHidden()
    await open(page, '/')
    await expect(page.getByRole('link', { name: 'Continue with episode 5' })).toBeVisible()
    await expect(offer(page)).toBeHidden()
  })
})

test('nobody else is offered another language', async ({ page }) => {
  await open(page, inIndonesian('/'))
  await expect(page.getByText('This guide is also available in English.')).toBeHidden()
  await open(page, '/')
  await expect(page.getByRole('link', { name: 'Ganti bahasa' })).toBeHidden()
})

test.describe('with two tabs open', () => {
  test.use({ saved: midway })

  test('a stamp from one tab shows up in the other', async ({ page, context }) => {
    await open(page, '/episodes/grouping')
    const other = await context.newPage()
    await open(other, '/episodes/grouping')
    await other.getByRole('button', { name: 'Stamp this episode as done' }).click()
    await expect(page.getByRole('button', { name: 'Stamped as done' })).toBeVisible()
  })

  test('types in one tab and right after that in the other, and keeps both drafts', async ({ page, context }) => {
    await page.clock.install()
    await open(page, '/episodes/tables')
    const other = await context.newPage()
    await open(other, '/episodes/tables')

    // Pause timers so the first tab's draft write is still pending when the second tab saves its own.
    await page.clock.pauseAt(Date.now() + 60_000)
    await drill(page, 'tables', 'first-filter').editor.fill('SELECT name -- first tab')
    await drill(other, 'tables', 'tables').editor.fill('SELECT price_idr -- other tab')
    await other.goto('/glossary')
    await expect(drill(page, 'tables', 'tables').editor).toHaveValue('SELECT price_idr -- other tab')

    await page.clock.resume()
    await page.reload()
    await isAlive(page)
    await expect(drill(page, 'tables', 'first-filter').editor).toHaveValue('SELECT name -- first tab')
    await expect(drill(page, 'tables', 'tables').editor).toHaveValue('SELECT price_idr -- other tab')
  })
})
