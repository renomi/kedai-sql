import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import pages from '../generated/pages.json' with { type: 'json' }

/**
 * Generates `dist/client/sitemap.xml` (with `hreflang` alternates for all locales) and `dist/client/robots.txt` for
 * indexable pages.
 */
const site = join(import.meta.dirname, '../dist/client')

// Sitemaps require absolute URLs; read the canonical origin from the built home page so they stay in sync.
const home = /<link rel="canonical" href="([^"]+)"/.exec(readFileSync(join(site, 'index.html'), 'utf8'))?.[1]
if (!home) throw new Error('The home page doesn’t say what its address is.')

const address = (path: string) => new URL(path, home).href

const entries = pages
  .filter(({ index }) => index)
  .map(({ path, alternates }) => {
    const languages = [...Object.entries(alternates), ['x-default', alternates.en]] as const

    const links = languages.map(
      ([lang, to]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${address(to)}"/>\n`,
    )

    return `  <url>\n    <loc>${address(path)}</loc>\n${links.join('')}  </url>\n`
  })

writeFileSync(
  join(site, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('')}</urlset>
`,
)

writeFileSync(join(site, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${address('/sitemap.xml')}\n`)
console.log(`sitemap.xml lists ${entries.length} pages.`)
