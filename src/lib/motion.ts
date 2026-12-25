import { useSyncExternalStore } from 'react'

const query = () => matchMedia('(prefers-reduced-motion: reduce)')

/** True when the reader's OS prefers reduced motion. */
export const isCalm = (): boolean => query().matches

/**
 * Reactive version of `isCalm`. Defaults to `true` during prerendering so nothing animates
 * before the client preference is read.
 */
export const useIsCalm = (): boolean =>
  useSyncExternalStore(
    (changed) => {
      const q = query()
      q.addEventListener('change', changed)

      return () => q.removeEventListener('change', changed)
    },
    isCalm,
    () => true,
  )
