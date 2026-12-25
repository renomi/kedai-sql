import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

import { Engine } from './core.ts'
import type { EngineAssets, EngineCall, EngineReply } from './types.ts'

async function download(url: string): Promise<Response> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered with ${response.status}`)

  return response
}

/**
 * Streams WebAssembly compilation when served as `application/wasm`; otherwise buffers the full response first.
 */
const compile = async (url: string): Promise<WebAssembly.Module> => {
  const response = await download(url)
  const type = response.headers.get('Content-Type')

  // Captive portals can return HTML instead of Wasm; fail early with a connection error.
  if (type?.startsWith('text/html')) throw new Error(`${url} answered with a page`)

  return type?.startsWith('application/wasm')
    ? WebAssembly.compileStreaming(response)
    : WebAssembly.compile(await response.arrayBuffer())
}

/** Downloads and gunzips an asset into a `Blob`. */
async function unpack(url: string): Promise<Blob> {
  const { body } = await download(url)
  if (!body) throw new Error(`${url} is empty`)

  return new Response(body.pipeThrough(new DecompressionStream('gzip'))).blob()
}

async function boot({ wasm, initdb, data, seed }: EngineAssets): Promise<Engine> {
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    compile(wasm),
    compile(initdb),
    unpack(data),
  ])

  // PGlite hangs without rejecting when WebAssembly instantiation fails; capture the unhandled rejection instead.
  const lostError = new Promise<never>((_, reject) =>
    addEventListener('unhandledrejection', (e) => reject(e.reason), { once: true }),
  )

  const db = await Promise.race([
    PGlite.create({ pgliteWasmModule, initdbWasmModule, fsBundle, extensions: { pg_trgm, vector } }),
    lostError,
  ])

  return Engine.create(db, seed)
}

/**
 * True if boot failed locally (e.g., out of memory) rather than from a network issue. Note that extension download
 * failures also surface later inside Postgres at `CREATE EXTENSION`, so all other boot errors count as `offline`.
 */
const isCrash = (error: unknown): boolean =>
  error instanceof RangeError ||
  error instanceof WebAssembly.CompileError ||
  error instanceof WebAssembly.LinkError ||
  error instanceof WebAssembly.RuntimeError

let engine: Promise<Engine> | undefined

async function handle(request: EngineCall): Promise<unknown> {
  if (request.op === 'boot') {
    await (engine ??= boot(request.assets))

    return undefined
  }

  if (!engine) throw new Error('The engine has to boot first.')

  const db = await engine

  switch (request.op) {
    case 'reset':
      return db.reset(request.workspace)
    case 'grade':
      return db.grade(request.drill, request.answer)
    case 'run':
      if (request.fresh) await db.reset(request.workspace)
      else await db.enter(request.workspace)
      if (request.setup) await db.run(request.setup)

      return db.run(request.sql, request.params)
  }
}

// The client serializes requests, so at most one message runs at a time.
addEventListener('message', async ({ data }: MessageEvent<EngineCall>) => {
  const reply = (message: EngineReply): void => postMessage(message)

  try {
    reply({ ok: true, value: await handle(data) })
  } catch (error) {
    reply({
      ok: false,
      kind: data.op === 'boot' && !isCrash(error) ? 'offline' : 'crash',
      error: error instanceof Error ? error.message : String(error),
    })
  }
})
