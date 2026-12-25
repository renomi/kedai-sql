import { type RefObject, useEffect, useRef } from 'react'

import { useProgressActions, useStampCount } from '@/stores/progress'
import { useLastStamped, useUiActions } from '@/stores/ui'
import type { EpisodeSummary } from '@generated'

import { useGuide } from '../content'
import { cue, slam } from '../sound'

/** Returns a callback that stamps an episode once all items are complete, returning whether the stamp is new. */
export function useStampNow(): (episode: EpisodeSummary) => boolean {
  const { episodes } = useGuide()
  const { stamp } = useProgressActions()
  const { markStamped } = useUiActions()
  const before = useStampCount(episodes.map((e) => e.id))

  return (episode) => {
    const isNew = stamp(episode)
    if (!isNew) return false

    // Completing the last stamp on the card also rings the bell.
    cue(before + 1 === episodes.length ? 'solved' : 'stamp')
    markStamped(episode.id)

    return true
  }
}

/**
 * Ref for an episode's stamp (on the button, stamp card, and episode list) that runs the slam
 * animation when newly stamped. Attach in a component mounted before stamping so pre-existing
 * stamps don't animate on initial render.
 */
export function useStampRef(episode: string): RefObject<HTMLSpanElement | null> {
  const stamp = useRef<HTMLSpanElement>(null)
  const lastStamped = useLastStamped()
  const seen = useRef(lastStamped)

  useEffect(() => {
    if (lastStamped === seen.current) return

    seen.current = lastStamped
    if (lastStamped?.episode === episode) slam(stamp.current)
  }, [lastStamped, episode])

  return stamp
}
