import { toKeyedTokens } from '@shikijs/magic-move/core'
import { createHighlighter, type ThemedToken, type ThemedTokenWithVariants, type ThemeRegistration } from 'shiki'

import type { WalkthroughStep } from '#content/types.ts'
import { invariant } from '#engine/assert.ts'
import { type Coloured, highlightSql, type TokenKind } from '#engine/highlight.ts'

import flexokiDark from './themes/flexoki-dark.json' with { type: 'json' }
import flexokiLight from './themes/flexoki-light.json' with { type: 'json' }
import type { KeyedTokensInfo } from './types.ts'

/**
 * Flexoki light and dark code themes (https://github.com/kepano/flexoki), bundled here because Shiki omits them.
 * Contrast issues are caught by accessibility tests.
 */
const DAY = { ...flexokiLight, name: 'flexoki-light', type: 'light' } satisfies ThemeRegistration
const NIGHT = { ...flexokiDark, name: 'flexoki-dark', type: 'dark' } satisfies ThemeRegistration

/**
 * Flexoki palette overrides for shades too faint in small text or against our brown.
 */
const CLEARER = {
  // Light mode
  '#66800b': '#536907', // green 600 to 700
  '#24837b': '#1c6c66', // cyan 600 to 700
  '#bc5215': '#9d4310', // orange 600 to 700
  '#ad8301': '#664d01', // yellow 600 to 800
  // Dark mode
  '#879a39': '#a0af54', // green 400 to 300
}

const shiki = await createHighlighter({ themes: [DAY, NIGHT], langs: ['typescript', 'shellscript', 'sql'] })

const themed = (code: string, lang: 'typescript' | 'shellscript' | 'sql') =>
  shiki.codeToTokensWithThemes(code, {
    lang,
    themes: { light: DAY, dark: NIGHT },
    colorReplacements: CLEARER,
  })

/** Returns a token's light/dark hex pair joined by a dash, matching its CSS class suffix. */
function pairOf({ content, variants: { light, dark } }: ThemedTokenWithVariants): string {
  if (!light?.color || !dark?.color) throw new Error(`One of the themes has no colour for “${content}”.`)

  return [light.color, dark.color].map((color) => color.slice(1).toLowerCase()).join('-')
}

/** Light/dark hex pair for default theme foreground; matching tokens omit a class to inherit site text colour. */
const INK = [DAY.name, NIGHT.name].map((name) => shiki.getTheme(name).fg.slice(1).toLowerCase()).join('-')
const css = (pair: string) => `light-dark(${pair.split('-').map((colour) => `#${colour}`)})`

/**
 * Sample snippets used to extract Flexoki theme colours for each client-side SQL token kind. The browser tokenizes SQL
 * directly to highlight live input and cover more Postgres keywords than Shiki knows.
 */
const EXAMPLES: Record<TokenKind, [lang: 'sql' | 'typescript', code: string, word: string]> = {
  kw: ['sql', 'SELECT', 'SELECT'],
  str: ['sql', "'word'", 'word'],
  num: ['sql', '42', '42'],
  com: ['sql', '-- word', 'word'],
  fn: ['sql', 'count(*)', 'count'],
  // Shiki tokenizes quoted identifiers as strings and leaves parameters unstyled; map both to the TypeScript type colour.
  id: ['typescript', 'type Word = 1', 'Word'],
  param: ['typescript', 'type Word = 1', 'Word'],
}

/** Light/dark colour pairs used by TypeScript and shell code on the site. */
const used = new Set<string>()

/**
 * Generates the CSS for all syntax tokens. Must be called after compilation, once all used colour pairs are collected.
 */
export function codeStyles(): string {
  const kinds = Object.entries(EXAMPLES).map(([kind, [lang, code, word]]) => {
    const token = themed(code, lang)
      .flat()
      .find(({ content }) => content.includes(word))

    return [kind, css(pairOf(invariant(token, `Shiki finds no “${word}” in “${code}”.`)))] as const
  })

  return [
    '/* Written by scripts/compile/code.ts, from the themes that are named there. */',
    // Elements overriding `color-scheme` must redeclare these custom properties.
    `:root, .daylight { ${kinds.map(([kind, colour]) => `--tok-${kind}: ${colour};`).join(' ')} }`,
    // Use the Flexoki light background in light mode, and var(--well) in dark mode because neutral black casts blue against our brown.
    `:root, .daylight, .kraft { --code-paper: light-dark(${shiki.getTheme(DAY.name).bg.toLowerCase()}, var(--well)); }`,
    ...kinds.map(([kind]) => `.tok-${kind} { color: var(--tok-${kind}); }`),
    ...[...used].toSorted().map((pair) => `.tok-${pair} { color: ${css(pair)}; }`),
    '',
  ].join('\n')
}

