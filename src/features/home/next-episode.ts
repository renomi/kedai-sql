import type { Progress } from '@/stores/progress'
import type { EpisodeSummary } from '@generated'

type Read = Pick<Progress, 'last' | 'stamps'>

/** Returns true if the reader has opened a still-existing episode before (ignoring stale IDs in saved progress). */
export const isReturning = (last: string | null, episodes: EpisodeSummary[]): boolean =>
  episodes.some((e) => e.id === last)

/** Next episode to resume: the last-opened unstamped episode, or the first unstamped one; `undefined` when all episodes have a stamp. */
export function nextEpisode({ last, stamps }: Read, episodes: EpisodeSummary[]): EpisodeSummary | undefined {
  const open = episodes.filter((e) => !stamps.includes(e.id))

  return open.find((e) => e.id === last) ?? open[0]
}
