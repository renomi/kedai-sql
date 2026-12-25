import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

import { focusOn, titleOfPage } from '@/lib/focus'
import { useUiActions } from '@/stores/ui'

/** Prevent `focus()` from scrolling; the router has already positioned the viewport. */
const still = { preventScroll: true }

const target = () => {
  const id = decodeURIComponent(location.hash.slice(1))

  return id ? document.getElementById(id) : null
}

/**
 * Moves focus after client-side navigation so keyboard navigation and screen readers start at the hash target or page
 * heading (matching native document navigation).
 *
 * If the target is inside a `[hidden]` ancestor (e.g., a filtered card), `requestReveal` asks the owning component to
 * unhide it before focusing.
 */
export function Arrival(): null {
  const router = useRouter()
  const { requestReveal } = useUiActions()

  useEffect(() => {
    return router.subscribe('onRendered', ({ fromLocation, toLocation }) => {
      // Initial document load is already handled by the browser.
      if (!fromLocation || fromLocation === toLocation) return

      const place = target()

      if (place?.closest('[hidden]')) {
        requestReveal()

        // Hidden elements cannot receive focus; wait one frame for React to reveal it.
        requestAnimationFrame(() => {
          place.scrollIntoView()
          focusOn(place, still)
        })
      } else {
        // Same-URL navigation doesn't trigger router scrolling.
        if (fromLocation.href === toLocation.href) place?.scrollIntoView()

        focusOn(place ?? titleOfPage(), still)
      }
    })
  }, [router, requestReveal])

  return null
}
