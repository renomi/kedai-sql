import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { parsePassage } from '#content/markup/markup.ts'
import type { Inline, Rich } from '#content/markup/rich.ts'

import { compile, references } from './compile/index.ts'
import { type PoEntry, writePo } from './compile/po.ts'
import { poPath, type Translator } from './compile/translate.ts'
import { record } from './record.ts'

/**
 * Compares every `id.po` against the English source passages.
 *
 *   bun run translations            lists what is missing, left over, or has lost some of its markup
 *   bun run translations <text>     the same, only for files with this text in their path
 *   bun run translations --write    adds the missing passages to the files, with an empty translation
 *   bun run translations --strict   fails when the list isn't empty
 */

// ------------------------------------------------------------------ similar texts

const pairs = (s: string): Set<string> =>
  new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)))

/** Dice similarity over character bigrams, returning a score from 0 (disjoint) to 1 (identical). */
function similarity(a: string, b: string): number {
  const [one, other] = [pairs(a), pairs(b)]
  if (one.size + other.size === 0) return a === b ? 1 : 0

  return (2 * [...one].filter((p) => other.has(p)).length) / (one.size + other.size)
}

function mostSimilar(text: string, among: Iterable<string>): string | undefined {
  let best: { text: string; score: number } | undefined

  for (const candidate of among) {
    const score = similarity(text, candidate)
    if (score > 0.5 && (!best || score > best.score)) best = { text: candidate, score }
  }

  return best?.text
}

// ------------------------------------------------------------------ markup

const parts = (rich: Rich): Exclude<Inline, string>[] =>
  rich.flatMap((x) => (typeof x === 'string' ? [] : 'c' in x ? [x, ...parts(x.c)] : [x]))

/**
 * Sorted list of inline code spans, glossary terms, links, and episode references in a passage; ignores emphasis, which
 * varies across languages.
 */
function marks(passage: string): string[] {
  const block = parsePassage(passage, references)
  const rich = block.t === 'p' ? block.c : block.items.flat()

  return parts(rich)
    .flatMap((x) => {
      if (x.t === 'code') return [`\`${x.text}\``]
      if (x.t === 'term') return [`[[${x.id}]]`]
      if (x.t === 'link') return [x.href]

      return x.t === 'episode' ? [`{ep:${x.id}}`] : []
    })
    .toSorted()
}

/** Returns unique markup tokens dropped or added between the English passage and its translation. */
export function lostMarks(english: string, translation: string): { lost: string[]; added: string[] } {
  const [before, after] = [new Set(marks(english)), new Set(marks(translation))]

  return {
    lost: [...before].filter((m) => !after.has(m)),
    added: [...after].filter((m) => !before.has(m)),
  }
}

// ------------------------------------------------------------------ report

const short = (s: string) => {
  const line = s.replaceAll('\n', ' ⏎ ')

  return line.length > 150 ? `${line.slice(0, 149)}…` : line
}

function report(t: Translator): string[] {
  const unused = [...t.known.keys()].filter((id) => !t.passages.has(id))
  const lines: string[] = []

  for (const id of t.missing) {
    const old = mostSimilar(id, unused)
    lines.push(`  missing    ${short(id)}`, ...(old ? [`    was once ${short(old)}`] : []))
  }

  for (const id of unused) {
    const now = mostSimilar(id, t.passages.keys())
    lines.push(`  left over  ${short(id)}`, ...(now ? [`    now      ${short(now)}`] : []))
  }

  for (const [id, text] of t.known) {
    if (!t.passages.has(id)) continue

    const { lost, added } = lostMarks(id, text)
    if (lost.length + added.length === 0) continue

    lines.push(
      `  markup     ${short(id)}`,
      ...(lost.length > 0 ? [`    lost     ${lost.join('  ')}`] : []),
      ...(added.length > 0 ? [`    added    ${added.join('  ')}`] : []),
    )
  }

  return lines
}

/**
 * Builds PO entries in episode order, appending orphaned translations at the end so they are preserved.
 */
function entries(t: Translator): PoEntry[] {
  const current = [...t.passages].map(([id, { note }]) => ({ id, text: t.known.get(id) ?? '', note }))

  const unused = [...t.known]
    .filter(([id]) => !t.passages.has(id))
    .map(([id, text]) => ({ id, text, note: 'left over: this English text is gone' }))

  return [...current, ...unused]
}

if (import.meta.main) {
  const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')))
  const only = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? ''
  const { recordings } = await record()
  const translators = compile('id', recordings).translators.filter((t) => t.file.includes(only))

  let problems = 0

  for (const t of translators) {
    if (t.passages.size === 0 && t.known.size === 0) continue
    if (flags.has('--write')) writeFileSync(poPath(t.file), writePo(entries(t)))

    const lines = report(t)
    problems += lines.filter((l) => !l.startsWith('    ')).length
    const twice = [...t.passages.values()].filter((p) => p.times > 1).length

    console.log(
      `${t.file}: ${t.passages.size - t.missing.size} of ${t.passages.size} translated${twice > 0 ? `, ${twice} used more than once` : ''}`,
    )

    if (!flags.has('--write')) for (const line of lines) console.log(line)
  }

  if (flags.has('--write')) console.log(`Wrote ${fileURLToPath(new URL('../', import.meta.url))}**/id.po`)

  if (flags.has('--strict') && problems > 0) {
    console.error(`${problems} passages need a translator.`)
    process.exit(1)
  }
}
