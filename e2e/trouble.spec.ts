import type { Page } from '@playwright/test'

import { card, expect, FIRST_QUERY, isAlive, isSettled, open, test } from './fixtures'
import { drill } from './steps'

/**
 * Error-recovery and race-condition specs: Postgres crashes, dropped connections, and fast reader interactions before
 * hydration.
 */

test('a query that crashes Postgres says so, and the next one gets a fresh start', async ({ page, browserName }) => {
  test.skip(browserName === 'firefox', 'Its stack is only full after about 20 seconds, and the limit of 8 comes first.')
  await open(page, '/playground')
  const box = page.getByRole('region', { name: 'SQL playground' })

  const run = async (sql: string) => {
    await box.getByRole('textbox', { name: 'SQL' }).fill(sql)
    await box.getByRole('button', { name: 'Run' }).click()
  }

  // Recursive trigger overflows the call stack.
  await run(`CREATE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN UPDATE orders SET status = status WHERE id = NEW.id; RETURN NEW; END $$;
CREATE TRIGGER touch AFTER UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION touch();
UPDATE orders SET status = 'paid' WHERE id = 5001;`)

  await expect(box.getByText('Postgres crashed on this query, so the data is back to the start.')).toBeVisible(
    FIRST_QUERY,
  )

  await run('SELECT count(*) AS orders FROM orders;')
  await expect(box.getByRole('cell', { name: '20', exact: true })).toBeVisible(FIRST_QUERY)
})

test('the playground says when a query on another page has cost it its changes', async ({ page }) => {
  await page.clock.install()
  await open(page, '/playground')
  const box = page.getByRole('region', { name: 'SQL playground' })
  const sql = box.getByRole('textbox', { name: 'SQL' })
  await sql.fill('CREATE TABLE mine (id int);')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByText(/ms in your browser/)).toBeVisible(FIRST_QUERY)

  // The 8-second timeout applies only to an active query; idle Postgres instances must persist beyond 8s with their data.
  await page.clock.fastForward(9000)
  await sql.fill('SELECT count(*) AS still_there FROM mine;')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByRole('columnheader', { name: 'still_there' })).toBeVisible()

  await page.getByRole('link', { name: 'JOINs from zero' }).first().click()
  const example = card(page, 'Orders with a name on them')
  await example.getByRole('textbox').fill('SELECT count(*) FROM generate_series(1, 1000000000000);')
  await example.getByRole('button', { name: 'Run' }).click()
  await expect(example.getByText('Running…')).toBeVisible()
  await page.clock.fastForward(9000)
  await expect(example.getByText('This took longer than 8 seconds, so it was stopped.')).toBeVisible()

  await page.getByRole('link', { name: 'Playground' }).click()
  await sql.fill('SELECT * FROM mine;')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByText(/^Postgres had to start again/)).toBeVisible(FIRST_QUERY)
  await expect(box.getByText('relation "mine" does not exist')).toBeVisible()
  await sql.fill('SELECT 1 AS fine;')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByRole('columnheader', { name: 'fine' })).toBeVisible()
  await expect(box.getByText(/^Postgres had to start again/), 'said once').toBeHidden()
})

test('a query that waits behind an endless one still gets its own 8 seconds', async ({ page }) => {
  await page.clock.install()
  await open(page, '/episodes/joins')
  const [endless, next] = [card(page, 'Orders with a name on them'), card(page, 'Where is Putri?')]

  // Postgres gets 90s to boot vs. 8s per query; run a warm-up query first so the 9s fast-forward only aborts the infinite one.
  await endless.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(endless.getByText('in your browser')).toBeVisible(FIRST_QUERY)
  await endless.getByRole('textbox').fill('SELECT count(*) FROM generate_series(1, 1000000000000);')
  await endless.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(endless.getByText('Running…')).toBeVisible()
  await next.getByRole('textbox').fill('SELECT 7 AS patient;')
  await next.getByRole('button', { name: 'Run', exact: true }).click()
  await page.clock.fastForward(9000)
  await expect(endless.getByText('This took longer than 8 seconds, so it was stopped.')).toBeVisible()
  await expect(next.getByRole('columnheader', { name: 'patient' })).toBeVisible(FIRST_QUERY)
})

