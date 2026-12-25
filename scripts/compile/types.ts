import type { KeyedTokensInfo } from '@shikijs/magic-move/types'

import type { Prose, Rich } from '#content/markup/rich.ts'
import type { Knob, PartId, Roast, TraceStep as TraceSource, Who } from '#content/types.ts'
import type { Coloured } from '#engine/highlight.ts'
import type { Column, Cell, DrillSpec, RunResult } from '#engine/types.ts'

/**
 * Output schemas written to `generated/` by compilation—the complete content contract consumed by pages.
 * All text is localized with quotes, links, and glossary terms pre-resolved.
 */

export type { Cell, Column, KeyedTokensInfo, PartId, Prose, Rich, Roast, RunResult, Who }
export type { Inline } from '#content/markup/rich.ts'

export type Locale = 'en' | 'id'

/** Glossary entry displayed in term popovers. */
export type Term = {
  id: string
  name: string
  text: Rich
  /** Episode where the term is introduced. */
  episode: { id: string; n: number }
}

/** Glossary terms referenced on a page, keyed by term ID. */
export type Terms = Record<string, Term>

/**
 * Rendered code block: TypeScript and shell lines are pre-highlighted at build time; SQL is highlighted client-side.
 */
export type Code = { lang: 'sql'; sql: string } | { lang: 'ts' | 'sh'; lines: Coloured[][] }

/** Cross-reference target in the guide for reviewing a topic. */
export type Place = {
  episode: { id: string; n: number }
  /** Null targets the top of the episode. */
  section: { id: string; title: Rich } | null
}

export type Example = {
  t: 'example'
  id: string
  title: Rich
  presets: {
    label: Rich
    /** Query SQL; if the example has a knob, `{{id}}` marks the substitution placeholder. */
    sql: string
    note?: Rich
    ask?: Rich
    /** Bind the knob value as `$1` instead of interpolating it into the SQL. */
    bind?: true
    recording: RunResult
  }[]
  setup?: string
  knob?: Omit<Knob, 'label'> & { label: Rich }
}

export type ComparisonSide = {
  tag: Rich
  sql: string
  /** Omitted when the statement cannot be executed. */
  recording?: RunResult
}

export type Comparison = {
  t: 'comparison'
  id: string
  title: Rich
  weaker: ComparisonSide
  better: ComparisonSide
  why: Prose
}

export type Drill = {
  t: 'drill'
  id: string
  title: Rich
  prompt: Prose
  starter: string
  hints: Rich[]
  debrief: Prose
  /** Engine grading specification for a drill. */
  spec: DrillSpec
  /** Reader feedback for failures on the hidden dataset, SQL text checks, or query plan checks. */
  feedback: { hidden: Rich; text: Rich[]; plan?: Rich }
}

export type Question = {
  id: string
  text: Rich
  sql?: string
  /** Deterministically shuffled by question ID so option position leaks nothing. */
  options: { text: Rich; ok: boolean; hint?: Rich }[]
  why: Prose
  read: Place
}

export type TraceStep = Omit<TraceSource, 'note'> & { note?: Rich }

export type Walkthrough = {
  t: 'walkthrough'
  id: string
  title: Rich
  steps: {
    label: Rich
    note: Rich
    sql: string
    /** Magic Move tokens; `--dim` is `1` for tokens in focus for this step and `0` otherwise. */
    code: KeyedTokensInfo
    recording: RunResult
    /** Column names highlighted by this step. */
    columns?: string[]
  }[]
}

export type SchemaTable = {
  name: string
  columns: {
    name: string
    type: string
    nullable: boolean
    /** SQL default expression, or “next number” for identity columns (translated on the page). */
    default: string | null
    pk: boolean
    unique: boolean
    references: string | null
    onDelete: string | null
  }[]
  checks: string[]
}

export type Widget =
  | {
      name: 'anatomy'
      columns: Column[]
      rows: Cell[][]
      parts: { id: 'table' | 'row' | 'column' | 'pk' | 'fk' | 'null'; label: Rich; text: Rich }[]
    }
  | {
      name: 'sentence'
      before: string
      phrases: { say: string; after: string; line: number }[]
      lines: { sql: string; text: Rich }[]
    }
  | { name: 'erd'; tables: SchemaTable[] }
  | { name: 'pages'; total: number; perSquare: number; none: Rich; index: Rich; note: Rich }
  | { name: 'roundtrips'; note: Rich }

