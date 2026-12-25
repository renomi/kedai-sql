import type { PersistStorage, StorageValue } from 'zustand/middleware'

/** Raw parsed JSON from `localStorage` or a backup file; fields may be missing, wrong-typed, or corrupted. */
export type Saved = Record<string, unknown>

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Filters a record field to valid entries so one corrupted item doesn't discard the rest. */
export const entriesThat = <T>(fit: (value: unknown) => value is T, field: unknown): Record<string, T> =>
  Object.fromEntries(
    Object.entries(isRecord(field) ? field : {}).filter((entry): entry is [string, T] => fit(entry[1])),
  )

type Waiting<S> = {
  /** Debounce delay (ms) before flushing writes to storage. */
  delay: number
  /** Replays this tab's changes since `before` onto `saved` so concurrent tabs don't clobber each other. */
  combine: (saved: S, mine: S, before: S) => S
}

type Disk<S> = PersistStorage<S> & {
  /** Flushes pending writes synchronously; returns `false` if storage is unavailable or full. */
  save: () => boolean
}

/**
 * Fault-tolerant `localStorage` adapter for Zustand `persist`. Gracefully degrades to in-memory
 * state if storage access is denied (e.g. private browsing) or data is corrupted; `clean`
 * normalizes partial or damaged payloads into a valid state. Writes are immediate unless `wait`
 * configures debouncing.
 */
export function storage<S extends object>(clean: (saved: Saved) => S, wait?: Waiting<S>): Disk<S> {
  /** Guards against writing empty initial state before initial rehydration completes. */
  let hasRead = false
  /** Latest pending write awaiting flush. */
  let waiting: { name: string; value: StorageValue<S> } | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Last state read from or written to disk; diffs against this represent unsaved local edits. */
  let before = clean({})

  const flush = () => {
    clearTimeout(timer)
    if (!waiting) return

    const { name, value } = waiting

    try {
      localStorage.setItem(name, JSON.stringify(value))
      before = value.state
      waiting = undefined
    } catch {
      // Keep working in memory; `waiting` remains queued to retry on the next write.
    }
  }

  // Mobile browsers may evict background tabs without warning, so flush pending writes on hide.
  if (wait && typeof document !== 'undefined') {
    addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', flush)
  }

  const read = (name: string): StorageValue<S> | null => {
    try {
      const saved = JSON.parse(localStorage.getItem(name) ?? 'null') as StorageValue<unknown> | null

      return isRecord(saved?.state) ? { ...saved, state: clean(saved.state) } : null
    } catch {
      return null
    }
  }

  return {
    getItem: (name) => {
      hasRead = true
      const saved = read(name)
      if (!saved) return null

      // Another tab may have written while our debounced write is pending. Skip flushing here—the active
      // timer will persist the merged state.
      const state = wait && waiting ? wait.combine(saved.state, waiting.value.state, before) : saved.state
      const value = { ...saved, state }

      // Without `wait`, disk and memory already match, so no write is pending.
      waiting = wait && waiting ? { name, value } : undefined
      before = saved.state

      return value
    },
    setItem: (name, value) => {
      if (!hasRead) return

      waiting = { name, value }
      if (!wait) return flush()

      clearTimeout(timer)
      timer = setTimeout(flush, wait.delay)
    },
    // Required by Zustand's `PersistStorage` interface (`persist.clearStorage()`), which isn't used;
    // clearing progress writes an empty state instead.
    removeItem: () => {},
    save: () => {
      flush()

      return !waiting
    },
  }
}