test('two cards in a row do not push out the SQL that somebody wrote', async ({ page }) => {
  await open(page, '/playground')
  const sql = page.getByRole('textbox', { name: 'SQL' })
  await sql.fill('SELECT my_work;')

  for (const _ of ['first', 'second']) {
    await page.getByRole('link', { name: 'Cheat sheet' }).first().click()

    await page
      .getByRole('button', { name: /in the playground$/ })
      .nth(_ === 'first' ? 0 : 1)
      .click()

    await expect(page).toHaveURL('/playground')
  }

  await page.getByRole('button', { name: 'Bring back my last SQL' }).click()
  await expect(sql).toHaveValue('SELECT my_work;')
})

test('an editor waits for the page, so that nothing typed gets lost', async ({ page }) => {
  let start = () => {}
  const isAllowed = new Promise<void>((done) => (start = done))

  await page.route('**/*.js', async (route) => {
    await isAllowed
    await route.continue()
  })

  await page.goto('/playground', { waitUntil: 'commit' })
  const sql = page.getByRole('textbox', { name: 'SQL' })
  await expect(sql).toBeVisible()
  await expect(sql).not.toBeEditable()
  start()
  await expect(sql).toBeEditable()
})

test('Postgres loads for somebody who types, and not for somebody who only passes an editor', async ({
  page,
  browserName,
}) => {
  await open(page, '/episodes/joins')
  const example = card(page, 'Orders with a name on them')
  const editor = example.getByRole('textbox')
  const banner = page.getByRole('banner')
  await editor.click()
  await page.keyboard.press('Tab')
  await expect(editor).not.toBeFocused()

  // In Safari, Tab skips buttons unless the user enables it in browser settings.
  if (browserName !== 'webkit') {
    await expect(example.getByRole('button', { name: 'Run', exact: true })).toBeFocused()
  }

  await isSettled(page)
  await expect(banner).not.toContainText('Postgres')
  await editor.press('Space')
  await expect(banner).toContainText(/Postgres \d+\.\d+ is running/, FIRST_QUERY)
})

test('with the data saver of the browser, Postgres waits for the first query', async ({
  page,
  context,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only Chromium has a data saver.')
  await open(page, '/playground')
  const chrome = await context.newCDPSession(page)
  await chrome.send('Emulation.setDataSaverOverride', { dataSaverEnabled: true })
  const sql = page.getByRole('textbox', { name: 'SQL' })
  const banner = page.getByRole('banner')
  await sql.fill('SELECT 1 AS worth_it;')
  await isSettled(page)
  await expect(banner).not.toContainText('Postgres')
  await sql.press('ControlOrMeta+Enter')
  await expect(page.getByRole('columnheader', { name: 'worth_it' })).toBeVisible(FIRST_QUERY)
})

test('what somebody types while an answer is checked is still there after a reload', async ({ page }) => {
  await open(page, '/episodes/joins')
  const { check, spec, editor, ticket } = drill(page, 'joins', 'first-join')
  await check(spec.solution)
  await editor.fill('SELECT and_now_something_else;')
  await expect(ticket.getByText('Correct, on both datasets.')).toBeVisible(FIRST_QUERY)
  await expect(editor).toHaveValue('SELECT and_now_something_else;')
  await page.reload()
  await isAlive(page)
  await expect(editor).toHaveValue('SELECT and_now_something_else;')
})

test('the list of sections follows a jump to the end and back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await open(page, '/episodes/joins')
  const current = page.getByRole('navigation', { name: 'On this page' }).locator('[aria-current]')
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
  await expect(current).toHaveText('Your turn')
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await expect(current).toHaveCount(0)
})

test('a browser that refuses the clipboard says so', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Refused', 'NotAllowedError'))
  })

  await open(page, '/episodes/joins')
  const example = card(page, 'Orders with a name on them')
  await example.getByRole('button', { name: /^Copy/ }).click()
  await expect(example.getByText('Not allowed here. Select the text instead.')).toBeVisible()
})

