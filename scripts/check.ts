import { spawn } from 'node:child_process'
import { join } from 'node:path'

/**
 * Runs all pre-commit checks, executing independent steps in parallel.
 */
const root = join(import.meta.dirname, '..')
const bin = (name: string) => join(root, 'node_modules/.bin', name)

type Step = [name: string, command: string, ...args: string[]]
const failed: string[] = []

function run([name, command, ...args]: Step): Promise<void> {
  const start = performance.now()

  return new Promise((done) => {
    let output = ''
    const child = spawn(command, args, { cwd: root, env: { ...process.env, FORCE_COLOR: '1' } })

    const collect = (data: Buffer): void => {
      output += data.toString()
    }

    child.stdout.on('data', collect)
    child.stderr.on('data', collect)

    child.on('close', (code) => {
      const seconds = `${((performance.now() - start) / 1000).toFixed(1)} s`
      console.log(`${code === 0 ? '✓' : '✗'} ${name} (${seconds})`)

      if (code !== 0) {
        failed.push(name)
        console.log(output.trimEnd())
      }

      done()
    })
  })
}

async function together(...steps: Step[]): Promise<void> {
  await Promise.all(steps.map(run))
  if (failed.length === 0) return

  console.error(`\nNot right yet: ${failed.join(', ')}`)
  process.exit(1)
}

const { execPath: node } = process

await together(['Content', node, 'scripts/content.ts'], ['Messages', node, 'scripts/messages.ts'])

await together(
  ['Rules', bin('oxlint')],
  ['Formatting', bin('oxfmt'), '--check'],
  // Runs one `tsc` per environment, as configured in package.json.
  ['Types', 'bun', 'run', 'typecheck'],
  ['Tests', bin('vitest'), 'run'],
  ['Pages', node, 'scripts/build.ts', '--same-content'],
)

// E2E tests read the freshly built pages and run sequentially, since each browser runs Postgres and needs the whole CPU.
// The first run writes an HTML report with screenshots to `playwright-report/`; PLAYWRIGHT_HTML_OPEN=never prevents
// Playwright from opening it automatically on failure.
await together(['Browsers', 'env', 'PLAYWRIGHT_HTML_OPEN=never', bin('playwright'), 'test', '--reporter=line,html'])
await together(['Dev server', 'env', 'E2E_SERVER=dev', bin('playwright'), 'test', '--reporter=line'])
