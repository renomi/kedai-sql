import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { invariant } from '#engine/assert.ts'

/**
 * Injects a strict per-page Content Security Policy `<meta>` tag into every built HTML file, restricting resources to
 * `'self'` plus SHA-256 hashes of inline scripts. Embedded per-page rather than in `public/_headers` because each
 * prerendered page has different inline scripts, making the guide's zero-external-requests guarantee verifiable.
 */
const site = join(import.meta.dirname, '../dist/client')

const RULES = {
  'default-src': "'self'",
  // Required to run Postgres as WebAssembly.
  'script-src': "'self' 'wasm-unsafe-eval'",
  // Required for React inline `style` attributes.
  'style-src': "'self' 'unsafe-inline'",
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'none'",
}

const CHARSET = '<meta charSet="utf-8"/>'
const hash = (script: string) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`

for (const name of readdirSync(site, { recursive: true, encoding: 'utf8' })) {
  if (!name.endsWith('.html')) continue

  const file = join(site, name)
  const html = readFileSync(file, 'utf8')

  const hashes = new Set(
    [...html.matchAll(/<script\b[^>]*>([^<]+(?:<(?!\/script)[^<]*)*)<\/script>/g)].map(([tag, script]) =>
      hash(invariant(script, `${name}: cannot read this script: ${tag}`)),
    ),
  )

  const policy = Object.entries(RULES).map(([rule, sources]) =>
    [rule, sources, ...(rule === 'script-src' ? hashes : [])].join(' '),
  )

  // CSP `<meta>` only governs subsequent tags, so insert it immediately after the charset declaration.
  if (!html.includes(CHARSET)) throw new Error(`${name} doesn’t say its encoding first.`)

  // Fail if a CSP already exists, since browsers enforce the intersection of multiple policies.
  if (html.includes('http-equiv="Content-Security-Policy"')) {
    throw new Error(`${name} already has a policy. Build the pages again before you run this script.`)
  }

  writeFileSync(
    file,
    html.replace(CHARSET, `${CHARSET}<meta http-equiv="Content-Security-Policy" content="${policy.join('; ')}"/>`),
  )
}
