import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { devtools, devtoolsOptions } from './devtools'
import { type Saved, storage } from './storage'

type Settings = {
  /** Volume from `0` to `100` (`0` mutes sound). */
  volume: number
  /** Volume restored when unmuting sound. */
  usualVolume: number
  /** Whether the reader has responded to the locale-switch prompt. */
  languageOffered: boolean
}

type Actions = {
  changeVolume: (volume: number) => void
  toggleSound: () => void
  closeLanguageOffer: () => void
}

export const USUAL_VOLUME = 70

const isVolume = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 100

/** Sanitizes persisted settings, falling back to new-reader defaults for missing or invalid fields. */
const cleanSettings = ({ volume, usualVolume, languageOffered }: Saved): Settings => ({
  volume: isVolume(volume) ? volume : 0,
  usualVolume: isVolume(usualVolume) ? usualVolume : USUAL_VOLUME,
  languageOffered: languageOffered === true,
})

/**
 * Device-local settings excluded from progress backups. Theme lives outside this store because
 * it must be resolved before first paint.
 */
const useSettingsStore = create<Settings & { actions: Actions }>()(
  devtools(
    persist(
      (set) => ({
        ...cleanSettings({}),
        actions: {
          changeVolume: (volume) =>
            set({ volume, ...(volume > 0 && { usualVolume: volume }) }, undefined, 'changeVolume'),
          toggleSound: () =>
            set(({ volume, usualVolume }) => ({ volume: volume === 0 ? usualVolume : 0 }), undefined, 'toggleSound'),
          closeLanguageOffer: () => set({ languageOffered: true }, undefined, 'closeLanguageOffer'),
        },
      }),
      {
        name: 'kedai-sql:settings',
        version: 1,
        storage: storage(cleanSettings),
        partialize: ({ actions: _, ...settings }) => settings,
        skipHydration: true,
      },
    ),
    devtoolsOptions('settings'),
  ),
)

/** Imperative volume lookup for `sound.ts` outside React components. */
export function getSoundSettings(): Pick<Settings, 'volume'> {
  const { volume } = useSettingsStore.getState()

  return { volume }
}

export const settingsPersistence = useSettingsStore.persist

export const useVolume = () => useSettingsStore((s) => s.volume)
export const useIsLanguageOffered = () => useSettingsStore((s) => s.languageOffered)

export const useSettingsActions = () => useSettingsStore((s) => s.actions)
