import { createHash } from 'node:crypto'

import type * as source from '#content/types.ts'
import { lines, sentence } from '#content/widgets/sentence.ts'
import { anatomy, anatomyColumns, pages, roundtrips } from '#content/widgets/widgets.ts'
import traces from '#database/lock-traces.json' with { type: 'json' }
import measured from '#database/measurements.json' with { type: 'json' }
import plans from '#database/plans.json' with { type: 'json' }
import { invariant } from '#engine/assert.ts'
import type { DrillSpec, RunResult } from '#engine/types.ts'

import type { Recordings } from '../record.ts'
import { highlight, stepTokens } from './code.ts'
import { snippetsOf } from './snippets.ts'
import type { Translator } from './translate.ts'
import type {
  Block,
  Drill,
  Episode,
  EpisodeSummary,
  Example,
  Place,
  Question,
  Term,
  Walkthrough,
  Widget,
} from './types.ts'

export const folderOf = (e: source.Episode): string => `content/episodes/${String(e.n).padStart(2, '0')}-${e.id}`

/** Looks up the recorded Postgres result for a content query key. */
export const recordingOf = ({ runs }: Recordings, key: string): RunResult =>
  invariant(runs[key], `Nothing was recorded for ${key}. Is the query in the list of scripts/record.ts?`)

type Tools = {
  /** Translates passages for this episode. */
  own: Translator
  /** Translates notes in lock traces. */
  database: Translator
  /** Translates widget copy. */
  widgets: Translator
  recordings: Recordings
  episodes: source.Episode[]
  glossary: Map<string, Term>
}

/** Deterministically hashes text to a float in [0, 1). */
const chance = (text: string): number => createHash('sha256').update(text).digest().readUInt32BE() / 2 ** 32

/**
 * Deterministically shuffles options by `key` because source files list the correct option first.
 */
const shuffled = <T extends { text: string }>(items: T[], key: string): T[] =>
  items.toSorted((a, b) => chance(`${key}/${a.text}`) - chance(`${key}/${b.text}`))

/** Resolves a question's `read` target to its episode and optional section. */
function placeOf(episode: source.Episode, read: string, { episodes, own }: Pick<Tools, 'episodes' | 'own'>): Place {
  const [section, id = episode.id] = read.split('/').toReversed()
  const target = episodes.find((e) => e.id === id)
  if (!target) throw new Error(`Unknown episode: ${read}`)

  const place = { episode: { id: target.id, n: target.n } }
  if (section === 'top') return { ...place, section: null }

  const heading = target.blocks.find((b) => b.t === 'heading' && b.id === section)
  if (heading?.t !== 'heading') throw new Error(`Unknown section: ${read}`)

  return { ...place, section: { id: heading.id, title: own.line(heading.title, 'section title') } }
}

function question(q: source.Question, episode: source.Episode, tools: Tools): Question {
  const { own } = tools

  return {
    id: q.id,
    text: own.line(q.q, 'question'),
    ...(q.sql && { sql: q.sql }),
    options: shuffled(q.options, `${episode.id}/${q.id}`).map((o) => ({
      text: own.line(o.text, o.ok ? 'right answer' : 'wrong answer'),
      ok: o.ok ?? false,
      ...(o.hint && { hint: own.line(o.hint, 'hint after a wrong answer') }),
    })),
    why: own.prose(q.why, 'why the answer is right'),
    read: placeOf(episode, q.read, tools),
  }
}

/**
 * Extracts the engine grading spec for a drill, omitting test-only reference answers from reader output.
 */
export const specOf = ({ solution, setup, hidden, ordered, probe, atomic, text, plan }: source.Drill): DrillSpec => ({
  solution,
  setup,
  hidden,
  ordered,
  probe,
  atomic,
  text: text?.map(({ must, mustNot }) => ({ must, mustNot })),
  planUses: plan?.uses,
})

function drill(d: source.Drill, own: Translator): Drill {
  return {
    t: 'drill',
    id: d.id,
    title: own.line(d.title, 'drill: title'),
    prompt: own.prose(d.prompt, 'drill: task'),
    starter: d.starter,
    hints: d.hints.map((h) => own.line(h, 'drill: hint')),
    debrief: own.prose(d.debrief, 'drill: after it is solved'),
    spec: specOf(d),
    feedback: {
      hidden: own.line(d.hiddenNote, 'drill: what the hidden dataset adds'),
      text: (d.text ?? []).map((rule) => own.line(rule.message, 'drill: feedback')),
      ...(d.plan && { plan: own.line(d.plan.message, 'drill: feedback') }),
    },
  }
}

