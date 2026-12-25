import type { EpisodeSummary } from '@generated'

import type { Review } from './schedule'

/** Pure functions that compute open items and due reviews from saved progress (testable without a DOM). */

/** Answered or missed questions keyed by `episode/question`; `review` is present only if missed at least once. */
export type Answers = Record<string, { answered: boolean; review?: Review }>

/** Solved drills keyed by drill ID, mapped to their next review schedule. */
export type SolvedDrills = Record<string, Review>

type Done = {
  questions: Answers
  drills: SolvedDrills
}

export const keyOf = (episode: string, question: string): string => `${episode}/${question}`

export const isAnswered = (questions: Answers, key: string): boolean => questions[key]?.answered ?? false
export const wasMissed = (questions: Answers, key: string): boolean => questions[key]?.review !== undefined

/** IDs of remaining questions and drills needed for an episode to earn its stamp. */
export const openIn = (
  { questions, drills }: Done,
  episode: EpisodeSummary,
): { questions: string[]; drills: string[] } => ({
  questions: episode.questions.filter((id) => !isAnswered(questions, keyOf(episode.id, id))),
  drills: episode.drills.flatMap(({ id }) => (id in drills ? [] : [id])),
})

const byDate = (a: { due: number }, b: { due: number }) => a.due - b.due

/**
 * Reviews due at `now`, sorted most-overdue first. Filters against `episodes` so items removed
 * from the guide are ignored.
 */
export function dueAt(
  now: number,
  done: Done,
  episodes: EpisodeSummary[],
): { questions: { episode: string; question: string }[]; drills: string[] } {
  const questions = episodes.flatMap((e) =>
    e.questions.flatMap((question) => {
      const { answered, review } = done.questions[keyOf(e.id, question)] ?? {}

      return answered && review && review.due <= now ? [{ episode: e.id, question, due: review.due }] : []
    }),
  )

  const drills = episodes.flatMap((e) =>
    e.drills.flatMap(({ id }) => {
      const review = done.drills[id]

      return review && review.due <= now ? [{ id, due: review.due }] : []
    }),
  )

  return {
    questions: questions.toSorted(byDate).map(({ episode, question }) => ({ episode, question })),
    drills: drills.toSorted(byDate).map((d) => d.id),
  }
}

/** Count of missed questions scheduled after `now`, ignoring questions no longer in `episodes`. */
export const countWaitingQuestions = (now: number, questions: Answers, episodes: EpisodeSummary[]): number =>
  episodes.flatMap((e) =>
    e.questions.filter((id) => {
      const { answered, review } = questions[keyOf(e.id, id)] ?? {}

      return answered && review && review.due > now
    }),
  ).length
