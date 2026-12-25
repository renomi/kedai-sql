import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { type Answers, isAnswered, openIn, type SolvedDrills } from '@/lib/progress/rules'
import { daysUntil, passed, type Review, startOver } from '@/lib/progress/schedule'
import type { EpisodeSummary } from '@generated'

import { devtools, devtoolsOptions } from './devtools'
import { entriesThat, isRecord, type Saved, storage } from './storage'

export type Progress = {
  /** IDs of stamped episodes. */
  stamps: string[]
  drills: SolvedDrills
  questions: Answers
  /** ID of the most recently opened episode. */
  last: string | null
  /** Whether the reader has dismissed the welcome dialog. */
  welcomed: boolean
}

type Actions = {
  visit: (episode: string) => void
  closeWelcome: () => void
  /** Records a drill solve and returns days until the next review (`hasPeeked` means the solution was open). */
  solve: (drill: string, hasPeeked: boolean, now?: number) => number
  miss: (key: string, now?: number) => void
  answer: (key: string, now?: number) => void
  /** Stamps an episode if all its questions and drills are complete; returns whether the stamp is new. */
  stamp: (episode: EpisodeSummary) => boolean
  replaceProgress: (progress: Progress) => void
  forgetProgress: () => void
}

/**
 * Steps above `LADDER` length are valid (`passed` clamps to the last step),
 * but negative or fractional steps would produce an invalid review date and get dropped.
 */
const isReview = (value: unknown): value is Review =>
  isRecord(value) && Number.isInteger(value.step) && Number(value.step) >= 0 && Number.isFinite(value.due)

const isAnswer = (value: unknown): value is Answers[string] =>
  isRecord(value) && typeof value.answered === 'boolean' && (value.review === undefined || isReview(value.review))

/** Sanitizes persisted progress, replacing corrupted fields with empty defaults. */
export const cleanProgress = ({ stamps, drills, questions, last, welcomed }: Saved): Progress => ({
  stamps: Array.isArray(stamps) ? stamps.filter((id) => typeof id === 'string') : [],
  drills: entriesThat(isReview, drills),
  questions: entriesThat(isAnswer, questions),
  last: typeof last === 'string' ? last : null,
  welcomed: welcomed === true,
})

const EMPTY = cleanProgress({})
const disk = storage(cleanProgress)

/**
 * Reader stamps, answers, and review schedules. Starts empty on initial render to match
 * prerendered HTML before `StoresFromDisk` rehydrates from disk; check `useIsProgressLoaded`
 * before acting on missing progress.
 *
 * Kept unexported so components subscribe only via granular selector hooks below; use the
 * non-hook exports for imperative or one-shot reads.
 */
const useProgressStore = create<Progress & { actions: Actions }>()(
  devtools(
    persist(
      (set, get) => ({
        ...EMPTY,
        actions: {
          visit: (episode) => {
            if (get().last !== episode) set({ last: episode }, undefined, 'visit')
          },
          closeWelcome: () => set({ welcomed: true }, undefined, 'closeWelcome'),
          solve: (drill, hasPeeked, now = Date.now()) => {
            const review = hasPeeked ? startOver(now) : passed(get().drills[drill], now)
            set(({ drills }) => ({ drills: { ...drills, [drill]: review } }), undefined, 'solve')

            return daysUntil(review, now)
          },
          // Persist misses immediately so refreshing or leaving to look up the answer doesn't reset to a first attempt.
          miss: (key, now = Date.now()) =>
            set(
              ({ questions }) => ({
                questions: { ...questions, [key]: { answered: isAnswered(questions, key), review: startOver(now) } },
              }),
              undefined,
              'miss',
            ),
          // First-try answers need no review; previously missed questions enter the review schedule like drills.
          answer: (key, now = Date.now()) =>
            set(
              ({ questions }) => {
                const review = questions[key]?.review

                return {
                  questions: {
                    ...questions,
                    [key]: { answered: true, ...(review && { review: passed(review, now) }) },
                  },
                }
              },
              undefined,
              'answer',
            ),
          // Stamps are permanent even if new questions are added to the episode later.
          stamp: (episode) => {
            const { questions, drills } = openIn(get(), episode)
            if (get().stamps.includes(episode.id) || questions.length + drills.length > 0) return false

            set(({ stamps }) => ({ stamps: [...stamps, episode.id] }), undefined, 'stamp')

            return true
          },
          replaceProgress: (progress) => set(progress, undefined, 'replaceProgress'),
          forgetProgress: () => set(EMPTY, undefined, 'forgetProgress'),
        },
      }),
      {
        name: 'kedai-sql:progress',
        version: 1,
        storage: disk,
        partialize: ({ actions: _, ...progress }) => progress,
        skipHydration: true,
      },
    ),
    devtoolsOptions('progress'),
  ),
)

/** Imperative snapshot of current progress; does not subscribe the caller to updates. */
export function getProgressSnapshot(): Progress {
  const { actions: _, ...progress } = useProgressStore.getState()

  return progress
}

export const progressActions = useProgressStore.getState().actions
export const progressPersistence = useProgressStore.persist
export const saveProgress = disk.save

export const useStamps = () => useProgressStore((s) => s.stamps)
export const useHasStamp = (episode: string) => useProgressStore((s) => s.stamps.includes(episode))

/** Count of stamped episodes among `episodes`. */
export const useStampCount = (episodes: readonly string[]) =>
  useProgressStore((s) => episodes.filter((id) => s.stamps.includes(id)).length)

export const useSolvedDrills = () => useProgressStore((s) => s.drills)

/** Count of solved drills among `drills`. */
export const useSolvedDrillCount = (drills: readonly string[]) =>
  useProgressStore((s) => drills.filter((id) => id in s.drills).length)

/** Returns `undefined` if the drill has never been solved. */
export const useDrillReview = (drill: string) => useProgressStore((s) => s.drills[drill])
export const useAnswers = () => useProgressStore((s) => s.questions)
export const useLastEpisode = () => useProgressStore((s) => s.last)
export const useIsWelcomed = () => useProgressStore((s) => s.welcomed)

/** Stable action references; calling this hook never triggers re-renders. */
export const useProgressActions = () => useProgressStore((s) => s.actions)
