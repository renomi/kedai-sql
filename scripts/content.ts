import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

import { codeStyles } from './compile/code.ts'
import { addresses, compile, locales, playground } from './compile/index.ts'
import { seed } from './postgres.ts'
import { record } from './record.ts'

/** Compiles `content/` and `database/` into `generated/` data for the pages. Must run before Vite. */
const out = fileURLToPath(new URL('../generated/', import.meta.url))
const written = new Set<string>()

/** Writes a file only when its bytes have changed, avoiding unnecessary dev-server reloads. */
function save(path: string, content: string | Uint8Array): void {
  const file = join(out, path)
  written.add(path)
  if (existsSync(file) && readFileSync(file).equals(Buffer.from(content))) return

  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

const json = (path: string, value: unknown) => save(path, JSON.stringify(value))

const start = performance.now()
const { recordings, performed } = await record()

for (const locale of locales) {
  const { output, translators } = compile(locale, recordings)
  const { episodes, ...pages } = output
  for (const [name, page] of Object.entries(pages)) json(`${locale}/${name}.json`, page)
  for (const [id, episode] of Object.entries(episodes)) json(`${locale}/episodes/${id}.json`, episode)

  if (locale === 'id') {
    const missing = translators.reduce((n, t) => n + t.missing.size, 0)
    const total = translators.reduce((n, t) => n + t.passages.size, 0)
    if (missing > 0)
      console.log(`${missing} of ${total} passages have no Indonesian text yet. \`bun run translations\` lists them.`)
  }
}

save('code.css', codeStyles())
json('pages.json', addresses())
json('playground.json', playground(recordings))
json('seed.json', seed)

save(
  'index.ts',
  `// Written by scripts/content.ts.\nexport type * from '../scripts/compile/types.ts'\nexport { episodeLabel, plain } from '../content/markup/rich.ts'\n`,
)

// Gzip-compressed Postgres data bundle unpacked by the browser on startup. Omit the `.gz` extension so servers do not
// transparently decompress it in transit.
const DATA = 'pglite.data.bin'
const data = readFileSync(new URL('../node_modules/@electric-sql/pglite/dist/pglite.data', import.meta.url))
if (existsSync(join(out, DATA)) && gunzipSync(readFileSync(join(out, DATA))).equals(data)) written.add(DATA)
else save(DATA, gzipSync(data, { level: 9 }))

for (const file of readdirSync(out, { recursive: true, withFileTypes: true })) {
  const path = relative(out, join(file.parentPath, file.name))
  if (file.isFile() && !written.has(path)) rmSync(join(out, path))
}

// Some local tools set CI=true; log why the cache was bypassed so a full re-record isn't mistaken for a cache failure.
const reason = process.env.CI ? ' (the cache is off, because CI is set)' : ''

console.log(
  `Content is ready: ${performed} of ${Object.keys(recordings.runs).length + 2} recordings made${reason}, ${((performance.now() - start) / 1000).toFixed(1)} s`,
)