const append = (line: Coloured[], token: Coloured): void => {
  if (typeof token === 'string' && typeof line.at(-1) === 'string') line[line.length - 1] += token
  else line.push(token)
}

/** Splits a list of tokens into lines. */
function linesOf(tokens: Coloured[]): Coloured[][] {
  let line: Coloured[] = []
  const lines = [line]

  for (const token of tokens) {
    const text = typeof token === 'string' ? token : token[1]

    for (const [i, piece] of text.split('\n').entries()) {
      if (i > 0) {
        line = []
        lines.push(line)
      }

      if (piece) append(line, typeof token === 'string' ? piece : [token[0], piece])
    }
  }

  return lines
}

/** Matches template literals holding a full query, which Shiki would otherwise colour as plain strings. */
const QUERY = /`(?:[^`\\]|\\.){60,}`/g

/** Returns the character offsets and unquoted SQL for each template-literal query in a TypeScript block. */
const queriesIn = (code: string) =>
  [...code.matchAll(QUERY)].map((match) => {
    const sql = match[0].slice(1, -1)
    const from = match.index + 1

    return { from, to: from + sql.length, sql }
  })

/** Highlights TypeScript and shell commands at build time. */
export function highlight(code: string, lang: 'ts' | 'sh'): Coloured[][] {
  const tokens = themed(code, lang === 'ts' ? 'typescript' : 'shellscript')
  const queries = lang === 'ts' ? queriesIn(code) : []
  const flat: Coloured[] = []
  let done = 0

  for (const [i, line] of tokens.entries()) {
    if (i > 0 && !queries.some((q) => (line[0] ? line[0].offset > q.from && line[0].offset <= q.to : false)))
      append(flat, '\n')

    for (const token of line) {
      const query = queries.find((q) => token.offset + token.content.length > q.from && token.offset < q.to)

      if (query) {
        // The opening backtick (and leading text) may share a Shiki token with the start of the SQL query.
        if (token.offset < query.from) append(flat, ['str', code.slice(token.offset, query.from)])

        if (query.from >= done) {
          flat.push(...highlightSql(query.sql))
          done = query.to
        }

        const end = token.offset + token.content.length
        if (end > query.to) append(flat, ['str', code.slice(query.to, end)])

        continue
      }

      const pair = pairOf(token)

      if (pair === INK || !token.content.trim()) append(flat, token.content)
      else {
        used.add(pair)
        flat.push([pair, token.content])
      }
    }
  }

  const lines = linesOf(flat)
  const text = lines.map((l) => l.map((t) => (typeof t === 'string' ? t : t[1])).join('')).join('\n')
  if (text !== code) throw new Error(`Highlighting changed this code:\n${code}\n---\n${text}`)

  return lines
}

/**
 * Returns a per-character focus mask for a walkthrough step, highlighting explicit `step.focus` substrings or newly
 * added lines.
 */
function focusOf(step: WalkthroughStep, before: WalkthroughStep | undefined): boolean[] {
  const focus = Array.from({ length: step.sql.length }, () => false)

  if (step.focus) {
    for (const part of step.focus) {
      const at = step.sql.indexOf(part)
      if (at === -1) throw new Error(`“${part}” is not in this step:\n${step.sql}`)

      focus.fill(true, at, at + part.length)
    }

    return focus
  }

  if (!before) return focus.fill(true)

  const bare = (line: string) => line.replace(/;$/, '')
  const old = before.sql.split('\n').map(bare)
  let at = 0

  for (const line of step.sql.split('\n')) {
    const known = old.indexOf(bare(line))
    if (known === -1) focus.fill(true, at, at + line.length)
    else old.splice(known, 1)

    at += line.length + 1
  }

  return focus
}

/**
 * Builds Magic Move tokens for a walkthrough step.
 * Focus state uses a CSS custom property (`--dim`) because Magic Move overwrites token classes during transitions,
 * and an inline `opacity` would mask the fade-in animation.
 */
export function stepTokens(step: WalkthroughStep, before: WalkthroughStep | undefined): KeyedTokensInfo {
  const focus = focusOf(step, before)
  let offset = 0

  const lines = linesOf(highlightSql(step.sql)).map((line) => {
    const out: ThemedToken[] = line.flatMap((token) => {
      const [kind, text] = typeof token === 'string' ? [undefined, token] : token

      // Split tokens into whitespace/word runs so each word animates independently and supports partial-token focus.
      return (text.match(/\s+|[^\s]+/g) ?? []).map((content): ThemedToken => {
        const lit = focus[offset] ?? false

        const word: ThemedToken = {
          content,
          offset,
          color: kind ? `var(--tok-${kind})` : 'var(--ink)',
          htmlStyle: { '--dim': lit ? '1' : '0' },
        }

        offset += content.length

        return word
      })
    })

    offset++

    return out
  })

  return toKeyedTokens(step.sql, lines)
}