function example(e: source.Example, own: Translator, recordings: Recordings): Example {
  return {
    t: 'example',
    id: e.id,
    title: own.line(e.title, 'example: title'),
    presets: e.presets.map((p, i) => ({
      label: own.line(p.label, 'example: tab'),
      sql: p.sql,
      ...(p.ask && { ask: own.line(p.ask, 'example: question before the result') }),
      ...(p.note && { note: own.line(p.note, 'example: note under the result') }),
      ...(p.bind && { bind: p.bind }),
      recording: recordingOf(recordings, `${e.id}/${i}`),
    })),
    ...(e.setup && { setup: e.setup }),
    ...(e.knob && { knob: { ...e.knob, label: own.line(e.knob.label, 'example: field') } }),
  }
}

export function walkthrough(w: source.Walkthrough, own: Translator, recordings: Recordings): Walkthrough {
  return {
    t: 'walkthrough',
    id: w.id,
    title: own.line(w.title, 'walkthrough: title'),
    steps: w.steps.map((step, i) => {
      const recording = recordingOf(recordings, `${w.id}/${i}`)
      const last = invariant(recording.statements.at(-1), `${w.id}: step ${i + 1} has no SQL`)
      const names = last.columns?.map((c) => c.name) ?? []
      for (const name of step.columns ?? [])
        if (!names.includes(name)) throw new Error(`${w.id}: step ${i + 1} has no column ${name}`)

      return {
        label: own.line(step.label, 'walkthrough: step'),
        note: own.line(step.note, 'walkthrough: note'),
        sql: step.sql,
        code: stepTokens(step, w.steps[i - 1]),
        recording,
        ...(step.columns && { columns: step.columns }),
      }
    }),
  }
}

/** Number of table pages represented by each square in the pages widget. */
const PER_SQUARE = 200
const PAGES = { none: 107_025, index: 53 }

function widget(name: source.WidgetName, { widgets: own, recordings }: Tools): Widget {
  const number = new Intl.NumberFormat(own.locale, { maximumFractionDigits: 3 })

  const measure = (md: string, values: Record<string, number>) =>
    own.line(md, 'widget: note, keep the words in braces').map(function insert(x): typeof x {
      const show = (key: string) => {
        const value = invariant(values[key], `There is no number for {${key}} in this text: ${md}`)

        // Keep decimal points on timing measurements across locales; format other numbers per locale.
        return key === 'ms' ? String(value) : number.format(value)
      }

      if (typeof x === 'string') return x.replace(/\{(\w+)\}/g, (_, key: string) => show(key))

      return 'c' in x ? { ...x, c: x.c.map(insert) } : x
    })

  switch (name) {
    case 'anatomy': {
      const [table] = recordingOf(recordings, 'tables/anatomy').statements
      if (!table?.columns || table.columns.map((c) => c.name).join() !== anatomyColumns.join())
        throw new Error('The picture of a table shows other columns than its query.')

      return {
        name,
        columns: table.columns,
        rows: table.rows,
        parts: anatomy.map((p) => ({
          id: p.id,
          label: own.line(p.label, 'widget: part of a table'),
          text: own.line(p.text, 'widget: explanation'),
        })),
      }
    }

    case 'sentence': {
      const { before, phrases } = sentence[own.locale]
      if (
        phrases
          .map((p) => p.line)
          .toSorted()
          .join() !== lines.map((_, i) => i).join()
      )
        throw new Error('Every line of the query needs one phrase.')

      return {
        name,
        before,
        phrases,
        lines: lines.map((l) => ({ sql: l.sql, text: own.line(l.text, 'widget: explanation') })),
      }
    }

    case 'erd':
      return { name, tables: recordings.tables }
    case 'pages':
      return {
        name,
        total: PAGES.none,
        perSquare: PER_SQUARE,
        none: measure(pages.none, { pages: PAGES.none, ms: Math.round(measured.ms['no-index']) }),
        index: measure(pages.index, { pages: PAGES.index, ms: measured.ms['customer-index'] }),
        note: measure(pages.note, { pages: PAGES.none, perSquare: PER_SQUARE }),
      }
    case 'roundtrips':
      return { name, note: own.line(roundtrips, 'widget: note') }
  }
}

