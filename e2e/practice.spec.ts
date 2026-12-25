import type { FileChooser, Page } from '@playwright/test'

import { expect, finished, isAlive, midway, open, test } from './fixtures'
import { answer, drill, questions, stampCard } from './steps'

const DAY = 86_400_000

async function pickBackup(page: Page, file: Parameters<FileChooser['setFiles']>[0]): Promise<void> {
  const choosing = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Restore a backup' }).click()
  await (await choosing).setFiles(file)
}

test('misses a question, and repeats it on the practice page the next day', async ({ page }) => {
  await open(page, '/episodes/tables')
  await answer(page, 'tables', 'wrong')
  await answer(page, 'tables', 'right')
  await open(page, '/practice')
  await expect(page.getByText('1 question you missed comes back later.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Review 1 question' })).toBeHidden()

  await page.clock.setSystemTime(Date.now() + DAY + 60_000)
  await page.reload()
  await isAlive(page)
  await expect(page.getByRole('banner').getByRole('link', { name: 'Practice' })).toContainText('1 to review today')
  await page.getByRole('link', { name: 'Review 1 question' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Questions you missed' })).toBeFocused()
  await expect(questions(page).getByRole('group', { name: /^Question 1 of 1, from episode 0 / })).toBeVisible()
  await answer(page, 'tables', 'right')
  await questions(page).getByRole('button', { name: 'See how it went' }).click()
  await expect(questions(page)).toContainText('It comes back after a longer break.')
  await expect(page.getByText('Nothing else is due today.')).toBeVisible()
})

test('a page that stays open overnight says in the morning what there is to review', async ({ page }) => {
  await page.clock.install()
  await open(page, '/episodes/tables')
  const link = page.getByRole('banner').getByRole('link', { name: 'Practice' })
  await answer(page, 'tables', 'wrong')
  await answer(page, 'tables', 'right')
  await expect(link).not.toContainText('to review today')
  await page.clock.fastForward(DAY + 60_000)
  await expect(link).toContainText('1 to review today')
})

test.describe('with something to review', () => {
  test.use({
    saved: {
      progress: {
        drills: {
          ...finished('tables').drills,
          'first-filter': { step: 0, due: Date.now() - DAY },
          tables: { step: 1, due: Date.now() - 2 * DAY },
        },
      },
      drafts: { 'first-filter': 'SELECT last_week;' },
    },
  })

  test('repeats the drills that are due, the longest overdue first, and each from the start', async ({ page }) => {
    await open(page, '/practice')
    await expect(page.getByText('You have solved 3 of 41.')).toBeVisible()
    await expect(page.getByRole('link', { name: /Less than Rp.90\.000 Due today/ })).toBeVisible()
    await page.getByRole('link', { name: 'Review 2 drills' }).click()

    const first = drill(page, 'tables', 'tables')
    await expect(page).toHaveURL('/practice/tables')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
    await first.solve()
    await expect(first.outcome).toContainText('It comes back on the practice page in 7 days.')

    await page.getByRole('link', { name: 'Next review' }).click()
    await expect(page).toHaveURL('/practice/first-filter')
    const second = drill(page, 'tables', 'first-filter')
    await expect(second.editor).toHaveValue(second.starter)
    await expect(second.ticket.getByText('Solved', { exact: true })).toBeHidden()
    await second.solve()
    await expect(second.outcome).toContainText('It comes back on the practice page in 3 days.')
    await expect(page.getByText('Nothing else is due today.')).toBeVisible()

    await page.getByRole('link', { name: 'All practice' }).click()
    await expect(page.getByRole('link', { name: /Less than Rp.90\.000 Back in 3 days/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /^Review/ })).toBeHidden()
  })
})

test('opens the questions without having missed one', async ({ page }) => {
  await open(page, '/practice/questions')
  await expect(page.getByText('No questions are due today.')).toBeVisible()
})

test.describe('in the middle of the year', () => {
  test.use({ saved: midway })

  test('goes on from the questions to the drills that are due', async ({ page }) => {
    await open(page, '/practice')

    // Show a loading indicator while the question chunk loads over a slow connection.
    const enough = Promise.withResolvers<void>()

    await page.route('**/assets/tables-*.js', async (route) => {
      await enough.promise
      await route.continue()
    })

    await page.getByRole('link', { name: 'Review 1 question' }).click()
    await expect(page.getByText('Loading the questions…')).toBeVisible()
    enough.resolve()
    await answer(page, 'tables', 'right')
    await questions(page).getByRole('button', { name: 'See how it went' }).click()
    await page.getByRole('link', { name: '1 drill to review' }).click()
    await expect(page).toHaveURL('/practice/first-filter')
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  })

  test('thinks twice before deleting the progress, and then starts as somebody new', async ({ page }) => {
    await open(page, '/practice')
    const button = page.getByRole('button', { name: 'Delete my progress' })
    const solved = page.getByText(/^You have solved \d+ of 41/)
    await expect(solved).toBeVisible()
    await button.click()
    const dialog = page.getByRole('dialog', { name: 'Delete all of it?' })

    // Initial focus lands on "Keep it" so an accidental Enter doesn't delete progress.
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(button).toBeFocused()
    await expect(solved).toBeVisible()

    await button.click()
    await dialog.getByRole('button', { name: 'Delete my progress' }).click()
    await expect(page.getByText('Your progress has been deleted.')).toBeVisible()
    await expect(page.getByText('You have not solved a drill yet.')).toBeVisible()

    await open(page, '/')
    await expect(page.getByRole('dialog', { name: 'A database guide for frontend developers' })).toBeVisible()
    await open(page, '/playground')
    await expect(page.getByRole('textbox', { name: 'SQL' })).toHaveValue(/^-- Your own copy of the Kedai data/)
  })

  test('downloads a backup, loses everything, and gets it back', async ({ page }) => {
    await open(page, '/practice')
    const solved = page.getByText(/^You have solved \d+ of 41/)
    const before = await solved.innerText()
    const downloading = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download a backup' }).click()
    const download = await downloading
    const backup = test.info().outputPath(download.suggestedFilename())
    await download.saveAs(backup)

    await page.getByRole('button', { name: 'Delete my progress' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Delete my progress' }).click()
    const nothing = page.getByText('You have not solved a drill yet.')
    await expect(nothing).toBeVisible()

    // Initial focus lands on "Keep it" so an accidental Enter doesn't overwrite progress.
    await pickBackup(page, backup)
    const dialog = page.getByRole('dialog', { name: 'Replace your progress?' })
    await expect(dialog.getByRole('button', { name: 'Keep it' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()
    await expect(page.getByRole('button', { name: 'Restore a backup' })).toBeFocused()
    await expect(nothing).toBeVisible()

    await pickBackup(page, backup)
    await dialog.getByRole('button', { name: 'Replace my progress' }).click()
    await expect(page.getByText('Your progress has been restored.')).toBeVisible()
    await expect(page.getByText('Your progress has been deleted.')).toBeHidden()

    // Clear any prior import error banner when opening the file chooser again.
    await pickBackup(page, { name: 'photo.json', mimeType: 'application/json', buffer: Buffer.from('[]') })
    const unreadable = page.getByText('This file is not a backup from this page.')
    await expect(unreadable).toBeVisible()
    const choosing = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Restore a backup' }).click()
    await choosing
    await expect(unreadable).toBeHidden()
    await expect(page.getByText('Your progress has been restored.')).toBeHidden()

    await page.reload()
    await isAlive(page)
    await expect(solved).toHaveText(before)
    await expect(page.getByRole('link', { name: 'Review 1 question' })).toBeVisible()

    await open(page, '/episodes/joins')
    await expect(stampCard(page)).toContainText('2 of 20')
    await expect(drill(page, 'joins', 'joins').editor).toHaveValue('SELECT name FROM customers;')
  })

  test('hears that a backup is not saved when the storage of the browser is full', async ({ page }) => {
    await open(page, '/practice')

    // Exhaust remaining localStorage quota with decreasing chunk sizes.
    await page.evaluate(() => {
      let filler = ''

      for (let size = 2 ** 23; size >= 1; size /= 2) {
        const more = filler + 'x'.repeat(size)

        try {
          localStorage.setItem('filler', more)
          filler = more
        } catch {
          // Quota exceeded for this chunk size; try a smaller one.
        }
      }
    })

    const backup = {
      app: 'kedai-sql',
      version: 1,
      exportedAt: '2027-01-01T09:00:00.000Z',
      progress: {},
      drafts: { joins: `SELECT '${'long '.repeat(2000)}';` },
    }

    const file = { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) }
    const replace = page.getByRole('dialog').getByRole('button', { name: 'Replace my progress' })
    await pickBackup(page, file)
    await replace.click()
    await expect(page.getByText(/the browser could not save all of it/)).toBeVisible()
    await expect(page.getByText('Your progress has been restored.')).toBeHidden()

    // Re-importing the same backup succeeds once quota is freed.
    await page.evaluate(() => localStorage.removeItem('filler'))
    await pickBackup(page, file)
    await replace.click()
    await expect(page.getByText('Your progress has been restored.')).toBeVisible()
  })

  test('picks files that are not a complete backup, and keeps the progress', async ({ page }) => {
    await open(page, '/practice')
    const solved = page.getByText(/^You have solved \d+ of 41/)
    const before = await solved.innerText()

    const backup = {
      app: 'kedai-sql',
      version: 1,
      exportedAt: '2027-01-01T09:00:00.000Z',
      progress: {},
      drafts: {},
    }

    for (const text of [
      'SELECT 1;',
      '[]',
      JSON.stringify({ ...backup, app: 'something-else' }),
      JSON.stringify({ ...backup, version: 2 }),
      JSON.stringify({ ...backup, progress: undefined }),
      JSON.stringify({ ...backup, drafts: undefined }),
    ]) {
      await pickBackup(page, { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) })
      await expect(page.getByText('This file is not a backup from this page.')).toBeVisible()
      await expect(page.getByRole('dialog')).toBeHidden()
    }

    await page.reload()
    await isAlive(page)
    await expect(solved).toHaveText(before)
  })
})
