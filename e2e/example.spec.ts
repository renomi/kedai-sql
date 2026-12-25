import { card, distance, expect, FIRST_QUERY, isSettled, open, test } from './fixtures'

const TITLE = 'Order 5001, step by step'

test.beforeEach(({ page }) => open(page, '/episodes/fan-out'))

test('changes a query, runs it and takes the change back', async ({ page }) => {
  const example = card(page, TITLE)
  const editor = example.getByRole('textbox', { name: `SQL: ${TITLE}` })
  const original = await editor.inputValue()
  await expect(example.getByText(/^Recorded on Postgres/)).toBeVisible()
  await expect(example.getByRole('button', { name: 'Undo my changes' })).toBeHidden()
  const note = example.getByText('One row, Rp 145.000.')
  await expect(note).toBeVisible()

  // "Undo my changes" appears on the first edit without shifting layout around the editor.
  const status = example.getByText(/^Recorded on Postgres/)
  const before = await distance(editor, status)
  await editor.fill(original.replace('5001', '5011'))
  await expect(example.getByRole('button', { name: 'Undo my changes' })).toBeVisible()
  expect(await distance(editor, status)).toEqual(before)

  await example.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(example.getByText('in your browser')).toBeVisible(FIRST_QUERY)
  await expect(example.getByRole('cell', { name: '270000' })).toBeVisible()
  // Hide the author's note for the recorded result once the reader runs their own query.
  await expect(note).toBeHidden()

  await example.getByRole('button', { name: 'Undo my changes' }).click()
  await expect(editor).toHaveValue(original)
  await expect(editor).toBeFocused()
  await expect(example.getByRole('cell', { name: '145000' })).toBeVisible()
  await expect(note).toBeVisible()
  await expect(example.getByText(/^Recorded on Postgres/)).toBeVisible()
  await expect(example.getByRole('button', { name: 'Undo my changes' })).toBeHidden()
})

test('reads what Postgres says about a mistake, and at which line', async ({ page }) => {
  const example = card(page, TITLE)
  await example.getByRole('textbox').fill('SELECT id\nFROM ordrs;')
  await example.getByRole('textbox').press('ControlOrMeta+Enter')
  await expect(example.getByText('1 error')).toBeVisible(FIRST_QUERY)
  await expect(example.getByText('ERROR, line 2')).toBeVisible()
  await expect(example.getByText('relation "ordrs" does not exist')).toBeVisible()

  // Unclosed quote swallows the semicolon, making this one invalid statement; naive splitting would run `SELECT 1 AS never`.
  await example.getByRole('textbox').fill("SELECT 'oops; SELECT 1 AS never;")
  await example.getByRole('textbox').press('ControlOrMeta+Enter')
  await expect(example.getByText(/^unterminated quoted string/)).toBeVisible()
  await expect(example.getByRole('columnheader', { name: 'never' })).toBeHidden()
})

test('finds the data unchanged after a query that deleted it', async ({ page }) => {
  const example = card(page, TITLE)

  const run = async (sql: string) => {
    await example.getByRole('textbox').fill(sql)
    await example.getByRole('button', { name: 'Run', exact: true }).click()
  }

  await run('DELETE FROM order_items; SELECT count(*) AS left_over FROM order_items;')
  await expect(example.getByRole('columnheader', { name: 'left_over' })).toBeVisible(FIRST_QUERY)
  await expect(example.getByRole('cell', { name: '0', exact: true })).toBeVisible()
  await run('SELECT count(*) > 0 AS all_back FROM order_items;')
  await expect(example.getByRole('columnheader', { name: 'all_back' })).toBeVisible()
  await expect(example.getByRole('cell', { name: 'true' })).toBeVisible()
})

test('guesses before the result shows', async ({ page }) => {
  const example = card(page, TITLE)
  await example.getByRole('tab', { name: '+ shipments' }).click()
  await expect(example.getByText('Two items and two shipments. How many rows?')).toBeVisible()
  await expect(example.getByRole('table')).toBeHidden()
  await expect(example.getByText('Four, because every item is paired')).toBeHidden()

  await example.getByRole('button', { name: 'Show the result' }).click()
  await expect(example.getByText('4 rows')).toBeVisible()
  await expect(example.getByText('Four, because every item is paired')).toBeVisible()
  await expect(example.getByRole('button', { name: 'Show the result' })).toBeHidden()

  // "Undo my changes" resets the example and re-hides the result so the reader can guess again.
  await example.getByRole('textbox').fill('SELECT 1;')
  await example.getByRole('button', { name: 'Undo my changes' }).click()
  await expect(example.getByRole('button', { name: 'Show the result' })).toBeVisible()
  await expect(example.getByRole('table')).toBeHidden()
})

test('goes on with the keyboard from the result, because the button is gone', async ({ page }) => {
  const example = card(page, TITLE)
  await example.getByRole('tab', { name: '+ shipments' }).click()
  await example.getByRole('button', { name: 'Show the result' }).press('Enter')
  await expect(example.getByText('4 rows')).toBeVisible()

  // Post-reveal row measurement must not steal focus from the card.
  await isSettled(page)
  expect(await example.evaluate((node) => node.contains(document.activeElement))).toBe(true)
})

test('moves between the tabs with the arrow keys', async ({ page }) => {
  const example = card(page, TITLE)
  await example.getByRole('tab', { name: 'The order' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(example.getByRole('tab', { name: '+ items' })).toBeFocused()
  await expect(example.getByRole('tab', { name: '+ items' })).toHaveAttribute('aria-selected', 'true')
  await expect(example.getByRole('textbox')).toHaveValue(/JOIN order_items i/)
  await expect(example.getByText('2 rows')).toBeVisible()
  await page.keyboard.press('End')
  await expect(example.getByRole('tab', { name: 'sum()' })).toBeFocused()
  await expect(example.getByRole('cell', { name: '580000' })).toBeVisible()
})

test('copies the query as it stands in the editor', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const example = card(page, TITLE)
  await example.getByRole('textbox').fill('SELECT 42;')
  await example.getByRole('button', { name: /^Copy/ }).click()
  await expect(example.getByText('Copied')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('SELECT 42;')
})

test('types an attack into the search box, and sees what it does', async ({ page }) => {
  await open(page, '/episodes/search')
  const example = card(page, 'The search box, attacked')
  const knob = example.getByRole('textbox', { name: 'What the user types' })
  await example.getByRole('button', { name: 'bali' }).click()
  await expect(knob).toHaveValue('bali')
  await expect(example.getByText('in your browser')).toBeVisible(FIRST_QUERY)
  const rows = example.getByRole('table').getByRole('row')
  const honest = await rows.count()
  await example.getByRole('button', { name: "x' OR 1=1 --" }).click()
  await expect.poll(() => rows.count()).toBeGreaterThan(honest)
  await example.getByRole('button', { name: "'; DELETE FROM opt_outs; --" }).click()
  await expect(example.getByRole('table').last()).toContainText('opt_outs_left')
  await expect(example.getByRole('cell', { name: '0', exact: true })).toBeVisible()

  // As a bind parameter, the payload is treated as a literal coffee name with no matches.
  await example.getByRole('tab', { name: 'Bind parameter' }).click()
  await knob.fill("x' OR 1=1 --")
  await knob.press('Enter')
  await expect(example.getByText(/^0 rows/).first()).toBeVisible()
})
