import { useSyncExternalStore } from 'react'

import { progressPersistence } from './progress'
import { settingsPersistence } from './settings'

/** False until the store finishes rehydrating from disk; an empty store before then doesn't mean a new reader. */
const useIsLoaded = (store: typeof progressPersistence | typeof settingsPersistence): boolean =>
  useSyncExternalStore(
    (changed) => store.onFinishHydration(changed),
    () => store.hasHydrated(),
    () => false,
  )

export const useIsProgressLoaded = () => useIsLoaded(progressPersistence)
export const useAreSettingsLoaded = () => useIsLoaded(settingsPersistence)
