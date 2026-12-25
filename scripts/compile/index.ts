import { slug } from '#content/blocks.ts'
import { cheatsheet, recipes } from '#content/cheatsheet/cheatsheet.ts'
import { episodes } from '#content/episodes/index.ts'
import { glossary } from '#content/glossary/glossary.ts'
import { ORDERS, receiptSql } from '#content/home/receipt.ts'
import { homeWalkthrough } from '#content/home/walkthrough.ts'
import type { References } from '#content/markup/markup.ts'
import { playgroundSql } from '#content/playground/playground.ts'
import { parts } from '#content/story/parts.ts'
import { people } from '#content/story/people.ts'
import type * as source from '#content/types.ts'
import traces from '#database/lock-traces.json' with { type: 'json' }

import type { Recordings } from '../record.ts'
import { compileEpisode, folderOf, recordingOf, summary, walkthrough } from './episode.ts'
import { Translator } from './translate.ts'
import type { CheatSheet, Episode, Glossary, Guide, Home, Locale, PageAddress, Playground, Term } from './types.ts'

export const locales: Locale[] = ['en', 'id']

const numbers = new Map(episodes.map((e) => [e.id, e.n]))

const termIds = new Map(glossary.map(({ name }) => [name.toLowerCase(), slug(name)]))

export const references: References = {
  term: (name) => termIds.get(name.toLowerCase()),
  episode: (id) => numbers.get(id),
}

const episodeRef = (id: string) => {
  const n = numbers.get(id)
  if (n === undefined) throw new Error(`Unknown episode: ${id}`)

  return { id, n }
}

export type Compiled = {
  guide: Guide
  episodes: Record<string, Episode>
  home: Home
  cheatsheet: CheatSheet
  glossary: Glossary
}

/** Compiles all guide, episode, cheatsheet, and glossary data for a single locale. */
export function compile(locale: Locale, recordings: Recordings): { output: Compiled; translators: Translator[] } {
  const translators: Translator[] = []

  const translator = (file: string) => {
    const t = new Translator(file, locale, references)
    translators.push(t)

    return t
  }

  const words = translator('content/glossary')

  const terms: Term[] = glossary
    .map((g) => ({
      id: slug(g.name),
      name: g.name,
      text: words.line(g.def, `glossary: ${g.name}`),
      episode: episodeRef(g.ep),
    }))
    .toSorted((a, b) => a.name.localeCompare(b.name, 'en'))

  const termsById = new Map(terms.map((t) => [t.id, t]))

  const story = translator('content/story')
  const translated = episodes.map((e) => ({ e, own: translator(folderOf(e)) }))
  const summaries = translated.map(({ e, own }) => summary(e, own))

  const guide: Guide = {
    episodes: summaries,
    parts: parts.map((p) => ({
      id: p.id,
      title: story.line(p.title, 'part of the year'),
      episodes: episodes.filter((e) => e.part === p.id).map((e) => e.id),
    })),
    people: Object.fromEntries(
      Object.entries(people).map(([who, p]) => [who, { name: p.name, role: story.line(p.role, `role of ${p.name}`) }]),
    ) as Guide['people'],
    counts: {
      questions: summaries.reduce((n, e) => n + e.questions.length, 0),
      drills: summaries.reduce((n, e) => n + e.drills.length, 0),
      cards: recipes.length,
    },
    postgres: recordings.version,
  }

  const database = translator('database')
  const widgets = translator('content/widgets')

  // Register notes from all traces—including unused ones—so they appear in translation files.
  for (const step of Object.values(traces as Record<string, source.TraceStep[]>).flat())
    if (step.note) database.line(step.note, 'trace: note')

  const compiled = Object.fromEntries(
    translated.map(({ e, own }) => [
      e.id,
      compileEpisode(e, { own, database, widgets, recordings, episodes, glossary: termsById }),
    ]),
  )

  const front = translator('content/home')

  const home: Home = {
    walkthrough: walkthrough(homeWalkthrough, front, recordings),
    receipt: { sql: receiptSql('{{order}}'), ...ORDERS, recording: recordingOf(recordings, 'home/receipt') },
    terms: front.terms(termsById),
  }

  const cards = translator('content/cheatsheet')

  const sheet: CheatSheet = {
    sections: cheatsheet.map((s) => ({
      id: s.id,
      title: cards.line(s.title, 'cheat sheet: section'),
      cards: s.recipes.map((r) => ({
        id: r.id,
        title: cards.line(r.title, 'card: title'),
        // Include English search terms alongside Indonesian ones so Indonesian readers can search with either.
        words:
          locale === 'en'
            ? r.words
            : [
                ...new Set([
                  ...cards.words(r.words, 'card: other words people look for').split(' '),
                  ...r.words.split(' '),
                ]),
              ].join(' '),
        syntax: r.syntax.map(([want, sql]) => ({ want: cards.line(want, 'syntax table: what the reader wants'), sql })),
        sql: r.sql,
        note: cards.line(r.note, 'card: note'),
        ...(r.instead && { instead: cards.line(r.instead, 'card: what it replaces') }),
        episode: episodeRef(r.ep),
        ...(r.params && { params: r.params }),
      })),
    })),
    terms: {},
  }

  if (locale === 'en') for (const r of recipes) cards.words(r.words, 'card: other words people look for')

  sheet.terms = cards.terms(termsById)

  return {
    output: {
      guide,
      episodes: compiled,
      home,
      cheatsheet: sheet,
      glossary: { terms },
    },
    translators,
  }
}

export const playground = (recordings: Recordings): Playground => ({ sql: playgroundSql, tables: recordings.tables })

/** Returns route metadata for every page across all locales. */
export function addresses(): PageAddress[] {
  const pages = [
    { path: '/', index: true },
    ...episodes.map((e) => ({ path: `/episodes/${e.id}`, index: true })),
    ...['/cheatsheet', '/glossary', '/playground', '/practice'].map((path) => ({ path, index: true })),
    { path: '/practice/questions', index: false },
    // Exclude standalone drill routes from indexing so search engines canonicalize to the parent episode.
    ...episodes.flatMap((e) =>
      e.blocks.flatMap((b) => (b.t === 'drill' ? [{ path: `/practice/${b.id}`, index: false }] : [])),
    ),
  ]

  return pages.flatMap(({ path, index }) => {
    const alternates = { en: path, id: path === '/' ? '/id' : `/id${path}` }

    return locales.map((locale) => ({ path: alternates[locale], locale, alternates, index }))
  })
}
