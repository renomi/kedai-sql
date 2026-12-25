import { readFileSync } from 'node:fs'

import { card, expect, FIRST_QUERY, open, test } from './fixtures'

/**
 * Verifies inline episode blocks: interactive widgets, EXPLAIN plans, TypeScript snippets, and recorded lock timelines.
 */

test('sees what each part of a table is called', async ({ page }) => {
  await open(page, '/episodes/tables')
  const picture = card(page, 'What the parts are called')
  const marked = picture.locator('[data-hit]')

  // 5-column, 7-row table (headers + 6 data rows); `cells` is the highlighted cell count and `first` is its first text.
  for (const { part, cells, first, says } of [
    { part: 'Table', cells: 35, first: 'id', says: 'A named list of rows with the same columns.' },
    { part: 'Row', cells: 5, first: '5001', says: 'One order, here number 5001.' },
    { part: 'Column', cells: 7, first: 'status', says: 'One property that every row has.' },
    { part: 'Primary key', cells: 7, first: 'id', says: 'The id tells rows apart.' },
    { part: 'Foreign key', cells: 7, first: 'customer_id', says: 'customer_id points to a row in customers.' },
    { part: 'NULL', cells: 1, first: 'NULL', says: 'Nobody wrote down the bean of order 5006.' },
  ]) {
    await picture.getByRole('button', { name: part, exact: true }).click()
    await expect(marked).toHaveCount(cells)
    await expect(marked.first()).toHaveText(first)
    await expect(picture.getByRole('status')).toContainText(says)
  }
})

test('finds the part of the query that belongs to a phrase', async ({ page }) => {
  await open(page, '/episodes/tables')
  const picture = card(page, 'One question, in English and in SQL')
  const phrases = picture.getByRole('group', { name: 'The question in English' }).getByRole('button')
  const said = new Set<string>()

  for (const phrase of await phrases.all()) {
    await phrase.click()
    await expect(phrase).toHaveAttribute('aria-pressed', 'true')
    await expect(picture.getByRole('button', { pressed: true })).toHaveCount(1)
    said.add(await picture.getByRole('status').innerText())
  }

  expect(said.size).toBe(await phrases.count())
})

test('looks up the columns and the neighbours of a table on the map', async ({ page }) => {
  await open(page, '/episodes/schema')
  const map = card(page, 'The Kedai tables')
  await expect(map.getByRole('table', { name: 'Columns of orders' })).toBeVisible()
  await map.getByRole('button', { name: /^shipments/ }).click()
  await expect(map.getByRole('table', { name: 'Columns of shipments' })).toContainText('shipped_at')
  await expect(map.getByRole('status')).toHaveText('shipments points to orders.')

  // `customers` is self-referential; report the self-link without listing `customers` as its own neighbor.
  await map.getByRole('button', { name: /^customers/ }).click()

  await expect(map.getByRole('status')).toHaveText(
    'email_jobs, opt_outs and orders point back to customers. customers points to itself.',
  )
})

test('follows the lines of the map, and none of them runs through a table that it does not belong to', async ({
  page,
}) => {
  await open(page, '/episodes/schema')
  const map = card(page, 'The Kedai tables')
  const tables = map.getByRole('group', { name: 'Tables' }).getByRole('button')
  await expect(tables).toHaveCount(10)

  for (const table of await tables.all()) {
    await table.click()

    const { related, touched } = await map.evaluate((node) => {
      // Neighbor table cards display their relationship label in a `<small>` element below the table name.
      const boxes = [...node.querySelectorAll('button[aria-pressed]')].map((button) => ({
        name: button.querySelector('span')!.textContent,
        isRelated: button.matches('[aria-pressed=true]') || button.querySelector('small')!.textContent !== '',
        box: button.getBoundingClientRect(),
      }))

      // Sample 101 points along each SVG path to check whether it crosses any table's bounding box.
      const points = [...node.querySelectorAll<SVGPathElement>('svg path[vector-effect]')].flatMap((path) =>
        Array.from({ length: 101 }, (_, i) =>
          path.getPointAtLength((path.getTotalLength() * i) / 100).matrixTransform(path.getScreenCTM()!),
        ),
      )

      return {
        related: boxes.filter(({ isRelated }) => isRelated).map(({ name }) => name),
        touched: boxes
          .filter(({ box }) =>
            points.some(({ x, y }) => x > box.left && x < box.right && y > box.top && y < box.bottom),
          )
          .map(({ name }) => name),
      }
    })

    // Connector paths must reach only the selected table and its neighbors (or none if isolated).
    expect(touched).toEqual(related.length > 1 ? related : [])
  }
})

test('sees how much less Postgres reads with an index', async ({ page }) => {
  await open(page, '/episodes/indexes')
  const picture = card(page, 'Find the 50 orders of customer 4242')
  await expect(picture.getByRole('status')).toContainText('107,025 pages')
  await picture.getByRole('button', { name: 'With an index on customer_id' }).click()
  await expect(picture.getByRole('img', { name: /Only 50 of them are filled/ })).toBeVisible()
  await expect(picture.locator('.hit')).toHaveCount(50)
  await expect(picture.getByRole('status')).not.toContainText('107,025 pages')
})

