import { card, expect, FIRST_QUERY, isAlive, open, test } from './fixtures'
import { drill } from './steps'

test('changes data in one run and finds the change in the next, until the data is reset', async ({ page }) => {
  await open(page, '/playground')
  const box = page.getByRole('region', { name: 'SQL playground' })

  const run = async (sql: string) => {
    await box.getByRole('textbox', { name: 'SQL' }).fill(sql)
    await box.getByRole('button', { name: 'Run' }).click()
  }

  await run("UPDATE products SET price_idr = 1 WHERE name = 'Gayo Honey';")
  await expect(box.getByText(/ms in your browser/)).toBeVisible(FIRST_QUERY)
  await run("SELECT price_idr AS new_price FROM products WHERE name = 'Gayo Honey';")
  await expect(box.getByRole('columnheader', { name: 'new_price' })).toBeVisible()
  await expect(box.getByRole('cell', { name: '1', exact: true })).toBeVisible()

  await box.getByRole('button', { name: 'Reset the data' }).click()
  await expect(box.getByText('The data is back to the start.')).toBeVisible()
  await expect(box.getByRole('table')).toBeHidden()
  await run("SELECT price_idr > 1 AS is_back FROM products WHERE name = 'Gayo Honey';")
  await expect(box.getByRole('cell', { name: 'true' })).toBeVisible()
})

test('keeps the SQL after a reload', async ({ page }) => {
  await open(page, '/playground')
  await page.getByRole('textbox', { name: 'SQL' }).fill('SELECT 42;')
  await page.reload()
  await isAlive(page)
  await expect(page.getByRole('textbox', { name: 'SQL' })).toHaveValue('SELECT 42;')
})

test('starts a new line below the start of the last one', async ({ page }) => {
  await open(page, '/playground')
  const editor = page.getByRole('textbox', { name: 'SQL' })
  await editor.fill('SELECT\n  id,')
  await editor.press('Enter')
  await editor.pressSequentially('name')
  await expect(editor).toHaveValue('SELECT\n  id,\n  name')
})

test('looks up a column while writing, looks into a table, and brings back the SQL from before', async ({ page }) => {
  await open(page, '/playground')
  const editor = page.getByRole('textbox', { name: 'SQL' })
  const button = page.getByRole('button', { name: 'Tables' })
  const tables = page.getByRole('region', { name: 'Tables' })
  await expect(tables).toBeHidden()
  await button.click()
  await editor.fill('SELECT my_work;')
  const roasteries = tables.getByRole('button', { name: 'roasteries' })
  await expect(roasteries).toHaveAccessibleDescription('id, public_id, slug, name, city')
  await roasteries.click()
  await expect(tables).toBeHidden()
  await expect(editor).toHaveValue('SELECT * FROM roasteries ORDER BY 1 LIMIT 20;')
  await expect(editor).toBeFocused()
  await expect(page.getByRole('cell', { name: 'Gayo Highlands' })).toBeVisible(FIRST_QUERY)

  // Inspecting a second table must preserve the reader's earlier SQL for restoration.
  await button.click()
  await tables.getByRole('button', { name: 'inventory' }).click()
  await page.getByRole('button', { name: 'Bring back my last SQL' }).click()
  await expect(editor).toHaveValue('SELECT my_work;')
  await expect(editor).toBeFocused()
  await expect(page.getByRole('button', { name: 'Bring back my last SQL' })).toBeHidden()
})

test('opens the tables at once for a reader who wants less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '/playground')

  const moving = await page.getByRole('button', { name: 'Tables' }).evaluate(async (button: HTMLElement) => {
    button.click()
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))

    return document.getAnimations().flatMap((move) => (move instanceof CSSTransition ? move.transitionProperty : []))
  })

  await expect(page.getByRole('region', { name: 'Tables' })).toBeVisible()
  // Color transitions remain permitted under reduced motion.
  expect(moving.filter((what) => !what.includes('color'))).toEqual([])
})

test('takes the query of an example along, and brings back what was there before', async ({ page }) => {
  await open(page, '/playground')
  const editor = page.getByRole('textbox', { name: 'SQL' })
  await editor.fill('SELECT my_work;')
  await open(page, '/episodes/fan-out')
  const example = card(page, 'Order 5001, step by step')
  await example.getByRole('textbox').fill('SELECT 1 AS from_the_example;')
  await example.getByRole('button', { name: /^Open .* in the playground$/ }).click()
  await expect(page).toHaveURL('/playground')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(editor).toHaveValue('SELECT 1 AS from_the_example;')
  await page.getByRole('button', { name: 'Bring back my last SQL' }).click()
  await expect(editor).toHaveValue('SELECT my_work;')
})

test('keeps its data and its plans while a drill looks at the plan of an answer', async ({ page }) => {
  await open(page, '/playground')
  const box = page.getByRole('region', { name: 'SQL playground' })
  const sql = box.getByRole('textbox', { name: 'SQL' })
  await sql.fill('CREATE TABLE mine AS SELECT 42 AS answer;')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByText(/ms in your browser/)).toBeVisible(FIRST_QUERY)

  // This drill inspects the last statement's plan, which depends on the preceding statement and cannot use the index.
  await page.getByRole('link', { name: 'Indexes, and paging through ten million rows' }).first().click()
  const { check, outcome } = drill(page, 'indexes', 'sargable')

  await check(`CREATE TEMP TABLE november AS
SELECT id, total_idr FROM orders WHERE created_at >= '2026-11-01' AND created_at < '2026-12-01';
SELECT * FROM november;`)

  await expect(outcome).toContainText('The rows are right, but Postgres still reads the whole table')

  await page.getByRole('link', { name: 'Playground' }).click()
  await sql.fill('SELECT answer FROM mine;\nEXPLAIN SELECT * FROM orders WHERE id = 5001;')
  await sql.press('ControlOrMeta+Enter')
  await expect(box.getByRole('cell', { name: '42' })).toBeVisible()
  await expect(box).toContainText('Seq Scan on orders')
})

test('is stopped after 8 seconds, and hears that the data is new again', async ({ page }) => {
  await page.clock.install()
  await open(page, '/playground')
  const editor = page.getByRole('textbox', { name: 'SQL' })
  await editor.fill('SELECT 1;')
  await editor.press('ControlOrMeta+Enter')
  await expect(page.getByText(/ms in your browser/)).toBeVisible(FIRST_QUERY)
  await editor.fill('WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i FROM n) SELECT count(*) FROM n;')
  await editor.press('ControlOrMeta+Enter')
  await expect(page.getByText('Running…')).toBeVisible()
  await page.clock.fastForward(9000)
  await expect(page.getByText('Postgres was stopped. The data is back to the start.')).toBeVisible()
  await expect.poll(() => page.workers().length, 'the worker with the endless query has ended').toBe(0)

  // Subsequent query must succeed on a fresh Postgres worker.
  await editor.fill('SELECT 7 AS alive;')
  await editor.press('ControlOrMeta+Enter')
  await expect(page.getByRole('columnheader', { name: 'alive' })).toBeVisible(FIRST_QUERY)
})
