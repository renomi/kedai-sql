import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

/**
 * Builds the site: runs every example, compiles content, prerenders all pages, and verifies the output. With
 * `--release`, fails unless pages contain the production site URL.
 */
const root = join(import.meta.dirname, '..')

function step(name: string, command: string, ...args: string[]): void {
  const start = performance.now()

  const { status, stdout } = spawnSync(command, args, {
    cwd: root,
    stdio: ['inherit', 'pipe', 'inherit'],
    encoding: 'utf8',
  })

  // Suppress TanStack Start's per-page prerender logs; scripts/verify.ts validates all pages anyway.
  process.stdout.write(stdout.replace(/^\[prerender\].*\n/gm, ''))

  if (status !== 0) {
    console.error(`\n${name} failed.`)
    process.exit(status ?? 1)
  }

  console.log(`${name}: ${((performance.now() - start) / 1000).toFixed(1)} s\n`)
}

// Skip content compilation when `bun run check` already ran it.
if (!process.argv.includes('--same-content')) step('Content', process.execPath, 'scripts/content.ts')

step('Pages', join(root, 'node_modules/.bin/vite'), 'build', '--logLevel', 'warn')
step('Licences', process.execPath, 'scripts/licenses.ts')
step('Sitemap', process.execPath, 'scripts/sitemap.ts')
step('Agents', process.execPath, 'scripts/llms.ts')
step('Policy', process.execPath, 'scripts/policy.ts')
step('Check', process.execPath, 'scripts/verify.ts', ...process.argv.filter((option) => option === '--release'))
