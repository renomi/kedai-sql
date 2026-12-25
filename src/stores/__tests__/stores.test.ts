import { beforeEach, expect, test, vi } from 'vitest'

import { countWaitingQuestions, dueAt, isAnswered, keyOf, wasMissed } from '@/lib/progress/rules'
import { DAY } from '@/lib/progress/schedule'
import type { Guide } from '@generated'
import guide from '@generated/en/guide.json' with { type: 'json' }

const { episodes } = guide as unknown as Guide
const joins = episodes.find((e) => e.id === 'joins')!
const PROGRESS = 'kedai-sql:progress'
const start = Date.UTC(2027, 0, 1)

let disk: Record<string, string>

beforeEach(() => {
  disk = {}

  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk[k] ?? null,
    setItem: (k: string, v: string) => void (disk[k] = v),
    removeItem: (k: string) => void delete disk[k],
  })
})

/** Imports fresh store modules and rehydrates them as on a cold page load. */
async function open() {
  vi.resetModules()
  const { getProgressSnapshot, progressActions, progressPersistence } = await import('../progress')
  const { draftActions, draftsPersistence, getDraftsSnapshot } = await import('../drafts')
  await progressPersistence.rehydrate()
  await draftsPersistence.rehydrate()
  const due = (now: number) => dueAt(now, getProgressSnapshot(), episodes)
  const waiting = (now: number) => countWaitingQuestions(now, getProgressSnapshot().questions, episodes)

  return {
    ...progressActions,
    ...draftActions,
    hasLoaded: progressPersistence.hasHydrated,
    state: getProgressSnapshot,
    drafts: getDraftsSnapshot,
    due,
    waiting,
  }
}

test.each(['{oops', '{"state":null}'])('a damaged save does not break the page: %s', async (saved) => {
  disk[PROGRESS] = saved
  const s = await open()
  expect(s.hasLoaded()).toBe(true)
  expect(s.due(start)).toEqual({ questions: [], drills: [] })
})

test('a damaged field is left out, and the rest is kept', async () => {
  const state = { stamps: null, drills: [], questions: 'none', last: 'joins', welcomed: true }
  disk[PROGRESS] = JSON.stringify({ state, version: 1 })
  disk['kedai-sql:drafts'] = JSON.stringify({ state: { drafts: null }, version: 1 })
  const s = await open()
  expect(s.state()).toMatchObject({ stamps: [], drills: {}, questions: {}, last: 'joins', welcomed: true })
  expect(s.drafts()).toEqual({})
})

test('a damaged entry is left out, and the others are kept', async () => {
  const good = { step: 1, due: start }

  const state = {
    stamps: ['tables', 5, null],
    drills: { tables: good, joins: { step: -5, due: start }, nulls: { step: 0.5, due: start }, locks: { step: 1 } },
    questions: { 'joins/a': { answered: true, review: good }, 'joins/b': { answered: 'yes' }, 'joins/c': null },
  }

  disk[PROGRESS] = JSON.stringify({ state, version: 1 })
  disk['kedai-sql:drafts'] = JSON.stringify({ state: { drafts: { joins: 'SELECT 1', nulls: 5 } }, version: 1 })
  const s = await open()

  expect(s.state()).toMatchObject({ stamps: ['tables'] })
  expect(s.state().drills).toEqual({ tables: good })
  expect(s.state().questions).toEqual({ 'joins/a': { answered: true, review: good } })
  expect(s.drafts()).toEqual({ joins: 'SELECT 1' })
})

test('nothing is written before the saved progress has been read', async () => {
  disk[PROGRESS] = JSON.stringify({ state: { stamps: ['joins'] }, version: 1 })
  vi.resetModules()
  const { getProgressSnapshot, progressActions, progressPersistence } = await import('../progress')
  progressActions.visit('nulls')
  expect(disk[PROGRESS]).toContain('joins')
  await progressPersistence.rehydrate()
  expect(getProgressSnapshot().stamps).toEqual(['joins'])
})

