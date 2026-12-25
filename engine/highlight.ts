import { skipOpaque } from './sql.ts'

/** Token categories (keyword, string, number, comment, function, quoted identifier, parameter), each styled distinctly. */
export type TokenKind = 'kw' | 'str' | 'num' | 'com' | 'fn' | 'id' | 'param'

/** Unstyled text or a `[kind, text]` syntax token. */
type Token = string | [kind: TokenKind, text: string]

/** Build-time equivalent of `Token`, tagged with either a `TokenKind` or a theme color class name. */
export type Coloured = string | [name: string, text: string]

const SQL_KEYWORDS = new Set(
  `add after all alter always analyze and any array as asc at before begin between bigint boolean brin btree buffers by cascade case cast check column commit
  concurrently conflict constraint costs create cross current cycle date day default delete desc distinct do drop each else enable end escape except exception
  exists execute explain false fetch filter first following for foreign from full function generated gin gist grant group grouping having hnsw
  identity ilike immutable in include index inner insert int integer intersect interval into is jsonb join key language last lateral left level like limit
  local locked materialized merge not nothing null nulls numeric of off offset on only option or order outer over overriding partition plpgsql policy
  preceding primary procedure range recursive references refresh repeatable replace restrict return returning returns right role rollback rollup row
  rows schema security select serializable set skip sql stable stored summary system table temp temporary text then time timestamp timestamptz timing to trigger
  true tsvector unbounded union unique update user using uuid vacuum valid validate value values vector view when where window with zone`.split(
    /\s+/,
  ),
)

// Sticky (`y`) patterns anchor matches strictly at `lastIndex`.
const PARAM = /\$\d+/y
const WORD = /[A-Za-z_]\w*/y
const NUMBER = /\d[\d_]*(?:\.\d+)?/y

const matchAt = (pattern: RegExp, sql: string, i: number): string | undefined => {
  pattern.lastIndex = i

  return pattern.exec(sql)?.[0]
}

/** Tokenizes SQL for syntax highlighting across the editor, static code, and walkthroughs. */
export function highlightSql(sql: string): Token[] {
  const out: Token[] = []

  const plain = (text: string) => {
    if (typeof out.at(-1) === 'string') out[out.length - 1] += text
    else out.push(text)
  }

  let i = 0

  while (i < sql.length) {
    const end = skipOpaque(sql, i)

    if (end !== i) {
      const piece = sql.slice(i, end)
      const isComment = piece.startsWith('--') || piece.startsWith('/*')
      out.push([isComment ? 'com' : piece[0] === '"' ? 'id' : 'str', piece])
      i = end
      continue
    }

    const param = matchAt(PARAM, sql, i)
    const word = matchAt(WORD, sql, i)
    const number = matchAt(NUMBER, sql, i)
    if (param) out.push(['param', param])
    // Check keywords before functions so `IN (` and `VALUES (` stay keywords while `date_trunc(` becomes a function.
    else if (word && SQL_KEYWORDS.has(word.toLowerCase())) out.push(['kw', word])
    else if (word && sql[i + word.length] === '(') out.push(['fn', word])
    else if (number) out.push(['num', number])
    else plain(word ?? sql.charAt(i))

    i += (param ?? word ?? number ?? ' ').length
  }

  return out
}
