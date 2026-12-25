import { invariant } from '../assert'

/** Pure spaced-repetition scheduling functions for drills and missed questions (testable without a DOM). */

export type Review = {
  /** Index in `LADDER`. Starts at `0` for missed questions, first-time drill solves, and peeked solutions. */
  step: number
  /** Unix epoch timestamp (ms) when the next review is due. */
  due: number
}

export const DAY = 86_400_000

/** Interval ladder in days; each passed review advances one step. */
const LADDER = [1, 3, 7, 21, 60] as const

function at(step: number, now: number): Review {
  const days = invariant(LADDER[step], `There is no step ${step} in the ladder.`)

  return { step, due: now + days * DAY }
}

export const startOver = (now: number): Review => at(0, now)

/**
 * Advances the review schedule after a correct answer. Answers submitted before `due` leave
 * the schedule unchanged so immediate retries don't inflate the interval.
 */
export function passed(before: Review | undefined, now: number): Review {
  if (before && before.due > now) return before

  return at(Math.min((before?.step ?? -1) + 1, LADDER.length - 1), now)
}

/** Whole days remaining until a review (`0` means due today). */
export const daysUntil = (review: Review, now: number): number => Math.max(0, Math.ceil((review.due - now) / DAY))