test.describe('in a browser that refuses to save anything', () => {
  test.use({ saved: null })

  test('everything works until the page is closed', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('The operation is insecure.', 'SecurityError')
        },
      })
    })

    await open(page, '/')
    await page.getByRole('button', { name: 'Just look around' }).click()
    await page.getByRole('button', { name: 'Switch to the dark theme' }).click()
    await expect(page.getByRole('button', { name: 'Switch to the light theme' })).toBeVisible()
    await page.getByRole('link', { name: 'Start with episode 0' }).click()
    await expect(page).toHaveURL('/episodes/tables')
    const { solve, ticket } = drill(page, 'tables', 'first-filter')
    await solve()
    await expect(ticket.getByText('Solved', { exact: true })).toBeVisible()
  })
})

test.describe('with progress from an older version of the guide', () => {
  const review = { step: 0, due: 0 }

  test.use({
    saved: {
      progress: {
        last: 'gone',
        stamps: ['gone'],
        drills: { gone: review },
        questions: { 'joins/gone': { answered: true, review } },
      },
    },
  })

  test('starts at the beginning, and is not asked about anything that is gone', async ({ page }) => {
    await open(page, '/')
    await expect(page.getByRole('link', { name: 'Start with episode 0' })).toBeVisible()
    await open(page, '/practice')
    await expect(page.getByText('You have not solved a drill yet.')).toBeVisible()
    await expect(page.getByRole('link', { name: /^Review/ })).toBeHidden()
    await expect(page.getByText(/to review today/)).toBeHidden()
  })
})

