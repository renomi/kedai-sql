/** Minimal PO file reader and writer supporting the subset of gettext syntax used by our translations. */

export type PoEntry = {
  /** Source English passage. */
  id: string
  /** Translated passage, or empty string if untranslated. */
  text: string
  /** Translator context note (e.g. block kind). */
  note?: string
}

const quote = (s: string) => `"${s.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n').replaceAll('\t', '\\t')}"`
const unquote = (s: string) => s.replace(/\\(.)/g, (_, c: string) => ({ n: '\n', t: '\t' })[c] ?? c)

/** Formats a PO field, using gettext's leading empty-string line for multiline values. */
const field = (name: string, s: string) => {
  const lines = s.split(/(?<=\n)/)

  return lines.length > 1 ? `${name} ""\n${lines.map(quote).join('\n')}` : `${name} ${quote(s)}`
}

const HEADER = `msgid ""\nmsgstr ""\n"Language: id\\n"\n"Content-Type: text/plain; charset=UTF-8\\n"\n`

export const writePo = (entries: PoEntry[]): string =>
  `${HEADER}\n${entries.map((e) => `${e.note ? `#. ${e.note}\n` : ''}${field('msgid', e.id)}\n${field('msgstr', e.text)}\n`).join('\n')}`

export function readPo(source: string, file: string): PoEntry[] {
  const entries: PoEntry[] = []
  let entry: PoEntry | undefined
  let note: string | undefined
  let into: 'id' | 'text' = 'id'

  source.split('\n').forEach((raw, i) => {
    const line = raw.trim()

    const fail = (why: string): never => {
      throw new Error(`${file}:${i + 1}: ${why}`)
    }

    // Reject fuzzy translations auto-suggested by PO editors until manually verified.
    if (/^#,.*\bfuzzy\b/.test(line)) return fail('this translation is fuzzy, so check it and remove the mark')
    if (line.startsWith('#~')) return fail('no passage uses this entry any more, so delete it')
    if (line === '' || (line.startsWith('#') && !line.startsWith('#.'))) return

    if (line.startsWith('#.')) {
      note = line.slice(2).trim()

      return
    }

    const [, key, value] = /^(?:(msgid|msgstr)\s+)?"((?:[^"\\]|\\.)*)"$/.exec(line) ?? []
    if (value === undefined) return fail(`cannot read this line: ${line}`)

    if (key === 'msgid') {
      entry = { id: '', text: '', ...(note && { note }) }
      note = undefined
      entries.push(entry)
      into = 'id'
    } else if (key === 'msgstr') into = 'text'
    if (!entry) return fail('a text before the first msgid')

    entry[into] += unquote(value)
  })

  // Drop the empty-msgid header entry.
  return entries.filter((e) => e.id !== '')
}
