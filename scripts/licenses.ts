import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { invariant } from '#engine/assert.ts'

/**
 * Generates `dist/client/licenses.txt` covering every work shipped in the client bundle.
 */

const root = join(import.meta.dirname, '..')
const site = join(root, 'dist/client')

type Entry = {
  name: string
  version?: string
  /** Short licence identifier (e.g. “MIT”). */
  identifier?: string
  text?: string
}

/**
 * Vite's licence manifest covers bundled page scripts, missing the worker, WebAssembly assets, Tailwind styles,
 * generated Paraglide runtime, and some fonts—add those manually below.
 */
const list = join(site, 'licenses.json')
const packages: Entry[] = JSON.parse(readFileSync(list, 'utf8'))
rmSync(list)

const inPackage = (name: string): Entry => {
  const folder = join(root, 'node_modules', name)
  const { version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))

  return { name, version, identifier: license, text: readFileSync(join(folder, 'LICENSE'), 'utf8') }
}

/** Loads licence text from `licenses/` for works not backed by a node_modules package. */
const here = (name: string, identifier: string, file: string): Entry => ({
  name,
  identifier,
  text: readFileSync(join(root, 'licenses', file), 'utf8'),
})

const everything: Entry[] = [
  { name: 'Kedai SQL', identifier: 'MIT', text: readFileSync(join(root, 'LICENSE'), 'utf8') },
  here('PostgreSQL', 'PostgreSQL', 'postgresql.txt'),
  inPackage('@electric-sql/pglite'),
  here('pgvector', 'PostgreSQL', 'pgvector.txt'),
  inPackage('@electric-sql/pglite-pgvector'),
  inPackage('tailwindcss'),
  inPackage('@inlang/paraglide-js'),
  inPackage('@fontsource-variable/jetbrains-mono'),
  inPackage('@fontsource/patrick-hand'),
  inPackage('@fontsource-variable/plus-jakarta-sans'),
  here('Flexoki', 'MIT', 'flexoki.txt'),
]

const names = new Set(everything.map(({ name }) => name))

// Deduplicate against manually listed entries.
everything.push(...packages.filter(({ name }) => !names.has(name)))

const silent = everything.filter(({ text }) => !text?.trim())

if (silent.length > 0) {
  console.error(`No licence text for ${silent.map(({ name }) => name).join(', ')}. Add one to licenses/.`)
  process.exit(1)
}

const line = '='.repeat(80)

const chapter = ({ name, version, identifier, text }: Entry) =>
  `${line}\n${[name, version].filter(Boolean).join(' ')}${identifier ? ` (${identifier})` : ''}\n${line}\n\n${invariant(text, `No licence text for ${name}`).trim()}\n`

writeFileSync(
  join(site, 'licenses.txt'),
  `Kedai SQL contains the software, the fonts and the colours below. Thank you to everyone who made them.\n\n${everything
    .map(chapter)
    .join('\n\n')}`,
)

console.log(`licenses.txt names ${everything.length} works.`)
