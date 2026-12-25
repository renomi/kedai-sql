import type { Inline, Prose, Rich } from './rich.ts'

/**
 * Reads the small markup of the texts: `code`, **bold**, *emphasis*, [link](url), [[term]] or [[term|text]], {ep:id},
 * paragraphs, "- " lists and "1. " lists.
 */
export type References = {
  /** Finds the id of a glossary term by its name. */
  term(name: string): string | undefined
  /** Finds the number of an episode by its id. */
  episode(id: string): number | undefined
}

/** Takes the place of a piece of code while we read the text around it. */
const CODE = '\uE000'

/** Turns the straight quotes of the sources into proper ones. */
const typographic = (s: string): string =>
  s
    .replace(/["']/g, (q, at: number) => {
      const opens = /[\s([*—|]/.test(at === 0 ? ' ' : s[at - 1]!) && !/^\s/.test(s.slice(at + 1))

      return q === '"' ? (opens ? '“' : '”') : opens ? '‘' : '’'
    })
    // Keep an amount on the same line as its currency, and a measurement on the same line as its unit.
    .replace(/\bRp (?=\d)/g, 'Rp\u00a0')
    .replace(/(?<=\d) (?=(?:KB|MB|GB|ms|s|g)\b)/g, '\u00a0')
    // A dot between two facts may end a line, but never start one.
    .replaceAll(' · ', '\u00a0· ')

const MARKUP =
  /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]|\{ep:([\w-]+)\}|\[([^\]]+)\]\((https:[^)\s]+)\)|\*\*(.+?)\*\*|(?<![\w*])\*([^*\s][^*]*?)\*(?!\w)/g

/** Reads one line of text with markup. */
export function parseLine(source: string, refs: References): Rich {
  const codes: string[] = []

  const text = typographic(
    source.replace(/`([^`]+)`/g, (_, code: string) => {
      codes.push(code)

      return CODE
    }),
  )

  let next = 0

  const leaf = (s: string): Inline[] =>
    s
      .split(CODE)
      .flatMap((piece, i): Inline[] => [
        ...(i > 0 ? [{ t: 'code', text: codes[next++]! } as const] : []),
        ...(piece ? [piece] : []),
      ])

  const parse = (s: string): Rich => {
    const out: Rich = []
    let last = 0

    for (const m of s.matchAll(MARKUP)) {
      const [whole, term, label, episode, linked, href, strong, em] = m
      out.push(...leaf(s.slice(last, m.index)))
      last = m.index + whole.length
      if (term !== undefined) {
        const id = refs.term(term)
        if (!id) throw new Error(`Unknown glossary term: ${term}`)

        out.push({ t: 'term', id, c: parse(label ?? term) })
      } else if (episode !== undefined) {
        const n = refs.episode(episode)
        if (n === undefined) throw new Error(`Unknown episode: ${episode}`)

        out.push({ t: 'episode', id: episode, n })
      } else if (linked !== undefined) out.push({ t: 'link', href: href!, c: parse(linked) })
      else if (strong !== undefined) out.push({ t: 'strong', c: parse(strong) })
      else out.push({ t: 'em', c: parse(em!) })
    }

    out.push(...leaf(s.slice(last)))

    return out
  }

  return parse(text)
}

const BULLET = /^- /
const NUMBER = /^\d+\. /

/**
 * Splits a text into its passages, because each one is translated by itself. A passage is a paragraph or a whole list.
 * A line break inside a paragraph means nothing. In a list, each line is an item.
 */
export const passagesOf = (md: string): string[] =>
  md
    .trim()
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim())
      const mark = [BULLET, NUMBER].find((m) => m.test(lines[0]!))
      if (!mark) return lines.join(' ')

      return lines.reduce(
        (list, line) => (list === '' ? line : mark.test(line) ? `${list}\n${line}` : `${list} ${line}`),
        '',
      )
    })

/** Turns one passage into a paragraph or a list. */
export function parsePassage(passage: string, refs: References): Prose[number] {
  const kind = BULLET.test(passage) ? 'ul' : NUMBER.test(passage) ? 'ol' : 'p'
  if (kind === 'p') return { t: 'p', c: parseLine(passage, refs) }

  const mark = kind === 'ul' ? BULLET : NUMBER

  return { t: kind, items: passage.split('\n').map((item) => parseLine(item.replace(mark, ''), refs)) }
}
