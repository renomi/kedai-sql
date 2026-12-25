import { useLocation } from '@tanstack/react-router'

import { useIsMounted } from './platform'

/**
 * True when the URL hash matches `id`. Used instead of CSS `:target`, which doesn't update
 * on client-side router navigations.
 */
export function useIsTarget(id: string): boolean {
  const isLinked = useLocation({ select: (location) => location.hash === id })

  // URL fragments aren't visible during prerendering, so gate on mount.
  return useIsMounted() && isLinked
}