export type Block =
  | { t: 'prose'; text: Prose }
  | { t: 'heading'; id: string; title: Rich }
  | { t: 'message'; who: Who; where: Rich; text: Prose }
  | { t: 'idea'; title: Rich; text: Prose }
  | { t: 'debt'; kind: 'planted' | 'paid'; text: Prose }
  | { t: 'table'; caption: Rich; head: Rich[]; rows: Rich[][] }
  | { t: 'code'; title: Rich; code: Code; text?: Prose }
  | { t: 'snippet'; id: string; title: Rich; code: Code; text: Prose }
  | {
      t: 'plan'
      id: string
      title: Rich
      sql: string
      lines: string[]
      /** `line` indexes into `lines`. */ notes: { line: number; text: Rich }[]
      text?: Prose
    }
  | { t: 'trace'; id: string; title: Rich; steps: TraceStep[]; text?: Prose }
  | {
      t: 'questions'
      items: Question[]
      /** Shuffles question order on each visit. */ mix?: true
      /** Headline shown when all questions are answered correctly on the first try. */ perfect?: Rich
    }
  | ({ t: 'widget' } & Widget)
  | { t: 'docs'; links: { label: Rich; href: string }[] }
  | Walkthrough
  | Example
  | Comparison
  | Drill

/** Episode metadata needed for navigation lists, the home page, and stamps. */
export type EpisodeSummary = {
  id: string
  n: number
  title: Rich
  part: PartId
  roast: Roast
  question: Rich
  /** Question IDs; answering all questions and solving all drills earns the episode's stamp. */
  questions: string[]
  drills: { id: string; title: Rich }[]
}

type Part = {
  id: PartId
  title: Rich
  episodes: string[]
}

/** The contents of `generated/<locale>/guide.json`. */
export type Guide = {
  episodes: EpisodeSummary[]
  parts: Part[]
  people: Record<Who, { name: string; role: Rich }>
  counts: { questions: number; drills: number; cards: number }
  /** Postgres version used to record query results. */
  postgres: string
}

/** The contents of `generated/<locale>/episodes/<id>.json`. */
export type Episode = Pick<EpisodeSummary, 'id' | 'n'> & {
  goals: Rich[]
  blocks: Block[]
  terms: Terms
  /** Count of untranslated passages vs. total passages in this episode. */
  untranslated: { missing: number; total: number }
}

/** The contents of `generated/<locale>/home.json`. */
export type Home = {
  walkthrough: Walkthrough
  /** Receipt query, with `{{order}}` marking the order number placeholder. */
  receipt: { sql: string; first: number; last: number; recording: RunResult }
  terms: Terms
}

export type Card = {
  /** Card ID and URL anchor on the cheatsheet page. */
  id: string
  title: Rich
  /** Additional search keywords for filtering. */
  words: string
  syntax: { want: Rich; sql: string }[]
  sql: string
  note: Rich
  /** Legacy or riskier pattern that this card supersedes. */
  instead?: Rich
  episode: { id: string; n: number }
  /** Sample values for positional parameters (`$1`, etc.), which the playground cannot bind. */
  params?: string[]
}

/** The contents of `generated/<locale>/cheatsheet.json`. */
export type CheatSheet = {
  sections: { id: string; title: Rich; cards: Card[] }[]
  terms: Terms
}

/** The contents of `generated/<locale>/glossary.json`, sorted by name. */
export type Glossary = {
  terms: Term[]
}

/** The contents of `generated/playground.json`. */
export type Playground = {
  sql: string
  tables: SchemaTable[]
}

/**
 * Entry in `generated/pages.json` listing a prerendered page across both locales.
 */
export type PageAddress = {
  /** Served URL path including locale prefix (e.g. `/id/episodes/nulls`). */
  path: string
  locale: Locale
  /** Equivalent URL paths for this page in each locale. */
  alternates: Record<Locale, string>
  /** False for duplicate/standalone pages excluded from search indexing. */
  index: boolean
}