test.describe('without a connection', () => {
  test.use({ expectedProblems: /Failed to load resource|Failed to fetch|ERR_FAILED|Loading|import/i })

  test('a page that failed keeps the frame, and loads when the connection is back', async ({ page }) => {
    await open(page, '/glossary')
    await page.route('**/*.js', (route) => route.abort())
    await page.getByRole('link', { name: 'The ghost customer: NULL' }).first().click()
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText('This page could not be shown')
    await expect(title).toBeFocused()
    await expect(page).toHaveTitle('This page could not be shown · Kedai SQL')
    await expect(page.getByRole('banner')).toBeVisible()
    await page.unroute('**/*.js')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(title).toHaveText('The ghost customer: NULL')
    await expect(title).toBeFocused()
    await expect(page).toHaveTitle(/^EP 09: The ghost customer: NULL/)
  })

  test('a page that never had a chance to load does not take the guide with it', async ({ page, context }) => {
    // Simulate a visit 24h after build time so the router doesn't discard its data as stale.
    await page.clock.setSystemTime(Date.now() + 86_400_000)
    await open(page, '/glossary')
    await context.setOffline(true)
    const practice = page.getByRole('banner').getByRole('link', { name: 'Practice' })
    await practice.click()
    const title = page.getByRole('heading', { level: 1 })

    // Verify the in-app error fallback renders instead of a full-page browser offline error.
    await expect(title).toHaveText('This page could not be shown')
    // Wait for the page transition to settle so the browser doesn't warn about skipping it.
    await isSettled(page)
    await page.goBack()
    await expect(title).toHaveText('Glossary')
    await isSettled(page)
    await practice.click()
    await expect(title).toHaveText('This page could not be shown')
    await context.setOffline(false)
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(title).toHaveText('Practice')
  })

  test('an episode without the code of its walkthrough can be opened when the connection is back', async ({ page }) => {
    await open(page, '/glossary')
    await page.route('**/walkthrough-*.js', (route) => route.abort())
    await page.getByRole('link', { name: 'Grouping, and the order SQL really runs in' }).first().click()
    const title = page.getByRole('heading', { level: 1 })
    await expect(title).toHaveText('This page could not be shown')
    await page.unroute('**/walkthrough-*.js')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect(title).toHaveText('Grouping, and the order SQL really runs in')
    const walkthrough = card(page, 'Maya’s query, one clause at a time')
    await walkthrough.getByRole('button', { name: 'Next step' }).click()
    await expect(walkthrough.getByRole('tab', { name: 'WHERE' })).toHaveAttribute('aria-selected', 'true')
  })

  test('a query says that Postgres could not be loaded, and runs when the connection is back', async ({
    page,
    context,
  }) => {
    await open(page, '/episodes/joins')
    await context.setOffline(true)
    const example = card(page, 'Orders with a name on them')
    const run = example.getByRole('button', { name: 'Run', exact: true })
    await run.click()
    await expect(example.getByText('Postgres could not be loaded. Check your connection and try again.')).toBeVisible()
    await expect(page.getByRole('banner')).toContainText('Postgres is not available')
    await context.setOffline(false)
    await run.click()
    await expect(example.getByText('in your browser')).toBeVisible(FIRST_QUERY)
    await expect(page.getByRole('banner')).toContainText(/Postgres \d+\.\d+ is running/)
  })

  test('a query gives up on a server that never answers', async ({ page }) => {
    await open(page, '/playground')
    const box = page.getByRole('region', { name: 'SQL playground' })

    // Abort initial asset fetches, then leave follow-up `HEAD` health checks unanswered.
    await page.route(/\/assets\/(?!seed-)/, (route) =>
      route.request().method() === 'HEAD' ? undefined : route.abort(),
    )

    await box.getByRole('textbox', { name: 'SQL' }).fill('SELECT 1;')
    await box.getByRole('button', { name: 'Run' }).click()

    await expect(box.getByText('Postgres could not be loaded. Check your connection and try again.')).toBeVisible({
      timeout: 10_000,
    })
  })

  test('the login page of a Wi-Fi counts as a problem of the connection', async ({ page }) => {
    await open(page, '/playground')
    const box = page.getByRole('region', { name: 'SQL playground' })

    // Simulate a captive portal returning HTML instead of the requested `.wasm` binary.
    await page.route('**/*.wasm', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Log in</h1>' }))
    await box.getByRole('textbox', { name: 'SQL' }).fill('SELECT 1;')
    await box.getByRole('button', { name: 'Run' }).click()
    await expect(box.getByText('Postgres could not be loaded. Check your connection and try again.')).toBeVisible()
  })

  test('a browser that cannot run Postgres does not blame the connection', async ({ page }) => {
    await open(page, '/playground')
    const box = page.getByRole('region', { name: 'SQL playground' })
    const run = box.getByRole('button', { name: 'Run' })
    const message = box.getByText(/^Postgres could not start in this browser/)

    // Simulate WASM instantiation failures without exhausting real browser memory: an invalid module (compile error)
    // and a valid module requesting 4 GB (OOM).
    const damaged = '\0asm\xff'
    const greedy = '\0asm\x01\0\0\0\x02\x11\x01\x03env\x06memory\x02\0\x80\x80\x04'

    for (const file of [damaged, greedy]) {
      await page.route('**/pglite-*.wasm', (route) =>
        route.fulfill({ contentType: 'application/wasm', body: Buffer.from(file, 'latin1') }),
      )

      await box.getByRole('textbox', { name: 'SQL' }).fill('SELECT 1 AS enough_memory;')
      await run.click()
      await expect(message).toBeVisible()
      await page.unroute('**/pglite-*.wasm')
    }

    await run.click()
    await expect(box.getByRole('columnheader', { name: 'enough_memory' })).toBeVisible(FIRST_QUERY)
  })

  test.describe('on a first visit', () => {
    test.use({ saved: null })

    test('the page works without the welcome dialog, and the button opens it later', async ({ page }) => {
      await page.route('**/greeting-*.js', (route) => route.abort())
      const lost = page.waitForEvent('requestfailed')
      await open(page, '/')
      await lost
      await isSettled(page)
      await page.unroute('**/greeting-*.js')
      await page.getByRole('button', { name: 'Choose a starting point' }).click()
      await expect(page.getByRole('dialog')).toBeVisible()
    })
  })
})

test.describe('on a page from before a new release', () => {
  // Match browser-specific module import failure messages across Chromium, Firefox, and Safari.
  test.use({
    expectedProblems:
      /Failed to (load|fetch)|ERR_FAILED|error loading dynamically imported module|Importing a module script failed/,
  })

  test('a query asks for a reload, but not while the connection is the problem', async ({ page }) => {
    await open(page, '/playground')
    const box = page.getByRole('region', { name: 'SQL playground' })
    const run = box.getByRole('button', { name: 'Run' })

    // Match all Postgres assets except the seed file; without the seed file, the page never attempts to start the worker.
    const files = /\/assets\/(?!seed-)/

    // `navigator.onLine` is still true; a reload here would lose the current page.
    await page.route(files, (route) => route.abort())
    await box.getByRole('textbox', { name: 'SQL' }).fill('SELECT 1 AS back_again;')
    await run.click()
    await expect(box.getByText('Postgres could not be loaded. Check your connection and try again.')).toBeVisible()

    // Simulate a new deploy where old asset URLs return the host's 404 HTML page.
    await page.unroute(files)
    await page.route(files, (route) => route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Lost</h1>' }))
    await run.click()
    await expect(box.getByText('A new version of the guide is out. Reload the page to run queries.')).toBeVisible()

    await page.unroute(files)
    await page.reload()
    await isAlive(page)
    await run.click()
    await expect(box.getByRole('columnheader', { name: 'back_again' })).toBeVisible(FIRST_QUERY)
  })

  /**
   * Simulates a post-deploy host: stale asset requests 404 with HTML until a document navigation or reload occurs.
   */
  async function publish(page: Page): Promise<void> {
    let isNew = false
    page.on('request', (request) => (isNew ||= request.isNavigationRequest()))

    await page.route('**/assets/**', (route) =>
      isNew ? route.continue() : route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Lost</h1>' }),
    )
  }

  const title = (page: Page) => page.getByRole('heading', { level: 1 })

  test('a link opens the new page, and the last words that somebody typed are saved', async ({ page }) => {
    await open(page, '/episodes/joins')
    await publish(page)
    const { editor } = drill(page, 'joins', 'first-join')
    await editor.fill('SELECT typed_just_now;')
    await page.getByRole('link', { name: 'The ghost customer: NULL' }).first().click()
    await expect(title(page)).toHaveText('The ghost customer: NULL')
    await isAlive(page)
    await page.goBack()
    await expect(editor).toHaveValue('SELECT typed_just_now;')
  })

  test('the page does not reload for ever when a cache still has the old one', async ({ page }) => {
    await open(page, '/glossary')
    const answers: string[] = []
    const documents: string[] = []
    page.on('request', (request) => request.isNavigationRequest() && documents.push(request.url()))
    page.on('response', (response) => response.request().method() === 'HEAD' && answers.push(response.url()))

    // Simulate cached HTML and main script when both `HEAD` probes and episode chunks return 404 HTML.
    await page.route('**/assets/**', (route) =>
      route.request().method() === 'HEAD' || route.request().url().includes('/episodes._')
        ? route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Lost</h1>' })
        : route.continue(),
    )

    await page.getByRole('link', { name: 'The ghost customer: NULL' }).first().click()
    await expect.poll(() => answers, 'asks before the reload and after it').toHaveLength(2)
    await isSettled(page)
    await expect(title(page)).toHaveText('This page could not be shown')
    expect(documents).toHaveLength(1)
  })

  test('somebody who goes back to the page before keeps what they type there', async ({ page }) => {
    await open(page, '/episodes/joins')
    const enough = Promise.withResolvers<void>()
    const documents: string[] = []
    page.on('request', (request) => request.isNavigationRequest() && documents.push(request.url()))

    // Delay `HEAD` probes so stale-release detection resolves after the reader has already navigated back.
    await page.route('**/assets/**', async (route) => {
      if (route.request().method() === 'HEAD') await enough.promise

      await route.fulfill({ status: 404, contentType: 'text/html', body: '<h1>Lost</h1>' })
    })

    await page.getByRole('banner').getByRole('link', { name: 'Practice' }).click()
    await expect(title(page)).toHaveText('This page could not be shown')
    // Wait for the page transition to settle before navigating back.
    await isSettled(page)
    await page.goBack()
    const example = card(page, 'Orders with a name on them').getByRole('textbox')
    await example.fill('SELECT my_work;')

    const answered = page.waitForResponse((response) => response.request().method() === 'HEAD')
    enough.resolve()
    await answered
    await isSettled(page)

    expect(documents).toEqual([])
    await expect(example).toHaveValue('SELECT my_work;')
  })

  test('tables that somebody made in the playground are only given up after a question', async ({ page }) => {
    await open(page, '/playground')
    const box = page.getByRole('region', { name: 'SQL playground' })
    const sql = box.getByRole('textbox', { name: 'SQL' })
    await sql.fill('CREATE TABLE mine (id int);')
    await sql.press('ControlOrMeta+Enter')
    await expect(box.getByText(/ms in your browser/)).toBeVisible(FIRST_QUERY)

    await publish(page)
    await page.getByRole('banner').getByRole('link', { name: 'Practice' }).click()
    await expect(title(page)).toHaveText('This page could not be shown')
    const asked = page.waitForEvent('dialog')
    const clicking = page.getByRole('button', { name: 'Try again' }).click()
    const question = await asked
    expect(question.message()).toContain('tables that you have changed go back to the start')
    await question.dismiss()
    await clicking

    await page.goBack()
    await sql.fill('SELECT count(*) AS still_there FROM mine;')
    await sql.press('ControlOrMeta+Enter')
    await expect(box.getByRole('columnheader', { name: 'still_there' })).toBeVisible()

    // Once playground data is reset, navigating away no longer prompts for confirmation.
    await box.getByRole('button', { name: 'Reset the data' }).click()
    await expect(box.getByText('The data is back to the start.')).toBeVisible()
    await page.getByRole('banner').getByRole('link', { name: 'Practice' }).click()
    await expect(title(page)).toHaveText('Practice')
  })

  test('a walkthrough asks before it reloads, but not after a click somewhere else', async ({ page }) => {
    await page.route('**/walkthrough-*.js', (route) => route.abort())
    const lost = page.waitForEvent('requestfailed')
    await page.goto('/episodes/grouping')
    await lost
    await isSettled(page)
    await publish(page)

    let isAccepted = false
    let questions = 0

    page.on('dialog', (question) => {
      questions++
      void (isAccepted ? question.accept() : question.dismiss())
    })

    const walkthrough = card(page, 'Maya’s query, one clause at a time')
    const next = walkthrough.getByRole('button', { name: 'Next step' })

    // Each click triggers a retry request; wait for it to finish before the next interaction.
    const asked = page.waitForRequest('**/walkthrough-*.js')
    await title(page).click()
    await (await asked).response()
    await isSettled(page)

    await next.click()
    await expect.poll(() => questions).toBe(1)
    await isSettled(page)

    isAccepted = true
    const reloaded = page.waitForEvent('load')
    await next.click()
    await reloaded
    expect(questions, 'the click on the title did not ask').toBe(2)

    await isAlive(page)
    await next.click()
    await expect(walkthrough.getByRole('tab', { name: 'WHERE' })).toHaveAttribute('aria-selected', 'true')
  })

  test('the button for the episode list asks before it reloads, and then works again', async ({ page }) => {
    await open(page, '/episodes/joins')
    const example = card(page, 'Orders with a name on them').getByRole('textbox')
    await example.fill('SELECT my_work;')
    await publish(page)

    // Resize to tablet portrait so the sidebar collapses into an unloaded drawer button.
    await page.setViewportSize({ width: 800, height: 1100 })
    const button = page.getByRole('button', { name: 'Open the episode list' })
    const refused = page.waitForEvent('dialog')
    const firstClick = button.click()
    await (await refused).dismiss()
    await firstClick
    await expect(example).toHaveValue('SELECT my_work;')

    const accepted = page.waitForEvent('dialog')
    const secondClick = button.click()
    const reloaded = page.waitForEvent('load')
    await (await accepted).accept()
    await secondClick
    await reloaded
    await isAlive(page)
    await button.click()
    await expect(page.getByRole('dialog', { name: 'Episodes' })).toBeVisible()
  })
})
