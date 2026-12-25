import { readFileSync } from 'node:fs'

import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm'

import { Engine } from '#engine/core.ts'
import type { Seed } from '#engine/types.ts'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')

export const seed: Seed = { schema: read('../database/schema.sql'), rows: read('../database/rows.sql') }

/** Boots the browser PGlite/Postgres engine in Node with the shop seed data. */
export const createEngine = async (): Promise<Engine> =>
  Engine.create(await PGlite.create({ extensions: { pg_trgm, vector } }), seed)
