import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { devtools, devtoolsOptions } from './devtools'
import { entriesThat, type Saved, storage } from './storage'

type Drafts = {
  /** Unsaved SQL keyed by drill ID or one of the three playground keys below. */
  drafts: Record<string, string>
}

const PLAYGROUND = 'playground'

/** Reader's previous playground SQL, saved before guide SQL overwrote it. */
const BEFORE = 'playground-before'

/**
 * Last SQL injected into the playground from a card or table. Since it can be re-inserted in one click,
 * it should never overwrite the reader's own SQL in `BEFORE`.
 */
const GIVEN = 'playground-given'

type Actions = {
  /** Saves a drill draft unless `sql` matches `original`. */
  typeInDrill: (drill: string, sql: string, original: string) => void
  /** Clears a solved drill's draft unless the reader modified it after solving. */
  finishDrill: (drill: string, sql: string) => void
  typeInPlayground: (sql: string, original: string) => void
  /** Loads SQL from the guide into the playground; reversible via `bringBack`. */
  putInPlayground: (sql: string) => void
  /** Swaps current playground SQL with the saved `BEFORE` draft. */
  bringBack: () => void
  replaceDrafts: (drafts: Drafts['drafts']) => void
  forgetDrafts: () => void
}

const isSql = (value: unknown): value is string => typeof value === 'string'

/** Drops invalid or corrupted draft entries. */
export const cleanDrafts = ({ drafts }: Saved): Drafts => ({ drafts: entriesThat(isSql, drafts) })

const EMPTY = cleanDrafts({})

function without({ drafts }: Drafts, id: string): Drafts {
  const { [id]: _, ...rest } = drafts

  return { drafts: rest }
}

const typed = (s: Drafts, id: string, sql: string, original: string): Drafts =>
  sql === original ? without(s, id) : { drafts: { ...s.drafts, [id]: sql } }

/**
 * Merges drafts across concurrent tabs. If both tabs edited the same key, this tab's pending
 * change wins because it was typed more recently than the other tab's debounced write.
 */
function combine(saved: Drafts, mine: Drafts, before: Drafts): Drafts {
  const drafts = { ...saved.drafts }

  for (const id of Object.keys({ ...before.drafts, ...mine.drafts })) {
    const sql = mine.drafts[id]
    if (sql === before.drafts[id]) continue
    if (sql === undefined) delete drafts[id]
    else drafts[id] = sql
  }

  return { drafts }
}

/** Snapshots the reader's playground SQL into `BEFORE`, ignoring empty or guide-provided SQL. */
function keepOwnWork(s: Drafts): Drafts {
  const { [PLAYGROUND]: sql = '', [GIVEN]: given } = s.drafts

  return sql.trim() === '' || sql === given ? s : { drafts: { ...s.drafts, [BEFORE]: sql } }
}

const disk = storage(cleanDrafts, { delay: 400, combine })

/** Isolated from the progress store so debounced keystrokes don't re-serialize all reader progress. */
const useDraftsStore = create<Drafts & { actions: Actions }>()(
  devtools(
    persist(
      (set) => ({
        ...EMPTY,
        actions: {
          typeInDrill: (drill, sql, original) => set((s) => typed(s, drill, sql, original), undefined, 'typeInDrill'),
          finishDrill: (drill, sql) =>
            set((s) => (s.drafts[drill] === sql ? without(s, drill) : s), undefined, 'finishDrill'),
          typeInPlayground: (sql, original) =>
            set((s) => typed(s, PLAYGROUND, sql, original), undefined, 'typeInPlayground'),
          putInPlayground: (sql) =>
            set(
              (s) => ({ drafts: { ...keepOwnWork(s).drafts, [PLAYGROUND]: sql, [GIVEN]: sql } }),
              undefined,
              'putInPlayground',
            ),
          bringBack: () =>
            set(
              (s) => {
                const before = s.drafts[BEFORE]
                if (before === undefined) return s

                const { drafts } = without(keepOwnWork(without(s, BEFORE)), GIVEN)

                return { drafts: { ...drafts, [PLAYGROUND]: before } }
              },
              undefined,
              'bringBack',
            ),
          replaceDrafts: (drafts) => set({ drafts }, undefined, 'replaceDrafts'),
          forgetDrafts: () => set(EMPTY, undefined, 'forgetDrafts'),
        },
      }),
      {
        name: 'kedai-sql:drafts',
        version: 1,
        storage: disk,
        partialize: ({ drafts }) => ({ drafts }),
        skipHydration: true,
      },
    ),
    devtoolsOptions('drafts'),
  ),
)

// Non-component accessors.
export const getDraftsSnapshot = () => useDraftsStore.getState().drafts
export const draftActions = useDraftsStore.getState().actions
export const draftsPersistence = useDraftsStore.persist
export const saveDrafts = disk.save

export const useDrillDraft = (drill: string) => useDraftsStore((s) => s.drafts[drill])
export const usePlaygroundDraft = () => useDraftsStore((s) => s.drafts[PLAYGROUND])
export const useCanBringBack = () => useDraftsStore((s) => BEFORE in s.drafts)

export const useDraftActions = () => useDraftsStore((s) => s.actions)
