import type { Block, Comparison, Drill, Episode, Example, Question, Walkthrough, Who } from './types.ts'

const trim = (s: string) => s.replace(/^\n+|\s+$/g, '')

/** A text for the reader. A line that starts with `## ` starts a new section, which also appears in “On this page”. */
export function text(md: string): Block[] {
  return trim(md)
    .split(/^(?=## )/m)
    .flatMap((part): Block[] => {
      const heading = /^## (.+)\n?/.exec(part)
      if (!heading) return [{ t: 'prose', md: trim(part) }]

      const title = heading[1]!
      const rest = trim(part.slice(heading[0].length))

      return [{ t: 'heading', id: slug(title), title }, ...(rest ? [{ t: 'prose', md: rest } as const] : [])]
    })
}

export const slug = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[`'’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const message = (who: Who, where: string, md: string): Block => ({ t: 'message', who, where, md: trim(md) })
export const idea = (title: string, md: string): Block => ({ t: 'idea', title, md: trim(md) })
export const debt = (kind: 'planted' | 'paid', md: string): Block => ({ t: 'debt', kind, md: trim(md) })

export const example = (e: Omit<Example, 't'>): Block => ({
  t: 'example',
  ...e,
  presets: e.presets.map((p) => ({ ...p, sql: trim(p.sql) })),
})

export const comparison = (c: Omit<Comparison, 't'>): Block => ({
  t: 'comparison',
  ...c,
  weaker: { ...c.weaker, sql: trim(c.weaker.sql) },
  better: { ...c.better, sql: trim(c.better.sql) },
})

export const walkthrough = (w: Omit<Walkthrough, 't'>): Walkthrough => ({
  t: 'walkthrough',
  ...w,
  steps: w.steps.map((s) => ({ ...s, sql: trim(s.sql) })),
})

export const drill = (d: Omit<Drill, 't'>): Block => ({
  t: 'drill',
  ...d,
  starter: trim(d.starter),
  solution: trim(d.solution),
})

/** The end of every episode: questions about what the reader has read, and then the drills. */
export const checkYourself = (...items: Question[]): Block[] => [
  { t: 'heading', id: 'check-yourself', title: 'Check yourself' },
  { t: 'questions', items },
]

export const yourTurn: Block = { t: 'heading', id: 'your-turn', title: 'Your turn' }
export const docs = (...links: [string, string][]): Block => ({ t: 'docs', links })

export const episode = (e: Omit<Episode, 'blocks'> & { blocks: (Block | Block[])[] }): Episode => ({
  ...e,
  blocks: e.blocks.flat(),
})