test('makes the network slower, and sees what each way of asking costs', async ({ page }) => {
  await open(page, '/episodes/jsonb')
  const picture = card(page, 'What the waiting costs')
  await expect(picture).toContainText('51 trips, 112 ms')
  await expect(picture).toContainText('2 trips, 4.4 ms')
  await picture.getByRole('slider', { name: 'Network trip, app to database' }).press('End')
  await expect(picture).toContainText('51 trips, 1030 ms')
  await expect(picture).toContainText('1 trip, 20 ms')
})

test('goes from a note to its line in a plan', async ({ page }) => {
  await open(page, '/episodes/explain')
  const plan = card(page, 'The query that woke you up')
  const note = plan.getByRole('button', { name: /^1, show the line/ })
  const shows = plan.locator('[data-shows]')
  await expect(shows).toHaveCount(0)
  await note.click()
  await expect(shows).toHaveCount(1)
  await page.getByRole('heading', { level: 1 }).click()
  await expect(shows).toHaveCount(0)
})

test('points at a line in a plan, and sees which note is about it', async ({ page }) => {
  await open(page, '/episodes/explain')
  const plan = card(page, 'The query that woke you up')
  const note = plan.getByRole('listitem').filter({ hasText: 'This is the problem.' })
  const plain = 'rgba(0, 0, 0, 0)'
  await expect(note).toHaveCSS('background-color', plain)
  await plan.getByText('Rows Removed by Filter: 3329084').hover()
  await expect(note).not.toHaveCSS('background-color', plain)
  await page.getByRole('heading', { level: 1 }).hover()
  await expect(note).toHaveCSS('background-color', plain)
})

test('lets a trigger write the log, and a procedure commit after every batch', async ({ page }) => {
  await open(page, '/episodes/procedures')

  const change = async (title: string, from: string, to: string) => {
    const editor = card(page, title).getByRole('textbox')
    const sql = await editor.inputValue()
    expect(sql).toContain(from)
    await editor.fill(sql.replace(from, to))
    await card(page, title).getByRole('button', { name: 'Run', exact: true }).click()
  }

  // The second run creates the same function and trigger again, so nothing of the first one may be left.
  const prices = card(page, 'Watch the prices')
  const logged = prices.getByRole('row').filter({ hasText: '90000' })
  await change('Watch the prices', 'price_idr = 95000', 'price_idr = 97000')
  await expect(logged).toHaveText(/^1 ?90000 ?97000$/, FIRST_QUERY)
  await change('Watch the prices', 'price_idr = 97000', 'price_idr = 98000')
  await expect(logged).toHaveText(/^1 ?90000 ?98000$/)

  // 1,000 old events are four batches of 300. The recorded result shows three batches of 400.
  const checklist = card(page, 'Run a checklist with CALL')
  await checklist.getByRole('tab', { name: 'COMMIT in a loop' }).click()
  await change('Run a checklist with CALL', 'delete_old_events(400)', 'delete_old_events(300)')
  await expect(checklist.getByText('NOTICE: One batch is deleted and committed.', { exact: true })).toHaveCount(4)
  await expect(checklist.getByRole('cell', { name: '4', exact: true })).toBeVisible()
})

test('copies the TypeScript of an episode as it was written', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await open(page, '/episodes/fan-out')
  await page.getByRole('button', { name: /^Copy .*The same bug in TypeScript/ }).click()

  // Strip the 2-space function-body indentation present in `snippets.ts`.
  const file = readFileSync(new URL('../content/episodes/05-fan-out/snippets.ts', import.meta.url), 'utf8')
  const [, code] = /#region fan-out-ts\n(.*?)\n *\/\/ #endregion/s.exec(file)!
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(code!.replace(/^ {2}/gm, ''))
})

test('reads a recorded lock, with every big clause on a line of its own', async ({ page }) => {
  const statement = (title: string, step: number) =>
    card(page, title).getByRole('listitem').nth(step).locator('pre').first().innerText()

  await open(page, '/episodes/locks')

  expect(await statement('Check and write in one statement', 2)).toBe(
    'UPDATE inventory\nSET bags = bags - 1\nWHERE product_id = 7\nAND bags > 0\nRETURNING bags',
  )

  expect(await statement('Two workers and a crash', 2)).toBe(
    "SELECT id, template\nFROM email_jobs\nWHERE status = 'queued'\nORDER BY id\nLIMIT 1\nFOR UPDATE SKIP LOCKED",
  )

  await open(page, '/episodes/migrations')
  expect(await statement('The same, with lock_timeout', 2)).toBe("SET lock_timeout = '200ms'")
  expect(await statement('The same, with lock_timeout', 3)).toBe('ALTER TABLE shop_orders\nADD COLUMN gift BOOLEAN')
})
