import { createRouter } from '@tanstack/react-router'

import { deLocalizeUrl, localizeUrl } from '@/i18n/paraglide/runtime'
import { Broken } from '@/routes/-problems'

import { routeTree } from './routeTree.gen'

const LOST = '/404'

/**
 * Requested pathname when serving the `/404` fallback page. The host returns `/404` for unknown paths, so the router
 * maps it internally to `/404` while keeping the reader's URL in the address bar for typo correction.
 */
function lostAddress(): string | undefined {
  if (typeof document === 'undefined' || !document.querySelector('meta[name="prerender-status-code"]')) return undefined

  return deLocalizeUrl(location.href).pathname
}

const isAt = (url: URL, path: string) => url.pathname.replace(/(.)\/$/, '$1') === path.replace(/(.)\/$/, '$1')
const at = (url: URL, path: string) => Object.assign(new URL(url), { pathname: path })

/**
 * Prevents the router from reloading on missing chunk scripts (including offline), which would replace the guide with
 * a browser error page. Prefixing the message hides the router's string match so it falls through to `Broken`, which
 * knows when a reload helps.
 */
const preventReload = ({ payload }: VitePreloadErrorEvent) => {
  payload.message = `A part of the guide is missing. ${payload.message}`
}

export function getRouter() {
  const lost = lostAddress()
  if (typeof window !== 'undefined') window.addEventListener('vite:preloadError', preventReload)

  return createRouter({
    routeTree,
    // Map `/id/episodes/nulls` and `/episodes/nulls` to the same route; only the address bar reflects the language.
    rewrite: {
      input({ url }) {
        const plain = deLocalizeUrl(url)

        return lost && isAt(plain, lost) ? at(plain, LOST) : plain
      },
      output: ({ url }) => localizeUrl(lost && isAt(url, LOST) ? at(url, lost) : url),
    },
    // Render errors inside the page shell so the top bar and episode list stay visible.
    defaultErrorComponent: Broken,
    scrollRestoration: true,
    defaultPreload: 'intent',
    // Content only changes across releases, so loaded data never goes stale.
    defaultStaleTime: Infinity,
    // Never garbage-collect route data either. The 5-minute default—measured from build time for prerendered HTML—would
    // break offline back-navigation to the entry page.
    defaultGcTime: Infinity,
    // Animate view transitions only on path changes; same-page hash links just scroll.
    defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ['page'] : false) },
  })
}

declare module '@tanstack/react-router' {
  // Module augmentation requires an `interface` rather than a `type`.
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
