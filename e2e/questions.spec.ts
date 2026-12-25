import { expect, finished, isAlive, open, test } from './fixtures'
import { answer, option, questions } from './steps'

const count = (n: number) => new RegExp(`^Question ${n} of 5 `)

test.describe('at the end of an episode', () => {
  test.beforeEach(({ page }) => open(page, '/episodes/tables'))

  test('gets one wrong, reads the hint, and answers it on the second try', async ({ page }) => {
    const card = questions(page)
    await answer(page, 'tables', 'wrong')
    await expect(card.getByText('Read again:')).toBeVisible()
    await expect(card.getByRole('button', { name: 'Next question' })).toBeHidden()

    await answer(page, 'tables', 'right')
    await expect(card.getByText('Read again:')).toBeHidden()
    await card.getByRole('button', { name: 'Next question' }).click()
    await expect(card.getByRole('group', { name: count(2) })).toBeVisible()

    // Next button unmounts on advance, so focus moves to the new question's legend.
    await expect(card.locator('legend')).toBeFocused()
  })

  test('gets one wrong twice, reads why, and is asked again', async ({ page }) => {
    const card = questions(page)
    await answer(page, 'tables', 'wrong')
    await answer(page, 'tables', 'other wrong')

    // Lock options with `aria-disabled` rather than `disabled` so keyboard focus stays intact.
    await expect(await option(page, 'tables', 'right')).toHaveAttribute('aria-disabled', 'true')
    await card.getByRole('button', { name: 'Ask me again' }).click()

    await expect(card.getByRole('group', { name: count(1) })).toBeVisible()
    await expect(card.getByRole('status')).toBeEmpty()
    await expect(card.locator('[aria-disabled]')).toHaveCount(0)
    await answer(page, 'tables', 'right')
    await card.getByRole('button', { name: 'Next question' }).click()
    await expect(card.getByRole('group', { name: count(2) })).toBeVisible()
  })

  test('misses one of five, and goes through them again at the end', async ({ page }) => {
    const card = questions(page)
    await answer(page, 'tables', 'wrong')

    for (const next of ['Next question', 'Next question', 'Next question', 'Next question', 'See how it went']) {
      await answer(page, 'tables', 'right')
      await card.getByRole('button', { name: next }).click()
    }

    const result = card.getByText('4 of 5 right on the first try')
    await expect(result).toBeFocused()
    await expect(card).toContainText('The one you missed comes back on the practice page tomorrow.')

    await card.getByRole('button', { name: 'Go through them again' }).click()
    await expect(card.getByRole('group', { name: count(1) })).toBeVisible()
    await expect(card.locator('[aria-disabled]')).toHaveCount(0)
  })

  test('follows “Read again” to the section that explains it', async ({ page }) => {
    await answer(page, 'tables', 'wrong')
    await questions(page).getByRole('link', { name: '“Keep only some rows”' }).click()
    await expect(page).toHaveURL('/episodes/tables#keep-only-some-rows')
    const section = page.getByRole('heading', { name: 'Keep only some rows' })
    await expect(section).toBeFocused()
    await expect(section).toBeInViewport()
  })
})

test.describe('on a later visit', () => {
  const { questions: all } = finished('tables')
  const [first, second, ...open5] = Object.keys(all)
  test.use({ saved: { progress: { questions: { [first!]: all[first!]!, [second!]: all[second!]! } } } })

  test('goes on with the first question that is open', async ({ page }) => {
    await open(page, '/episodes/tables')
    expect(open5).toHaveLength(3)
    await expect(questions(page).getByRole('group', { name: count(3) })).toBeVisible()
  })
})

test('gets the questions of the last episode in another order on the next visit', async ({ page }) => {
  // Question order is randomized; stub `Math.random` with distinct values across two visits.
  const visits = [0.001, 0.999]

  await page.addInitScript(() => {
    const visit = Number(sessionStorage.getItem('visit'))
    sessionStorage.setItem('visit', String(visit + 1))
    Math.random = () => [0.001, 0.999][visit]!
  })

  const first: string[] = []

  for (const _ of visits) {
    await page.goto('/episodes/last-tickets')
    await isAlive(page)

    first.push(
      await questions(page)
        .getByRole('group', { name: /^Question 1 of 10 / })
        .innerText(),
    )
  }

  expect(first[0]).not.toBe(first[1])
})
