import { create } from 'zustand'

import type { EngineState } from '@engine/client'

import { devtools, devtoolsOptions } from './devtools'

/** Ephemeral cross-component UI state; scoped to the current page session and never persisted. */
type Ui = {
  /**
   * Most recently stamped episode in this session; wrapped in a fresh object per stamp so
   * subscribers detect repeats.
   */
  lastStamped: { episode: string } | null
  /**
   * Signals components (e.g. the cheat-sheet filter) to reveal a hidden URL-targeted element;
   * fresh object per request so re-hidden targets can be revealed again.
   */
  revealRequest: object | null
  /**
   * Postgres boot generation (`postgres.starts`) holding unsaved playground mutations, or `null`
   * when clean.
   */
  playgroundStart: number | null
  engineState: EngineState
}

type Actions = {
  markStamped: (episode: string) => void
  requestReveal: () => void
  rememberPlaygroundStart: (start: number) => void
  forgetPlaygroundStart: () => void
  setEngineState: (state: EngineState) => void
}

const useUiStore = create<Ui & { actions: Actions }>()(
  devtools(
    (set) => ({
      lastStamped: null,
      revealRequest: null,
      playgroundStart: null,
      engineState: 'cold',
      actions: {
        markStamped: (episode) => set({ lastStamped: { episode } }, undefined, 'markStamped'),
        requestReveal: () => set({ revealRequest: {} }, undefined, 'requestReveal'),
        rememberPlaygroundStart: (start) => set({ playgroundStart: start }, undefined, 'rememberPlaygroundStart'),
        forgetPlaygroundStart: () => set({ playgroundStart: null }, undefined, 'forgetPlaygroundStart'),
        setEngineState: (engineState) => set({ engineState }, undefined, 'setEngineState'),
      },
    }),
    devtoolsOptions('ui'),
  ),
)

/** Imperative setter for `postgres.ts` outside React components. */
export const { setEngineState } = useUiStore.getState().actions

export const useLastStamped = () => useUiStore((s) => s.lastStamped)
export const useRevealRequest = () => useUiStore((s) => s.revealRequest)
export const usePlaygroundStart = () => useUiStore((s) => s.playgroundStart)
export const useEngineState = () => useUiStore((s) => s.engineState)

export const useUiActions = () => useUiStore((s) => s.actions)
