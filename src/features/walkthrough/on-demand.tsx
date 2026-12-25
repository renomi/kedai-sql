import './walkthrough.css'

import { type ComponentProps, lazy, Suspense, useState } from 'react'

import { reloadAfterClick } from '@/lib/release'

import type { Walkthrough } from './walkthrough'

let Loaded: typeof Walkthrough | undefined

/** Preloads the walkthrough bundle before rendering a page that includes one. */
export async function loadWalkthrough(): Promise<{ default: typeof Walkthrough }> {
  const file = await import('./walkthrough')
  Loaded = file.Walkthrough

  return { default: Loaded }
}

const LoadedLater = lazy(loadUntilItWorks)

/**
 * Lazy-loaded walkthrough wrapper for pages that rarely use one, keeping it out of the main bundle. Prerendered HTML
 * includes the full walkthrough; on the client, the rest of the page renders without waiting for the chunk.
 */
export function WalkthroughOnDemand(props: ComponentProps<typeof Walkthrough>) {
  // `React.lazy` always suspends on its initial render even if the module is already loaded. That is fine on initial
  // page load because prerendered HTML fills the gap, but causes a layout jump on client navigations. Keep this state
  // fixed for the component's lifetime so the walkthrough does not remount and reset to step 0.
  const [isLoaded] = useState(() => Loaded !== undefined)

  return <Suspense>{isLoaded && Loaded ? <Loaded {...props} /> : <LoadedLater {...props} />}</Suspense>
}

/**
 * Retries loading the walkthrough chunk on subsequent clicks if the initial fetch fails offline. Swallows errors so
 * React does not cache the rejection and replace the page, while the prerendered first step remains readable.
 *
 * `click` is the click event that triggered this retry (`undefined` on the initial attempt).
 */
async function loadUntilItWorks(click?: Event): ReturnType<typeof loadWalkthrough> {
  try {
    return await loadWalkthrough()
  } catch {
    // After a deploy, old chunks are gone; only prompt to reload if the click targeted a walkthrough.
    if (click && isForWalkthrough(click)) await reloadAfterClick()

    // Capture phase intercepts the click before React's unhydrated listener swallows it.
    const next = await new Promise<Event>((clicked) =>
      addEventListener('click', clicked, { once: true, capture: true }),
    )

    return loadUntilItWorks(next)
  }
}

/** True when the click targeted a button inside a prerendered walkthrough. */
const isForWalkthrough = ({ target }: Event): boolean =>
  target instanceof Element && target.closest('[data-card]:has(.walk) button') !== null
