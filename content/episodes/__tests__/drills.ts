import assert from 'node:assert/strict'

import { afterAll, beforeAll, test } from 'vitest'

import { episodes } from '#content/episodes/index.ts'
import type { Engine } from '#engine/core.ts'

import { specOf } from '../../../scripts/compile/episode.ts'
import { createEngine } from '../../../scripts/postgres.ts'

/**
 * Tests one share of all drills. Grading takes longer than all other tests together, so several files each test a
 * share, and they run at the same time.
 */
export function testDrills(share: number, of: number): void {
  let db: Engine

  beforeAll(async () => {
    db = await createEngine()
  })

  afterAll(() => db.close())

  const drills = episodes.flatMap((e) => e.blocks.flatMap((b) => (b.t === 'drill' ? [b] : [])))

  for (const drill of drills.filter((_, i) => i % of === share)) {
    test(`drill ${drill.id}`, async () => {
      const spec = specOf(drill)
      assert.equal((await db.grade(spec, drill.starter)).ok, false, 'the starter already passes')

      for (const sql of [drill.solution, ...drill.accept]) {
        const { ok, code } = await db.grade(spec, sql)
        assert.ok(ok, `rejected a correct answer (${code}): ${sql}`)
      }

      assert.ok(drill.reject.length > 0)

      for (const sql of drill.reject) {
        const { ok, code } = await db.grade(spec, sql)
        assert.ok(!ok, `accepted a wrong answer: ${sql}`)
        assert.notEqual(code, 'postgres-error', `this wrong answer should run, but it fails: ${sql}`)
      }
    })
  }
}
