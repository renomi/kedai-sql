import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { invariant } from '#engine/assert.ts'

import guide from '../generated/en/guide.json' with { type: 'json' }
import pages from '../generated/pages.json' with { type: 'json' }

/**
 * Generates `dist/client/llms.txt` (https://llmstxt.org) summarizing the guide and linking every indexable page for AI
 * agents. Titles, descriptions, and canonical URLs are scraped from the built HTML so they stay in sync; drill solutions
 * are excluded.
 */
const site = join(import.meta.dirname, '../dist/client')

/** HTML entities emitted by React that need unescaping when reading built metadata. */
const CHARACTERS: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'" }
const plain = (html: string) => html.replace(/&(?:amp|lt|gt|quot|#x27);/g, (code) => CHARACTERS[code] ?? code)

function read(path: string): { title: string; description: string; address: string } {
  const html = readFileSync(join(site, path === '/' ? 'index.html' : `${path}.html`), 'utf8')
  const find = (what: string, pattern: RegExp) => plain(invariant(pattern.exec(html)?.[1], `${path} has no ${what}.`))

  return {
    title: find('title', /<title>([^<]+)<\/title>/).replace(' · Kedai SQL', ''),
    description: find('description', /<meta name="description" content="([^"]+)"/),
    address: find('address', /<link rel="canonical" href="([^"]+)"/),
  }
}

const link = (path: string): string => {
  const { title, description, address } = read(path)

  return `- [${title}](${address}): ${description}`
}

// Exclude non-indexed pages (standalone drills already covered by their parent episode).
const paths = pages.filter(({ locale, index }) => locale === 'en' && index).map(({ path }) => path)
const isEpisode = (path: string) => path.startsWith('/episodes/')

writeFileSync(
  join(site, 'llms.txt'),
  `# Kedai SQL

> ${read('/').description}

- The guide is free and needs no account. The first two episodes start from zero.
- Every page can be read without JavaScript. Running SQL needs a browser, because Postgres ${guide.postgres} runs in the tab.
- An episode explains an idea with examples, and ends with questions and drills. The last one is an exam. A drill is graded by what the reader's SQL returns.
- Every page is also in Indonesian, under the same path after \`/id\`.

## Episodes

${paths.filter(isEpisode).map(link).join('\n')}

## Other pages

${paths
  .filter((path) => path !== '/' && !isEpisode(path))
  .map(link)
  .join('\n')}

## In Indonesian

${link('/id')}
`,
)

console.log(`llms.txt lists ${paths.length} pages.`)
