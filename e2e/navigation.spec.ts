import { clickInBar, expect, isAlive, open, test } from './fixtures'

const FAN_OUT = 'Fan-out: when a JOIN multiplies money'
const WINDOWS = 'Window functions: totals that keep every row'

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('goes to another episode, and starts at its title', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    await page.evaluate(() => scrollTo(0, 2000))
    await page.getByRole('navigation', { name: 'Episodes' }).getByRole('link', { name: WINDOWS }).click()
    const title = page.getByRole('heading', { level: 1, name: WINDOWS })
    await expect(title).toBeFocused()
    await expect(title).toBeInViewport()
    await expect(page).toHaveTitle(`EP 08: ${WINDOWS} · Kedai SQL`)
    await expect(page).toHaveURL('/episodes/windows')

    await expect(
      page.getByRole('navigation', { name: 'Episodes' }).getByRole('link', { name: WINDOWS }),
    ).toHaveAttribute('aria-current', 'page')
  })

  test('goes back to where the page was left', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    await page.evaluate(() => scrollTo(0, 1800))
    await clickInBar(page, 'Cheat sheet')
    await expect(page).toHaveURL('/cheatsheet')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await page.goBack()
    await expect(page.getByRole('heading', { level: 1, name: FAN_OUT })).toBeAttached()
    await expect.poll(() => page.evaluate(() => Math.abs(scrollY - 1800))).toBeLessThan(5)
  })

  test('jumps to a section from “On this page”, and back', async ({ page }) => {
    await open(page, '/episodes/fan-out')
    const contents = page.getByRole('navigation', { name: 'On this page' })
    const link = contents.getByRole('link', { name: 'The fix: total first, join second' })
    await link.click()
    const section = page.getByRole('heading', { name: 'The fix: total first, join second' })
    await expect(section).toBeFocused()
    await expect(section).toBeInViewport()
    await expect(page).toHaveURL('/episodes/fan-out#the-fix-total-first-join-second')
    await expect(link).toHaveAttribute('aria-current', 'true')
    await page.goBack()
    await expect(page).toHaveURL('/episodes/fan-out')
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  })
})

test('follows a link in the text to another episode', async ({ page }) => {
  await open(page, '/episodes/ctes')
  await page.getByRole('main').getByRole('link', { name: 'EP 08' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: WINDOWS })).toBeFocused()
  await expect(page).toHaveURL('/episodes/windows')
})

test('skips to the content with the keyboard', async ({ page }) => {
  await open(page, '/episodes/fan-out')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to the content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()

  // Skip link must not alter the URL hash, which is reserved for section anchors.
  await expect(page).toHaveURL('/episodes/fan-out')
})

for (const [language, prefix] of [
  ['English', ''],
  ['Indonesian', '/id'],
]) {
  test(`opens a link to a section that somebody has sent, in ${language}`, async ({ page }) => {
    await open(page, `${prefix}/episodes/fan-out#the-fix-total-first-join-second`)
    const section = page.locator('#the-fix-total-first-join-second')
    await expect(section).toBeInViewport()

    // Target heading must sit below the top bar rather than behind it.
    const bar = await page.getByRole('banner').boundingBox()
    const place = await section.boundingBox()
    expect(place!.y).toBeGreaterThanOrEqual(bar!.height)
    expect(place!.y).toBeLessThan(bar!.height + 200)
  })
}

test.describe('with a wrong address', () => {
  test.use({ expectedProblems: /status of 404/ })

  for (const { address, title, way, home } of [
    ...['/episodes/no-such-episode', '/practice/no-such-drill', '/nothing/here'].map((path) => ({
      address: path,
      title: 'There is no page here',
      way: 'Go to the menu',
      home: '/',
    })),
    { address: '/id/episodes/salah', title: 'Halaman nggak ditemukan', way: 'Ke daftar menu', home: '/id' },
  ]) {
    test(`finds the way out of ${address}`, async ({ page }) => {
      const response = await page.goto(address)
      expect(response!.status()).toBe(404)
      await isAlive(page)
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      await expect(page).toHaveTitle(`${title} · Kedai SQL`)
      await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex')

      // Preserve the mistyped URL so the reader can fix typos in the address bar.
      await expect(page).toHaveURL(address)
      await page.getByRole('main').getByRole('link', { name: way }).click()
      await expect(page).toHaveURL(home)
      await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    })
  }
})

test('goes to the next episode from the end of the page', async ({ page }) => {
  await open(page, '/episodes/fan-out')
  const ways = page.getByRole('navigation', { name: 'Previous and next episode' })
  await expect(ways.getByRole('link', { name: /^Back: episode 4/ })).toBeVisible()
  await ways.getByRole('link', { name: /^Next: episode 6/ }).click()
  await expect(page).toHaveURL('/episodes/schema')
  const title = page.getByRole('heading', { level: 1 })
  await expect(title).toBeFocused()
  await expect(title).toBeInViewport()
})
