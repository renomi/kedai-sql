import { AxeBuilder } from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'

import guide from '@generated/en/guide.json' with { type: 'json' }

import { card, expect, FIRST_QUERY, KINDS, midway, open, test } from './fixtures'
import { answer, drill } from './steps'

/** Runs axe and returns each violation with its selector and help text. */
async function problems(page: Page): Promise<string[]> {
  // Wait for visible CSS transitions to finish so mid-fade text doesn't fail contrast; closed panels never settle.
  await page.evaluate(() => {
    const isSeen = ({ effect }: Animation) => effect instanceof KeyframeEffect && effect.target?.checkVisibility()
    const moves = document.getAnimations().filter((move) => move instanceof CSSTransition && isSeen(move))

    return Promise.allSettled(moves.map((move) => move.finished))
  })

  // Request violations only; reporting passing nodes accounts for most of axe's runtime.
  const { violations } = await new AxeBuilder({ page }).options({ resultTypes: ['violations'] }).analyze()

  return violations.flatMap((v) => v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} – ${v.help}`))
}

/** Audits the current page state in both light and dark color schemes. */
async function expectNoProblems(page: Page, what: string): Promise<void> {
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect.soft(await problems(page), `${what}, ${colorScheme}`).toEqual([])
  }
}

test.use({ contextOptions: { reducedMotion: 'reduce' } })

for (const [size, viewport] of Object.entries({
  'a wide screen': { width: 1440, height: 900 },
  'a phone': { width: 390, height: 844 },
})) {
  test.describe(`on ${size}`, () => {
    test.use({ viewport })
    const isWide = viewport.width > 1000

    for (const path of KINDS) {
      test(`finds nothing in the way on ${path}`, async ({ page }) => {
        await open(page, path)
        await expectNoProblems(page, path)
      })
    }

    test('finds nothing in the way in the tables of the playground', async ({ page }) => {
      await open(page, '/playground')
      await page.getByRole('button', { name: 'Tables' }).click()
      await expect(page.getByRole('button', { name: 'webhook_events' })).toBeVisible()
      await expectNoProblems(page, 'the tables of the playground')
    })

    test('finds nothing in the way in what opens on top of a page', async ({ page }) => {
      await open(page, '/episodes/tables')
      const bar = page.getByRole('banner')

      const layers: { button: Locator; isOpen: () => Promise<unknown> }[] = [
        {
          button: page.getByRole('main').getByRole('button', { name: 'query', exact: true }).first(),
          isOpen: () => expect(page.getByRole('dialog', { name: 'Query' })).toBeVisible(),
        },
        {
          button: bar.getByRole('button', { name: 'Sound: off' }),
          isOpen: () => expect(page.getByRole('slider', { name: 'Volume' })).toBeVisible(),
        },
        ...(isWide
          ? []
          : [
              {
                button: bar.getByRole('button', { name: 'Open the episode list' }),
                isOpen: () => expect(page.getByRole('dialog', { name: 'Episodes' })).toBeVisible(),
              },
            ]),
      ]

      for (const { button, isOpen } of layers) {
        await button.click()
        await isOpen()
        await expectNoProblems(page, String(button))
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toBeHidden()
      }

      for (const { path, name } of [
        { path: '/practice', name: 'Delete my progress' },
        { path: '/', name: 'Choose a starting point' },
      ]) {
        await open(page, path)
        await page.getByRole('button', { name }).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expectNoProblems(page, name)
      }
    })

    test.describe('with stamps', () => {
      test.use({ saved: { progress: { stamps: guide.episodes.map((episode) => episode.id) } } })

      test('finds nothing in the way on the receipt of the year', async ({ page }) => {
        await open(page, '/episodes/last-tickets')
        await page.getByRole('button', { name: 'Print my receipt' }).filter({ visible: true }).click()
        await expect(page.getByText('Printed by Postgres')).toBeVisible(FIRST_QUERY)
        await expectNoProblems(page, 'receipt')
      })
    })

    test('finds nothing in the way in answers, results and errors', async ({ page }) => {
      await open(page, '/episodes/tables')
      const { check, solve, outcome, ticket } = drill(page, 'tables', 'first-filter')
      await check('SELECT name FROM products;')
      await expect(outcome).toContainText('Not yet.', FIRST_QUERY)
      const other = drill(page, 'tables', 'tables')
      await other.check('SELECT oops;')
      await expect(other.outcome).toContainText('Postgres rejected this')
      await answer(page, 'tables', 'wrong')
      const example = card(page, 'Ask the orders table a question')
      await example.getByRole('textbox').fill('SELECT oops;')
      await example.getByRole('button', { name: 'Run', exact: true }).click()
      await expect(example.getByText('1 error')).toBeVisible()
      await expectNoProblems(page, 'mistakes')

      await answer(page, 'tables', 'right')
      for (const name of ['Hint', 'Solution']) await ticket.getByRole('button', { name }).click()
      await solve()
      await expectNoProblems(page, 'right answers')
    })

    test.describe('in the middle of the year', () => {
      const { theme: _, ...saved } = midway
      test.use({ saved })

      for (const path of ['/', '/episodes/tables', '/practice', '/practice/questions']) {
        test(`finds nothing in the way on ${path}`, async ({ page }) => {
          await open(page, path)
          await expectNoProblems(page, path)
        })
      }
    })
  })
}
