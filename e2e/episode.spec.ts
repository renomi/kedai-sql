import guide from '@generated/en/guide.json' with { type: 'json' }

import { expect, finished, isAlive, midway, open, test } from './fixtures'
import { answer, drill, questions, stampCard } from './steps'

const FIRST = 'Reading data: your first SELECT'

test('answers all questions, solves all drills, and gets the stamp', async ({ page }) => {
  await open(page, '/episodes/tables')
  const stamp = page.getByRole('button', { name: 'Stamp this episode as done' })
  await expect(page.getByText('Still to do: 5 questions and 3 drills')).toBeVisible()
  await expect(stamp).toHaveAttribute('aria-disabled', 'true')

  for (let left = 5; left > 0; left--) {
    await answer(page, 'tables', 'right')

    await questions(page)
      .getByRole('button', { name: left > 1 ? 'Next question' : 'See how it went' })
      .click()
  }

  await expect(questions(page).getByText('All 5 right on the first try')).toBeFocused()
  for (const id of ['first-filter', 'tables', 'missing-bean']) await drill(page, 'tables', id).solve()

  await expect(page.getByText('You have finished everything in this episode.')).toBeVisible()
  await stamp.click()
  await expect(page.getByRole('button', { name: 'Stamped as done' })).toBeVisible()

  // Screen readers don't announce button label changes automatically, so mirror the state in a status element.
  await expect(page.getByRole('status').filter({ hasText: 'Stamped as done' })).toBeAttached()
  await expect(stampCard(page)).toContainText('1 of 20')

  await page.reload()
  await isAlive(page)
  await expect(page.getByRole('button', { name: 'Stamped as done' })).toBeVisible()
  await expect(stampCard(page)).toContainText('1 of 20')

  await open(page, '/')
  await expect(page.getByRole('link', { name: 'Continue with episode 1' })).toBeVisible()
})

test.describe('with everything done', () => {
  test.use({ saved: { progress: finished('tables') } })

  test('gets the stamp by going on to the next episode', async ({ page }) => {
    await open(page, '/episodes/tables')
    await expect(stampCard(page)).toContainText('0 of 20')
    await page.getByRole('link', { name: /^Next: episode 1/ }).click()
    await expect(page).toHaveURL('/episodes/writes')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await expect(stampCard(page)).toContainText('1 of 20')
    await expect(page.getByRole('main').getByRole('link', { name: `Episode 00, ${FIRST}, done` })).toBeVisible()
  })
})

test.describe('with only the last stamp missing', () => {
  const everything = finished(...guide.episodes.map((episode) => episode.id))

  test.use({
    saved: { progress: { ...everything, stamps: guide.episodes.slice(0, -1).map((episode) => episode.id) } },
  })

  test('fills the stamp card', async ({ page }) => {
    await open(page, '/episodes/last-tickets')
    await expect(page.getByText('Your card is full.')).toBeHidden()
    await page.getByRole('button', { name: 'Stamp this episode as done' }).click()
    await expect(page.getByText('Your card is full. Rafi owes you a coffee.').filter({ visible: true })).toBeVisible()
    await expect(stampCard(page)).toContainText('20 of 20')
    await open(page, '/')
    await expect(page.getByRole('link', { name: 'Practice what you learned' })).toBeVisible()
  })
})

test.describe('with a little left to do', () => {
  const { questions: answered, drills } = finished('tables')
  const { 'tables/units': _q, ...someAnswers } = answered
  const { 'missing-bean': _d, ...someDrills } = drills
  test.use({ saved: { progress: { questions: someAnswers, drills: someDrills } } })

  test('jumps from “Still to do” to what is open, and gets no stamp for going on without it', async ({ page }) => {
    await open(page, '/episodes/tables')
    await page.getByRole('link', { name: '1 drill' }).click()
    await expect(page).toHaveURL('/episodes/tables#drill-missing-bean')
    const { ticket } = drill(page, 'tables', 'missing-bean')
    await expect(ticket).toBeFocused()
    await expect(ticket).toBeInViewport()

    await page.getByRole('link', { name: '1 question' }).click()
    await expect(questions(page)).toBeFocused()
    await expect(questions(page).getByRole('group', { name: /^Question 5 of 5 / })).toBeInViewport()

    await page.getByRole('link', { name: /^Next: episode 1/ }).click()
    await expect(page).toHaveURL('/episodes/writes')
    await expect(stampCard(page)).toContainText('0 of 20')
  })
})

test.describe('in the middle of the year', () => {
  test.use({ saved: midway })

  test('finds everything where it was, and nobody is greeted again', async ({ page }) => {
    await page.addInitScript(() => {
      const seen = new MutationObserver(() => {
        if (document.querySelector('[role=dialog]')) document.documentElement.dataset.greeted = ''
      })

      seen.observe(document, { childList: true, subtree: true })
    })

    await open(page, '/')
    await expect(page.getByRole('link', { name: 'Continue with episode 4' })).toBeVisible()
    await expect(page.getByRole('link', { name: '2 to review today' }).first()).toBeVisible()
    await expect(page.locator('html')).not.toHaveAttribute('data-greeted')

    await open(page, '/episodes/joins')
    await expect(drill(page, 'joins', 'joins').editor).toHaveValue('SELECT name FROM customers;')
    await expect(stampCard(page)).toContainText('2 of 20')
    await open(page, '/episodes/tables')
    await expect(questions(page)).toContainText('All 5 questions answered')
    await expect(drill(page, 'tables', 'tables').ticket.getByText('Solved', { exact: true })).toBeVisible()
  })
})
