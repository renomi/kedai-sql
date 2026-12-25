import { useSyncExternalStore } from 'react'

const never = () => () => {}

/**
 * Keyboard shortcut label for running a query. Defaults to `'Ctrl ↵'` during prerendering
 * since the host OS is unknown on the server.
 */
export const useRunKeys = (): string =>
  useSyncExternalStore(
    never,
    () => (/mac|iphone|ipad/i.test(navigator.userAgent) ? '⌘ ↵' : 'Ctrl ↵'),
    () => 'Ctrl ↵',
  )

/**
 * False during prerendering and the initial render, then `true`.
 * Use for values that are only known in the browser.
 */
export const useIsMounted = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
