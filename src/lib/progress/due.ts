import { useSyncExternalStore } from 'react'

import { useAnswers, useSolvedDrills } from '@/stores/progress'

import { useGuide } from '../content'
import { countWaitingQuestions, dueAt } from './rules'

export const MINUTE = 60_000

/** Subscribers waiting on minute boundaries, sharing a single interval timer active only while subscribed. */
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

const tick = () => listeners.forEach((changed) => changed())

function everyMinute(changed: () => void): () => void {
  if (listeners.size === 0) {
    timer = setInterval(tick, MINUTE)
    // Browsers throttle timers in background tabs, so catch up immediately when the tab becomes visible.
    document.addEventListener('visibilitychange', tick)
  }

  listeners.add(changed)

  return () => {
    listeners.delete(changed)
    if (listeners.size > 0) return

    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
  }
}

const never = () => () => {}

/**
 * Current time floored to the minute, or `null` during prerendering. Ticks every minute so
 * pages left open overnight refresh due reviews. Pass `isWaiting = false` to skip the timer
 * and read the timestamp only on re-renders.
 */
export const useNow = (isWaiting = true): number | null =>
  useSyncExternalStore(
    isWaiting ? everyMinute : never,
    () => Math.floor(Date.now() / MINUTE) * MINUTE,
    () => null,
  )

/** Reference timestamp for review scheduling; skips the minute timer until a drill is solved or a question is missed. */
function useReviewTime(): number | null {
  const questions = useAnswers()
  const drills = useSolvedDrills()

  return useNow(Object.keys(drills).length > 0 || Object.values(questions).some(({ review }) => review))
}

/** Reviews due now; returns empty during prerendering since the current time is unknown. */
export function useDueToday(): ReturnType<typeof dueAt> {
  const { episodes } = useGuide()
  const questions = useAnswers()
  const drills = useSolvedDrills()

  return dueAt(useReviewTime() ?? -Infinity, { questions, drills }, episodes)
}

/** Count of missed questions scheduled for later review (`0` during prerendering). */
export function useWaitingQuestionCount(): number {
  const { episodes } = useGuide()
  const questions = useAnswers()

  return countWaitingQuestions(useReviewTime() ?? Infinity, questions, episodes)
}
