import { useEffect } from 'react'

import { draftsPersistence } from '@/stores/drafts'
import { progressPersistence } from '@/stores/progress'
import { settingsPersistence } from '@/stores/settings'

const stores = [progressPersistence, draftsPersistence, settingsPersistence]

/**
 * Hydrates persisted client stores after React mounts so the initial render matches prerendered HTML. Render once at
 * the app root.
 */
export function StoresFromDisk(): null {
  useEffect(() => {
    const load = () => stores.forEach((store) => void store.rehydrate())
    load()

    // Rehydrate on bfcache restore in case other pages updated storage while this page was frozen.
    const wake = (e: PageTransitionEvent) => {
      if (e.persisted) load()
    }

    // Sync updates from other tabs so this tab doesn't overwrite newer storage with stale state.
    const follow = (e: StorageEvent) => {
      for (const store of stores) if (e.key === store.getOptions().name) void store.rehydrate()
    }

    addEventListener('pageshow', wake)
    addEventListener('storage', follow)

    return () => {
      removeEventListener('pageshow', wake)
      removeEventListener('storage', follow)
    }
  }, [])

  return null
}
