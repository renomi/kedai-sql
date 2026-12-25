import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { parseLine, parsePassage, passagesOf, type References } from '#content/markup/markup.ts'
import { plain, type Prose, type Rich } from '#content/markup/rich.ts'
import { invariant } from '#engine/assert.ts'

import { readPo } from './po.ts'
import type { Locale, Term, Terms } from './types.ts'

/** Returns the path to `id.po` for a content folder. */
export const poPath = (file: string): string => fileURLToPath(new URL(`../../${file}/id.po`, import.meta.url))

const quietly = (s: string) => s.replace(/\s+/g, ' ').trim()

/**
 * Translates English passages for a single file into the target locale.
 * Keyed by English source text so reordering blocks preserves translations and editing a passage falls back to English
 * for that passage alone.
 */
export class Translator {
  /** Passages in appearance order, tracking their context `note` and occurrence count (`times`). */
  readonly passages = new Map<string, { note: string; times: number }>()
  readonly missing = new Set<string>()
  /** IDs of glossary terms referenced by translated passages. */
  readonly mentioned = new Set<string>()
  readonly file: string
  readonly locale: Locale
  readonly known = new Map<string, string>()
  private readonly refs: References

  constructor(file: string, locale: Locale, refs: References) {
    this.file = file
    this.locale = locale
    const path = poPath(file)

    if (locale === 'id' && existsSync(path)) {
      for (const { id, text } of readPo(readFileSync(path, 'utf8'), path)) {
        if (this.known.has(id)) throw new Error(`${path}: this passage is in the file twice: ${id}`)
        if (text !== '') this.known.set(id, text)
      }
    }

    this.refs = {
      episode: refs.episode,
      term: (name) => {
        const id = refs.term(name)
        if (id) this.mentioned.add(id)

        return id
      },
    }
  }

  private find(passage: string, note: string): { text: string; english: boolean } {
    const seen = this.passages.get(passage)
    if (seen) seen.times++
    else this.passages.set(passage, { note, times: 1 })
    if (this.locale === 'en') return { text: passage, english: false }

    const text = this.known.get(passage)
    if (text === undefined) this.missing.add(passage)

    return { text: text ?? passage, english: text === undefined }
  }

  private inFile<T>(passage: string, parse: () => T): T {
    try {
      return parse()
    } catch (e) {
      throw new Error(`${this.file} (${this.locale}): ${e instanceof Error ? e.message : e}\n  in: ${passage}`, {
        cause: e,
      })
    }
  }

  /** Translates an inline single-line passage (e.g. a title, hint, or table cell). */
  line(md: string, note: string): Rich {
    const { text, english } = this.find(quietly(md), note)
    const rich = this.inFile(text, () => parseLine(text, this.refs))

    return english ? [{ t: 'english', c: rich }] : rich
  }

  /** Translates a passage and strips markup for plain-text contexts. */
  words(text: string, note: string): string {
    return plain(this.line(text, note))
  }

  /** Translates multi-paragraph/list prose. */
  prose(md: string, note: string): Prose {
    return passagesOf(md).map((passage) => {
      const { text, english } = this.find(passage, note)
      const block = this.inFile(text, () => parsePassage(text, this.refs))
      const own = this.inFile(passage, () => parsePassage(passage, this.refs))
      if (block.t !== own.t) throw new Error(`${this.file}: a list has to stay a list: ${passage}`)
      if (!english) return block

      return block.t === 'p'
        ? { t: 'p', c: [{ t: 'english', c: block.c }] }
        : { t: block.t, items: block.items.map((c) => [{ t: 'english', c }]) }
    })
  }

  /** Returns glossary entries for all terms referenced in this file's passages. */
  terms(glossary: Map<string, Term>): Terms {
    return Object.fromEntries(
      [...this.mentioned]
        .toSorted()
        .map((id) => [id, invariant(glossary.get(id), `${this.file}: the glossary has no term ${id}`)]),
    )
  }
}
