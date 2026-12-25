import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'vitest'

import { readPo, type PoEntry } from '../../scripts/compile/po.ts'

/** Checks every Indonesian text in the repository against the rules of docs/indonesian.md that a computer can check. */

const root = join(import.meta.dirname, '../..')

const poFiles = ['content', 'database']
  .flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true, encoding: 'utf8' }).map((name) => `${folder}/${name}`),
  )
  .filter((name) => name.endsWith('id.po'))

const passages: (PoEntry & { file: string })[] = poFiles.flatMap((file) =>
  readPo(readFileSync(join(root, file), 'utf8'), file).map((entry) => ({ ...entry, file })),
)

const messageFile = 'src/i18n/messages/id.json'

const messages = Object.entries(JSON.parse(readFileSync(join(root, messageFile), 'utf8')) as Record<string, unknown>)
  .filter(([key]) => key !== '$schema')
  .flatMap(([key, message]) =>
    (typeof message === 'string'
      ? [message]
      : (message as { match: object }[]).flatMap((m) => Object.values(m.match))
    ).map((text: string) => ({ file: messageFile, id: key, text })),
  )

/** Leaves only what a person would say, without code, names of glossary entries and addresses. */
const spoken = (text: string) =>
  text
    .replace(/`[^`]+`/g, '`…`')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\]\(https:[^)]+\)/g, ']')

/** Each word has only one spelling. The second one is the one that we use. */
const SPELLING: [wrong: RegExp, right: string][] = [
  [/\b(enggak|gak|ga|tidak|tak)\b/i, 'nggak'],
  [/\bsudah\b/i, 'udah'],
  [/\b(kalo|jika|apabila)\b/i, 'kalau'],
  [/\b(tetapi|namun)\b/i, 'tapi'],
  [/\bakan\b/i, 'bakal'],
  [/\bbagaimana\b/i, 'gimana'],
  [/\bmengapa\b/i, 'kenapa'],
  [/\bseperti\b/i, 'kayak'],
  [/\bhanya\b/i, 'cuma'],
  [/\bsaja\b/i, 'aja'],
  [/\bpake\b/i, 'pakai'],
  [/\btau\b/i, 'tahu'],
  [/\b(sehingga|oleh karena itu)\b/i, 'jadi'],
  [/\b(bener|dalem|inget)\b/i, 'benar, dalam, ingat'],
  [/\b(Anda|gue|lo|elo)\b/, 'kamu'],
  [/\b(sebuah|suatu(?! (hari|pagi|siang|sore|malam|saat)))\b/i, 'left out'],
  [/\bkondisi\b/i, 'syarat'],
  [/(?<!\b(yang|hari|minggu|bulan|tahun) )\blalu\b(?! lintas)/i, 'terus'],
  [/\bsetiap\b/i, 'tiap'],
  [/\bapakah\b/i, 'a question with “nggak?” or “… atau nggak”'],
  [/\bsungguhan\b/i, 'beneran'],
  [/\b(kalau|juga|bisa) gitu\b/i, 'begitu'],
  [/\bpaling nggak\b/i, 'minimal'],
  [/\bkelewatan\b/i, 'kelewat'],
  [/\bdibikin(in)?\b/i, 'dibuat'],
  [/\b(ngunci|dikunci|terkunci)\b/i, 'nge-lock, di-lock'],
  // These words stay in English.
  [/\b(skrip|objek|respons|induk)(nya|mu|ku)?\b/i, 'script, object, response, parent'],
  // A hyphen stands between an English word and what Indonesian adds to it: `index-nya`, `di-commit`.
  [/\b(query|index|database|browser|error|commit|lock|constraint|default|join|plan|page)(nya|mu|ku)\b/i, '-nya'],
  [/\b(di|nge)(query|index|join|commit|lock|filter|drop|restore|retry|deploy)\b/i, 'a hyphen after di and nge'],
]

const broken = (texts: { file: string; id: string; text: string }[]) =>
  texts.flatMap(({ file, id, text }) =>
    SPELLING.flatMap(([wrong, right]) => {
      const found = wrong.exec(spoken(text))

      return found ? [`${file}: “${found[0]}” should be ${right}, in: ${text || id}`] : []
    }),
  )

/** English texts that need more than one translation, because it depends on the sentence around them. */
const DEPENDS_ON_PLACE: Record<string, string[]> = {
  // Episode 14 asks whether a query uses the index, and episode 17 whether a feature can be used behind a pooler.
  Yes: ['Ya', 'Bisa'],
}

/** The lists of search words may contain formal words, because readers may type them into the filter. */
const isSearchWords = ({ note }: PoEntry) => note?.startsWith('card: other words') ?? false

describe('Indonesian', () => {
  test('there is something to check', () => {
    expect(passages.length).toBeGreaterThan(2700)
    expect(messages.length).toBeGreaterThan(50)
  })

  test('the episodes and pages follow the style guide', () => {
    expect(broken(passages.filter((p) => !isSearchWords(p)))).toEqual([])
  })

  test('the interface follows it too', () => {
    expect(broken(messages)).toEqual([])
  })

  test('the same English text has the same translation everywhere', () => {
    const seen = new Map<string, Map<string, string[]>>()

    for (const { id, text, file } of passages) {
      const texts = seen.get(id) ?? new Map<string, string[]>()
      texts.set(text, [...(texts.get(text) ?? []), file])
      seen.set(id, texts)
    }

    const different = [...seen].filter(
      ([id, texts]) => texts.size > 1 && [...texts.keys()].some((text) => !DEPENDS_ON_PLACE[id]?.includes(text)),
    )

    expect(different.map(([id, texts]) => [id, Object.fromEntries(texts)])).toEqual([])
  })
})
