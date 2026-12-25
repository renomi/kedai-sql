import { expect, FIRST_QUERY, isAlive, test } from './fixtures'

/**
 * Verifies host invariants: response headers and edge HTML modifications. Runs against the local build by default, or
 * against the live site via `bun run e2e:live` (avoiding assertions on episode copy since the live deploy may be older).
 */

test('is safe from other websites', async ({ request }) => {
  for (const path of ['/', '/id/episodes/joins', '/nothing-here']) {
    const headers = (await request.get(path)).headers()
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
  }
})

test('sees a new release at once, but doesn’t download the same scripts again', async ({ request }) => {
  const home = await request.get('/')
  const [script] = /\/assets\/[^"]+\.js/.exec(await home.text())!
  expect(home.headers()['cache-control']).toBe('public, max-age=0, must-revalidate')
  expect((await request.get(script)).headers()['cache-control']).toBe('public, max-age=31536000, immutable')
})

// Guard against Cloudflare Email Address Obfuscation rewriting addresses and injecting `/cdn-cgi/` scripts; `/episodes/joins` renders many table email addresses.
for (const [home, episode, run, source] of [
  ['/', '/episodes/joins', 'Run', 'in your browser'],
  ['/id', '/id/episodes/joins', 'Jalanin', 'di browser-mu'],
] as const) {
  test(`gets ${home} and ${episode} the way they were built, and runs a query`, async ({ page }) => {
    for (const path of [home, episode]) {
      const html = await (await page.goto(path))!.text()
      expect(html.match(/\/cdn-cgi\/[\w./-]*/g), 'Cloudflare adds no script or link of its own.').toBeNull()
      await isAlive(page)
    }

    await expect(page.getByRole('main')).toContainText(/\w@\w+\.\w/)
    await page.getByRole('button', { name: run, exact: true }).first().click()
    await expect(page.getByRole('status').filter({ hasText: source })).toBeVisible(FIRST_QUERY)
  })
}
