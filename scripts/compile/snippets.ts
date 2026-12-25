import { existsSync, readFileSync } from 'node:fs'

const REGION = /^[ \t]*\/\/ #region ([\w-]+)\n([\s\S]*?)^[ \t]*\/\/ #endregion/gm

/**
 * Extracts dedented code regions (`// #region name` ... `// #endregion`) from an episode's `snippets.ts`.
 */
export function snippetsOf(folder: string): Record<string, string> {
  const file = new URL(`../../${folder}/snippets.ts`, import.meta.url)
  if (!existsSync(file)) return {}

  const snippets: Record<string, string> = {}

  for (const [region, id, body] of readFileSync(file, 'utf8').matchAll(REGION)) {
    if (!id || !body) throw new Error(`${folder}/snippets.ts: there is no code in this region:\n${region}`)

    const lines = body.trimEnd().split('\n')
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.search(/[^ ]/)))
    snippets[id] = lines.map((l) => l.slice(indent)).join('\n')
  }

  return snippets
}