function block(b: source.Block, episode: source.Episode, snippets: Record<string, string>, tools: Tools): Block {
  const { own, database, recordings } = tools

  switch (b.t) {
    case 'prose':
      return { t: b.t, text: own.prose(b.md, 'text') }
    case 'heading':
      return { t: b.t, id: b.id, title: own.line(b.title, 'section title') }
    case 'message':
      return {
        t: b.t,
        who: b.who,
        where: own.line(b.where, 'message: channel and time'),
        text: own.prose(b.md, `message from ${b.who}`),
      }
    case 'idea':
      return { t: b.t, title: own.line(b.title, 'idea: title'), text: own.prose(b.md, 'idea') }
    case 'debt':
      return { t: b.t, kind: b.kind, text: own.prose(b.md, `debt: ${b.kind}`) }
    case 'table':
      return {
        t: b.t,
        caption: own.line(b.caption, 'table: caption'),
        head: b.head.map((c) => own.line(c, 'table: head')),
        rows: b.rows.map((r) => r.map((c) => own.line(c, 'table: cell'))),
      }
    case 'code':
      return {
        t: b.t,
        title: own.line(b.title, 'code: title'),
        code: b.lang === 'sql' ? { lang: 'sql', sql: b.code } : { lang: b.lang, lines: highlight(b.code, b.lang) },
        ...(b.md && { text: own.prose(b.md, 'code: text') }),
      }

    case 'snippet': {
      const code = snippets[b.id]
      if (!code) throw new Error(`${episode.id}: there is no snippet ${b.id}`)

      return {
        t: b.t,
        id: b.id,
        title: own.line(b.title, 'snippet: title'),
        code: { lang: 'ts', lines: highlight(code, 'ts') },
        text: own.prose(b.md, 'snippet: text'),
      }
    }

    case 'plan': {
      const plan = (plans as Record<string, string[]>)[b.key]
      if (!plan) throw new Error(`${episode.id}: there is no plan ${b.key}`)

      return {
        t: b.t,
        id: b.id,
        title: own.line(b.title, 'plan: title'),
        sql: b.sql,
        lines: plan,
        notes: b.notes.map((n) => {
          const line = plan.findIndex((l) => l.includes(n.match))
          if (line === -1) throw new Error(`${b.id}: no line has “${n.match}”`)

          return { line, text: own.line(n.md, 'plan: note on a line') }
        }),
        ...(b.md && { text: own.prose(b.md, 'plan: text') }),
      }
    }

    case 'trace': {
      const steps = (traces as Record<string, source.TraceStep[]>)[b.key]
      if (!steps) throw new Error(`${episode.id}: there is no trace ${b.key}`)

      return {
        t: b.t,
        id: b.id,
        title: own.line(b.title, 'trace: title'),
        steps: steps.map(({ note, ...step }) => ({
          ...step,
          // Postgres output stays in English; translate only this synthetic status line.
          ...(step.out === 'waiting for a lock…' && { out: database.words(step.out, 'trace: status') }),
          ...(note && { note: database.line(note, 'trace: note') }),
        })),
        ...(b.md && { text: own.prose(b.md, 'trace: text') }),
      }
    }

    case 'questions':
      return {
        t: b.t,
        items: b.items.map((q) => question(q, episode, tools)),
        ...(b.mix && { mix: b.mix }),
        ...(b.perfect && { perfect: own.line(b.perfect, 'questions: headline after a perfect score') }),
      }
    case 'widget':
      return { t: b.t, ...widget(b.name, tools) }
    case 'docs':
      return {
        t: b.t,
        links: b.links.map(([label, href]) => ({ label: own.line(label, 'link to the documentation'), href })),
      }
    case 'walkthrough':
      return walkthrough(b, own, recordings)
    case 'example':
      return example(b, own, recordings)

    case 'comparison': {
      const side = (name: 'weaker' | 'better') => ({
        tag: own.line(b[name].tag, 'comparison: label'),
        sql: b[name].sql,
        ...(!b[name].still && { recording: recordingOf(recordings, `${b.id}/${name}`) }),
      })

      return {
        t: b.t,
        id: b.id,
        title: own.line(b.title, 'comparison: title'),
        weaker: side('weaker'),
        better: side('better'),
        why: own.prose(b.why, 'comparison: why'),
      }
    }

    case 'drill':
      return drill(b, own)
  }
}

export const summary = (e: source.Episode, own: Translator): EpisodeSummary => ({
  id: e.id,
  n: e.n,
  title: own.line(e.title, 'episode: title'),
  part: e.part,
  roast: e.roast,
  question: own.line(e.question, 'episode: the question it answers'),
  questions: e.blocks.flatMap((b) => (b.t === 'questions' ? b.items.map((q) => q.id) : [])),
  drills: e.blocks.flatMap((b) => (b.t === 'drill' ? [{ id: b.id, title: own.line(b.title, 'drill: title') }] : [])),
})

export function compileEpisode(e: source.Episode, tools: Tools): Episode {
  const { own, database, widgets, glossary } = tools
  const snippets = snippetsOf(folderOf(e))
  const blocks = e.blocks.map((b) => block(b, e, snippets, tools))
  const shown = new Set(e.blocks.flatMap((b) => (b.t === 'snippet' ? [b.id] : [])))
  for (const id of Object.keys(snippets)) if (!shown.has(id)) throw new Error(`${e.id}: the snippet ${id} is not shown`)

  return {
    id: e.id,
    n: e.n,
    goals: e.goals.map((g) => own.line(g, 'episode: goal')),
    blocks,
    terms: { ...own.terms(glossary), ...database.terms(glossary), ...widgets.terms(glossary) },
    untranslated: { missing: own.missing.size, total: own.passages.size },
  }
}
