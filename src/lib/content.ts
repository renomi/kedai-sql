import { getRouteApi } from '@tanstack/react-router'

import { getLocale } from '@/i18n/paraglide/runtime'
import type { CheatSheet, Episode, EpisodeSummary, Glossary, Guide, Home, PartId, Playground } from '@generated'

/** Generated JSON chunks from `scripts/content.ts`, split per file so pages only load what they render. */
const files = import.meta.glob('../../generated/{en,id}/**/*.json', { import: 'default' })

async function read<T>(name: string): Promise<T | undefined> {
  return (await files[`../../generated/${getLocale()}/${name}.json`]?.()) as T | undefined
}

async function need<T>(name: string): Promise<T> {
  const found = await read<T>(name)
  if (!found) throw new Error(`generated/${getLocale()}/${name}.json is missing. Run \`bun run content\`.`)

  return found
}

export const loadGuide = (): Promise<Guide> => need('guide')
export const loadHome = (): Promise<Home> => need('home')
export const loadCheatSheet = (): Promise<CheatSheet> => need('cheatsheet')
export const loadGlossary = (): Promise<Glossary> => need('glossary')

/** Returns `undefined` when no episode matches `id`. */
export const loadEpisode = (id: string): Promise<Episode | undefined> => read(`episodes/${id}`)

export const loadPlayground = async (): Promise<Playground> =>
  (await import('@generated/playground.json')).default as Playground

const root = getRouteApi('__root__')

/** Episode titles, parts, and IDs in the active locale. */
export const useGuide = (): Guide => root.useLoaderData()

export const partOf = (guide: Guide, episode: string | undefined): PartId | undefined =>
  guide.episodes.find((e) => e.id === episode)?.part

export function findEpisode(guide: Guide, id: string): EpisodeSummary {
  const found = guide.episodes.find((e) => e.id === id)
  if (!found) throw new Error(`There is no episode “${id}”.`)

  return found
}

export function findPart(guide: Pick<Guide, 'parts'>, id: PartId): Guide['parts'][number] {
  const found = guide.parts.find((p) => p.id === id)
  if (!found) throw new Error(`There is no part “${id}”.`)

  return found
}

/** Zero-pads episode numbers to two digits (`7` -> `07`). */
export const pad = (n: number): string => String(n).padStart(2, '0')
