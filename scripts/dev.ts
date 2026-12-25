import { spawn } from 'node:child_process'
import { watch } from 'node:fs'
import { join } from 'node:path'

/**
 * Starts the Vite dev server and recompiles content on changes under `content/`, `database/`, or `engine/`.
 * Pass `--same-content` to skip the initial compile; all other flags forward to Vite.
 */
const root = join(import.meta.dirname, '..')
const SAME_CONTENT = '--same-content'

let running = false
let again = false

function compile(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>()
  running = true

  spawn(process.execPath, ['scripts/content.ts'], { cwd: root, stdio: 'inherit' }).on('exit', () => {
    running = false

    if (again) {
      again = false
      void compile()
    }

    resolve()
  })

  return promise
}

if (!process.argv.includes(SAME_CONTENT)) await compile()

let timer: NodeJS.Timeout | undefined

for (const folder of ['content', 'database', 'engine']) {
  watch(join(root, folder), { recursive: true }, () => {
    clearTimeout(timer)

    timer = setTimeout(() => {
      if (running) again = true
      else void compile()
    }, 150)
  })
}

const options = process.argv.slice(2).filter((option) => option !== SAME_CONTENT)

const vite = spawn(join(root, 'node_modules/.bin/vite'), ['dev', ...options], {
  cwd: root,
  stdio: 'inherit',
})

vite.on('exit', (code) => process.exit(code ?? 0))
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => vite.kill(signal))
