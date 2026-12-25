import guide from '@generated/en/guide.json' with { type: 'json' }
import pages from '@generated/pages.json' with { type: 'json' }

import { expect, inIndonesian, KINDS, open, test } from './fixtures'

test('gets every page in its own language', async ({ request }) => {
  for (const { path, locale } of pages) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    expect(/<html lang="(\w+)"/.exec(await response.text())?.[1], path).toBe(locale)
  }
})

for (const path of KINDS) {
  test(`opens ${path} in Indonesian, and its links stay Indonesian`, async ({ page }) => {
    await open(page, inIndonesian(path))
    await expect(page.locator('html')).toHaveAttribute('lang', 'id')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

    const addresses = await page
      .getByRole('link')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')!).filter((href) => href.startsWith('/')))

    expect(addresses.length).toBeGreaterThan(20)

    // Only the language-switcher link may leave the `/id` prefix.
    const leaving = addresses.filter((href) => !/^\/id(\/|#|$)/.test(href))
    expect(leaving.filter((href) => href !== path)).toEqual([])
  })
}

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('reads an episode with its queries and results', async ({ page }) => {
    await page.goto('/episodes/fan-out')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fan-out: when a JOIN multiplies money')

    // Target `noscript p` explicitly because Playwright excludes `<noscript>` from text queries by default.
    await expect(page.locator('noscript p')).toContainText('You can read everything here without JavaScript.')
    await expect(page.locator('noscript p')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Watch one row become four' })).toBeVisible()
    const example = page.getByRole('article', { name: 'Order 5001, step by step', exact: true })
    await expect(example.getByRole('textbox')).toHaveValue(/FROM orders o/)
    await expect(example.getByRole('cell', { name: '145000' })).toBeVisible()

    await expect(page.getByRole('article', { name: 'Items and parcels per order' })).toContainText(
      'Counts are multiplied',
    )
  })

  test('follows a link to the next page', async ({ page }) => {
    await page.goto('/episodes/ctes')
    await page.getByRole('main').getByRole('link', { name: 'EP 08' }).first().click()
    await expect(page).toHaveURL('/episodes/windows')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Window functions: totals that keep every row')
  })

  test('reads the cheat sheet and the glossary', async ({ page }) => {
    await page.goto('/cheatsheet')
    await expect(page.getByRole('article')).toHaveCount(51)
    await expect(page.getByRole('article', { name: 'Add a line with the grand total' })).toContainText('ROLLUP')
    await page.goto('/glossary#deadlock')
    await expect(page.locator('dt')).toHaveCount(44)
    await expect(page.locator('#deadlock')).toBeInViewport()
  })

  test('sees a question with all options, and nothing that gives the right one away', async ({ page }) => {
    for (const { id } of guide.episodes) {
      await page.goto(`/episodes/${id}`)
      const options = page.locator('#questions fieldset button')
      expect(await options.count(), id).toBeGreaterThan(2)

      // Rendered option buttons must be structurally identical aside from their letter and label text.
      const looks = await options.evaluateAll((nodes) =>
        nodes.map((node) => {
          const copy = node.cloneNode(true) as HTMLElement
          copy.querySelector('b')!.textContent = ''
          copy.querySelector('span')!.textContent = ''

          return copy.outerHTML
        }),
      )

      expect(new Set(looks).size, id).toBe(1)
    }
  })
})
