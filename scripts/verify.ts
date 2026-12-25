import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress } from 'node:zlib'

import { invariant } from '#engine/assert.ts'

import pages from '../generated/pages.json' with { type: 'json' }

/**
 * Validates the built site: checks that every page exists, declares the right locale, and stays within the script
 * budget. With `--release`, also enforces production HTTPS canonical origins.
 */

const site = join(import.meta.dirname, '../dist/client')
const isRelease = process.argv.includes('--release')

/**
 * Brotli-compressed JS budget (bytes) before PGlite loads, keeping interactive controls ready within ~3s on low-end
 * mobile devices over slow connections. Derived from the 2026 budget for HTML-first sites:
 * https://infrequently.org/2025/11/performance-inequality-gap-2026/
 */
const MAX_SCRIPTS = 300_000

const problems: string[] = []
const fail = (path: string, problem: string) => problems.push(`${path}: ${problem}`)

const fileOf = (path: string) => join(site, path === '/' ? 'index.html' : `${path}.html`)

/** Async Brotli compressor so multiple built assets can be measured concurrently. */
const compress = promisify(brotliCompress)
const files = readdirSync(site, { recursive: true, encoding: 'utf8' }).filter((name) => /\.(html|js|css)$/.test(name))

const weights = new Map(
  await Promise.all(
    files.map(async (name) => [join(site, name), (await compress(readFileSync(join(site, name)))).length] as const),
  ),
)

const weigh = (file: string): number => weights.get(file) ?? 0

function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {}

  for (const [, name, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) {
    if (name !== undefined && value !== undefined) found[name.toLowerCase()] = value
  }

  return found
}

const tags = (html: string, name: string) =>
  [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map((m) => attributes(m[0]))

const titles = new Map<string, string>()
const origins = new Set<string>()
const heaviest = { script: 0, style: 0, page: 0 }

/** Validates invariants required on every page (including 404 pages) and returns the HTML. */
function check(path: string, locale: string): string | undefined {
  const file = fileOf(path)

  if (!existsSync(file)) {
    fail(path, 'was not written')

    return undefined
  }

  const html = readFileSync(file, 'utf8')
  const links = tags(html, 'link')

  const [root] = tags(html, 'html')
  if (root?.lang !== locale) fail(path, `has lang="${root?.lang}" instead of "${locale}"`)

  if (!/<meta charSet="utf-8"\/><meta http-equiv="Content-Security-Policy"/.test(html)) fail(path, 'has no policy')

  const load = (rel: string) =>
    links
      .filter((l) => l.rel === rel)
      .map(({ href }) => invariant(href, `${path}: a link with rel="${rel}" has no address`))
      .reduce((sum, href) => sum + weigh(join(site, href)), 0)

  const weight = { script: load('modulepreload'), style: load('stylesheet'), page: weigh(file) }

  for (const kind of ['script', 'style', 'page'] as const) {
    heaviest[kind] = Math.max(heaviest[kind], weight[kind])
  }

  if (weight.script > MAX_SCRIPTS) {
    fail(path, `its scripts weigh ${weight.script} bytes, and the limit is ${MAX_SCRIPTS}`)
  }

  return html
}

for (const { path, locale, alternates, index } of pages) {
  const html = check(path, locale)
  if (!html) continue

  const links = tags(html, 'link')

  // Search engines require absolute `hreflang` URLs and reciprocal links between alternate locales.
  const canonical = links.find((l) => l.rel === 'canonical')?.href

  if (!canonical || !URL.canParse(canonical) || new URL(canonical).pathname !== path) {
    fail(path, `has the canonical address ${canonical}`)
  } else {
    origins.add(new URL(canonical).origin)

    for (const [lang, to] of [...Object.entries(alternates), ['x-default', alternates.en]] as const) {
      const href = links.find((l) => l.rel === 'alternate' && l.hreflang === lang)?.href
      if (href !== new URL(to, canonical).href)
        fail(path, `has hreflang="${lang}" pointing at ${href} instead of ${to}`)
    }
  }

  const isHidden = tags(html, 'meta').some((t) => t.name === 'robots' && t.content?.includes('noindex'))
  if (isHidden === index) fail(path, index ? 'is hidden from search engines' : 'should be hidden from search engines')

  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? ''
  const twin = titles.get(`${locale} ${title}`)
  if (!title || twin) fail(path, title ? `has the same title as ${twin}` : 'has no title')

  titles.set(`${locale} ${title}`, path)
  if ((html.match(/<h1\b/g) ?? []).length !== 1) fail(path, 'does not have exactly one h1')
}

// Without VITE_SITE_URL, canonical URLs default to localhost, preventing search engines from indexing the site.
for (const origin of origins) {
  const { protocol, hostname } = new URL(origin)

  if (isRelease && (protocol !== 'https:' || hostname === 'localhost' || hostname === '127.0.0.1')) {
    fail(
      'Every page',
      `has the non-production canonical origin ${origin}. Set VITE_SITE_URL to the address of the site`,
    )
  }
}

// Cloudflare serves the nearest 404.html, so missing paths under /id get the Indonesian 404 page.
check('/404', 'en')
check('/id/404', 'id')

for (const name of ['licenses.txt', 'llms.txt', 'robots.txt', 'sitemap.xml']) {
  if (!existsSync(join(site, name))) fail(`/${name}`, 'was not written')
}

// Ship the pre-compressed 2 MB bundle instead of the 6 MB `.data` file: Cloudflare skips compression for unknown
// extensions, which would force mobile readers to download all 6 MB:
// https://developers.cloudflare.com/speed/optimization/content/compression/
for (const name of readdirSync(join(site, 'assets'))) {
  if (name.endsWith('.data')) fail(`/assets/${name}`, 'is the uncompressed data of PGlite')
}

if (problems.length > 0) {
  console.error(
    `${problems.length} problems in dist/client:\n${problems
      .slice(0, 40)
      .map((p) => `  ${p}`)
      .join('\n')}`,
  )

  process.exit(1)
}

const kb = (bytes: number) => `${Math.round(bytes / 1000)} KB`

console.log(
  `${pages.length} pages in both languages are fine. The heaviest one loads ${kb(heaviest.script)} of scripts, ` +
    `${kb(heaviest.style)} of styles and ${kb(heaviest.page)} of HTML (Brotli).`,
)
