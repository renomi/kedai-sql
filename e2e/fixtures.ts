import { test as base, type ConsoleMessage, expect, type Locator, type Page } from '@playwright/test'

import type { Progress } from '@/stores/progress'
import guide from '@generated/en/guide.json' with { type: 'json' }

export { expect }

/** One page of each kind, plus every episode with block types no other episode uses. */
export const KINDS = [
  '/',
  ...[
    'tables',
    'writes',
    'grouping',
    'search',
    'schema',
    'nulls',
    'locks',
    'jsonb',
    'indexes',
    'explain',
    'last-tickets',
  ].map((id) => `/episodes/${id}`),
  '/cheatsheet',
  '/glossary',
  '/playground',
  '/practice',
  '/practice/questions',
  '/practice/fan-out',
]

export const inIndonesian = (path: string): string => (path === '/' ? '/id' : `/id${path}`)

/** Persisted browser state from earlier visits. */
type Saved = {
  progress?: Partial<Progress>
  /** Unsubmitted SQL drafts keyed by drill ID or `'playground'`. */
  drafts?: Record<string, string>
  settings?: { volume?: number; usualVolume?: number; languageOffered?: boolean }
  theme?: 'light' | 'dark'
}

type Options = {
  /** Defaults to a returning reader who has dismissed the welcome dialog with no other progress; `null` means a first visit. */
  saved: Saved | null
  /** Console errors or warnings expected by the test. */
  expectedProblems: RegExp | null
}

const store = (name: string, state: object) => ({
  name: `kedai-sql:${name}`,
  value: JSON.stringify({ state, version: 1 }),
})

/** Formats a console message, resolving `JSHandle@` args in-page because Firefox logs error objects as `JSHandle@object`. */
async function textOf(message: ConsoleMessage): Promise<string> {
  if (!message.text().includes('JSHandle@')) return message.text()

  const parts = message.args().map((part) => part.evaluate((value) => String(value)))

  // Ignore evaluation errors if the page has already closed.
  return Promise.all(parts).then(
    (texts) => texts.join(' '),
    () => message.text(),
  )
}

/**
 * Shared Playwright `test` fixture. Fails on console errors, hydration warnings, uncaught page errors, or outbound HTTP
 * requests to external origins.
 */
export const test = base.extend<Options>({
  saved: [{}, { option: true }],
  expectedProblems: [null, { option: true }],

  storageState: async ({ saved, baseURL }, provide) => {
    const localStorage = saved
      ? [
          store('progress', { welcomed: true, ...saved.progress }),
          store('settings', { languageOffered: true, ...saved.settings }),
          ...(saved.drafts ? [store('drafts', { drafts: saved.drafts })] : []),
          ...(saved.theme ? [{ name: 'kedai-sql:theme', value: saved.theme }] : []),
        ]
      : []

    await provide({ cookies: [], origins: [{ origin: baseURL!, localStorage }] })
  },

  context: async ({ context, baseURL, expectedProblems }, provide) => {
    const problems: (string | Promise<string>)[] = []

    context.on('console', (message) => {
      // A reload cuts off the script that Playwright itself runs in Firefox workers, and Firefox logs that as an error.
      // It isn't part of the page, so no reader can see it.
      if (message.text().includes('chrome://juggler/') && message.text().includes('NS_BINDING_ABORTED')) return

      const isProblem = message.type() === 'error' || (message.type() === 'warning' && /hydrat/i.test(message.text()))
      const place = `(${message.page()?.url()})`
      if (isProblem) problems.push(textOf(message).then((text) => `${message.type()}: ${text} ${place}`))
    })

    context.on('weberror', (e) => problems.push(`${e.error().stack ?? e.error().message} (${e.page()?.url()})`))

    context.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) problems.push(`asks another website: ${request.url()}`)
    })

    await provide(context)

    expect(
      (await Promise.all(problems)).filter((problem) => !expectedProblems?.test(problem)),
      'The console stays empty, and the page only talks to its own server.',
    ).toEqual([])
  },
})

/** Navigates to `path` and waits until React has hydrated interactive elements. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await isAlive(page)
}

export async function isAlive(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const parts = [...document.querySelectorAll('main :is(h1, button, input, textarea)')]

    return parts.length > 0 && parts.every((node) => Object.keys(node).some((key) => key.startsWith('__reactProps')))
  })
}

/** Waits two animation frames so stored progress, layout sizes, and reactive updates settle. */
export const isSettled = (page: Page): Promise<void> =>
  page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

/**
 * Clicks a top-bar link by coordinates; Playwright's `.click()` scrolls first even though the bar is always in view.
 */
export async function clickInBar(page: Page, name: string): Promise<void> {
  const box = await page.getByRole('banner').getByRole('link', { name }).boundingBox()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
}

/** Extended timeout for a page's first query while Postgres starts up. */
export const FIRST_QUERY = { timeout: 20_000 }

/** Finds a card (example, comparison, drill, or walkthrough) by its exact title. */
export const card = (page: Page, title: string): Locator => page.getByRole('article', { name: title, exact: true })

/**
 * Returns the offset between two locators' top-left corners, invariant to page scroll.
 */
export async function distance(from: Locator, to: Locator): Promise<{ x: number; y: number }> {
  const [a, b] = await Promise.all([from.boundingBox(), to.boundingBox()])

  return { x: b!.x - a!.x, y: b!.y - a!.y }
}

/** Builds completed question and drill progress for `ids` (for use in `saved` fixtures). */
export function finished(...ids: string[]): Pick<Progress, 'questions' | 'drills'> {
  const episodes = guide.episodes.filter((e) => ids.includes(e.id))
  const nextMonth = Date.now() + 30 * 86_400_000

  return {
    questions: Object.fromEntries(
      episodes.flatMap((e) => e.questions.map((question) => [`${e.id}/${question}`, { answered: true }])),
    ),
    drills: Object.fromEntries(episodes.flatMap((e) => e.drills.map((d) => [d.id, { step: 3, due: nextMonth }]))),
  }
}

const early = finished('tables', 'writes', 'grouping')
const yesterday = { step: 0, due: Date.now() - 86_400_000 }

/** Fixture representing a mid-guide reader with populated progress, due reviews, drafts, settings, and dark theme. */
export const midway: Saved = {
  progress: {
    questions: { ...early.questions, 'tables/units': { answered: true, review: yesterday } },
    drills: { ...early.drills, 'first-filter': yesterday },
    stamps: ['tables', 'writes'],
    last: 'joins',
  },
  drafts: { joins: 'SELECT name FROM customers;', playground: 'SELECT bean FROM orders;' },
  settings: { volume: 40, usualVolume: 40 },
  theme: 'dark',
}
