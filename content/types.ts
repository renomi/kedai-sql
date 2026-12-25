import type { DrillSpec } from '#engine/types.ts'

/**
 * The types for writing content. Every field that a reader sees is an English text with the small markup of
 * `markup.ts`.
 * The compile step turns these types into the ones of `scripts/compile/types.ts`, once for each language.
 */

export type Who = 'rafi' | 'maya' | 'ayu' | 'bima' | 'tari' | 'pager'
export type Roast = 'light' | 'medium' | 'dark' | 'espresso'
export type PartId = 'warm-up' | 'first-day' | 'first-month' | 'busy-days' | 'ten-million-orders' | 'on-your-own'

type Preset = {
  label: string
  sql: string
  /** One or two sentences below the result that say what to notice. */
  note?: string
  /** Postgres has to reject at least one statement. The build checks this. */
  fails?: true
  /** A question that the reader can answer before the result is shown. */
  ask?: string
  /** Sends the value of the knob as $1 instead of putting it into the SQL. */
  bind?: true
}

/** A field where the reader can change a value. The value replaces `{{id}}` in the SQL. */
export type Knob = {
  id: string
  label: string
  value: string
  options?: string[]
}

export type Example = {
  t: 'example'
  id: string
  title: string
  presets: Preset[]
  setup?: string
  knob?: Knob
}

type Side = {
  sql: string
  fails?: true
  /** A few words that say what this side does. */
  tag: string
  /** The statement can't run here, for example because it only matters on a busy server. */
  still?: true
}

export type Comparison = {
  t: 'comparison'
  id: string
  title: string
  weaker: Side
  better: Side
  why: string
  setup?: string
}

export type Drill = Omit<DrillSpec, 'text' | 'planUses'> & {
  t: 'drill'
  id: string
  title: string
  prompt: string
  starter: string
  hints: string[]
  /** Shown after the reader has solved the drill. */
  debrief: string
  /** Says what is different in the hidden dataset. The reader only sees it when an answer fails there. */
  hiddenNote: string
  /** Checks on the text of the answer. Only use them where the result can't tell a right answer from a wrong one. */
  text?: { must?: string; mustNot?: string; message: string }[]
  /** `uses` is a text that the plan has to contain, usually the name of an index. */
  plan?: { uses: string; message: string }
  /** Other correct answers. Only the tests use them. */
  accept: string[]
  /** Wrong answers that look plausible. Only the tests use them. */
  reject: string[]
}

type Option =
  | { text: string; ok: true; hint?: never }
  /** `hint` is a smaller question that points at the mistake. It never gives the answer away. */
  | { text: string; hint: string; ok?: never }

export type Question = {
  /** Together with the id of the episode, this is the key in saved progress. So never change it. */
  id: string
  /**
   * Where the reader can read about it again: the id of a section, or `episode/section`. `top` is the part before the
   * first heading.
   */
  read: string
  q: string
  /** A query that the question is about. The page shows it below the question. */
  sql?: string
  options: Option[]
  /** The explanation. The reader sees it after the right answer, and after two wrong ones. */
  why: string
  /**
   * What Postgres really answers, so that the tests can check the question. Without its own `sql`, they run the query
   * above.
   */
  proof?: { sql?: string; setup?: string; is: string }
}

export type TraceStep = {
  who: 'A' | 'B' | 'C'
  sql: string
  out: string
  tone?: 'wait' | 'bad' | 'good'
  note?: string
}

export type WalkthroughStep = {
  /** A few words that name the step, often the clause that it adds. */
  label: string
  /** The whole query as it is in this step. The build runs it on fresh data. */
  sql: string
  /** What this step has changed, and why. */
  note: string
  /**
   * The parts of the query that this step is about. The page dims everything else.
   * Without this field, the step is about the lines that are new.
   */
  focus?: string[]
  /** The columns of the result that this step is about. Without this field, the page dims no column. */
  columns?: string[]
}

export type Walkthrough = {
  t: 'walkthrough'
  id: string
  title: string
  steps: WalkthroughStep[]
}

export type WidgetName = 'anatomy' | 'sentence' | 'erd' | 'pages' | 'roundtrips'

export type Block =
  | { t: 'prose'; md: string }
  | { t: 'heading'; id: string; title: string }
  | { t: 'message'; who: Who; where: string; md: string }
  | { t: 'idea'; title: string; md: string }
  | { t: 'debt'; kind: 'planted' | 'paid'; md: string }
  | { t: 'table'; caption: string; head: string[]; rows: string[][] }
  | { t: 'code'; title: string; lang: 'sql' | 'sh'; code: string; md?: string }
  | { t: 'snippet'; id: string; title: string; md: string }
  | {
      t: 'plan'
      id: string
      title: string
      sql: string
      key: string
      notes: { match: string; md: string }[]
      md?: string
    }
  | { t: 'trace'; id: string; title: string; key: string; md?: string }
  /**
   * `mix` asks the questions in a new order on every visit. `perfect` is the headline when every answer was right on
   * the first try.
   */
  | { t: 'questions'; items: Question[]; mix?: true; perfect?: string }
  | { t: 'widget'; name: WidgetName }
  | { t: 'docs'; links: [label: string, href: string][] }
  | Walkthrough
  | Example
  | Comparison
  | Drill

export type Episode = {
  /** Part of the address and of saved progress. So never change it. */
  id: string
  n: number
  title: string
  part: PartId
  roast: Roast
  /** The one question that this episode answers. */
  question: string
  goals: string[]
  blocks: Block[]
}
