import { readFileSync } from 'node:fs'

import type { Locator, Page } from '@playwright/test'

import { type Block, type Episode, plain, type Rich } from '@generated'

import { expect, FIRST_QUERY } from './fixtures'

/**
 * Shared test steps that resolve answers from generated episode content so copy changes don't break tests.
 */

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const named = (text: Rich) => oneLine(plain(text))

const blocksOf = (episode: string): Block[] =>
  (JSON.parse(readFileSync(new URL(`../generated/en/episodes/${episode}.json`, import.meta.url), 'utf8')) as Episode)
    .blocks

export const questions = (page: Page): Locator => page.getByRole('region', { name: 'Questions', exact: true })

/** Matches the displayed question against the episode's generated blocks. */
async function asked(page: Page, episode: string) {
  const text = oneLine(await questions(page).getByRole('group').innerText())
  const items = blocksOf(episode).flatMap((block) => (block.t === 'questions' ? block.items : []))

  return items.find((question) => text.includes(named(question.text)))!
}

/** Returns the button locator for the right answer or one of the wrong options. */
export async function option(page: Page, episode: string, which: 'right' | 'wrong' | 'other wrong'): Promise<Locator> {
  const { options } = await asked(page, episode)
  const { text } = options.filter(({ ok }) => ok === (which === 'right'))[which === 'other wrong' ? 1 : 0]!

  return questions(page).getByRole('button', { name: named(text), exact: true })
}

/** Selects an option and waits for the corresponding status feedback. */
export async function answer(page: Page, episode: string, which: 'right' | 'wrong' | 'other wrong'): Promise<void> {
  await (await option(page, episode, which)).click()
  const reply = { right: 'Right.', wrong: 'Not quite.', 'other wrong': 'Not that one either.' }[which]
  await expect(questions(page).getByRole('status')).toContainText(reply)
}

/** Returns locators, helpers, and generated metadata for a drill card. */
export function drill(page: Page, episode: string, id: string) {
  const block = blocksOf(episode).find((b) => b.t === 'drill' && b.id === id) as Extract<Block, { t: 'drill' }>
  const ticket = page.getByRole('article', { name: `Drill ${named(block.title)}`, exact: true })
  const editor = ticket.getByRole('textbox')

  return {
    ...block,
    ticket,
    editor,
    /** Drill outcome status region (filters out empty status nodes such as the copy button's). */
    outcome: ticket.getByRole('status').filter({ hasText: /\w/ }),
    check: async (sql: string) => {
      await editor.fill(sql)
      await ticket.getByRole('button', { name: 'Check' }).click()
    },
    solve: async () => {
      await editor.fill(block.spec.solution)
      await ticket.getByRole('button', { name: 'Check' }).click()
      await expect(ticket.getByText('Correct, on both datasets.')).toBeVisible(FIRST_QUERY)
    },
  }
}

export const stampCard = (page: Page): Locator => page.getByText('Stamp card').filter({ visible: true })