test('reviews move up the ladder, and only when they are due', async () => {
  const s = await open()
  let now = start
  expect(s.solve('joins', false, now)).toBe(1)
  expect(s.solve('joins', false, now + 60_000), 'an early repeat keeps its place').toBe(1)

  for (const days of [3, 7, 21, 60, 60]) {
    now += 61 * DAY
    expect(s.due(now).drills).toEqual(['joins'])
    expect(s.solve('joins', false, now)).toBe(days)
  }

  expect(s.solve('joins', true, now), 'looking at the solution starts over').toBe(1)
  expect((await open()).state().drills).toHaveProperty('joins')
})

test('only a question that was missed comes back, and it climbs the ladder', async () => {
  const s = await open()
  const [a, b] = joins.questions as [string, string]
  const key = keyOf('joins', b)
  const asked = [{ episode: 'joins', question: b }]
  let now = start
  s.answer(keyOf('joins', a), now)
  s.miss(key, now)
  expect(isAnswered(s.state().questions, key), 'a wrong answer does not finish a question').toBe(false)
  expect(s.due(now + 2 * DAY).questions, 'the episode asks it again, so practice does not').toEqual([])
  s.answer(key, now + 60_000)
  expect(isAnswered(s.state().questions, key) && wasMissed(s.state().questions, key)).toBe(true)
  expect(wasMissed(s.state().questions, keyOf('joins', a))).toBe(false)
  expect(s.due(now + 60_000).questions).toEqual([])
  now += DAY
  expect((await open()).due(now).questions).toEqual(asked)
  s.answer(key, now)
  expect(s.due(now + 2 * DAY).questions).toEqual([])
  now += 3 * DAY
  expect(s.due(now).questions).toEqual(asked)
  s.miss(key, now)
  s.answer(key, now)
  expect(s.due(now + DAY).questions, 'missing it again starts over').toEqual(asked)
})

test('only a missed question that comes back later is counted as waiting', async () => {
  const s = await open()
  const [right, unfinished, missed] = joins.questions as [string, string, string]
  s.answer(keyOf('joins', right), start)
  expect(s.waiting(start), 'it was right on the first try, so it never comes back').toBe(0)
  s.miss(keyOf('joins', unfinished), start)
  expect(s.waiting(start), 'the episode asks it again, so practice does not').toBe(0)
  s.miss(keyOf('joins', 'removed'), start)
  s.answer(keyOf('joins', 'removed'), start)
  expect(s.waiting(start), 'the guide no longer has this question').toBe(0)
  s.miss(keyOf('joins', missed), start)
  s.answer(keyOf('joins', missed), start)
  expect(s.waiting(start)).toBe(1)
  expect(s.waiting(start + DAY), 'it is due now, so it no longer waits').toBe(0)
})

test('typing is saved after a short pause, and undone changes are not kept', async () => {
  vi.useFakeTimers()

  try {
    const s = await open()
    s.typeInDrill('joins', 'SELECT 1', 'SELECT')
    expect(disk['kedai-sql:drafts']).toBeUndefined()
    vi.advanceTimersByTime(1000)
    expect(disk['kedai-sql:drafts']).toContain('SELECT 1')
    s.typeInDrill('joins', 'SELECT', 'SELECT')
    expect(s.drafts()).toEqual({})
  } finally {
    vi.useRealTimers()
  }
})

test('a draft that did not fit on the disk survives a change in another tab', async () => {
  vi.useFakeTimers()

  try {
    const s = await open()
    const { draftsPersistence } = await import('../drafts')

    const full = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
    })

    s.typeInDrill('joins', 'SELECT mine', 'SELECT')
    vi.advanceTimersByTime(1000)
    full.mockRestore()

    disk['kedai-sql:drafts'] = JSON.stringify({ state: { drafts: { nulls: 'SELECT theirs' } }, version: 1 })
    await draftsPersistence.rehydrate()
    expect(s.drafts()).toEqual({ joins: 'SELECT mine', nulls: 'SELECT theirs' })

    s.typeInDrill('locks', 'SELECT more', 'SELECT')
    vi.advanceTimersByTime(1000)
    expect((await open()).drafts()).toEqual({ joins: 'SELECT mine', nulls: 'SELECT theirs', locks: 'SELECT more' })
  } finally {
    vi.useRealTimers()
  }
})
