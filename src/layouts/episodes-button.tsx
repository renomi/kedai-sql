import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { onDemand } from '@/components/ui/on-demand'
import { m } from '@/i18n/paraglide/messages'
import { useDueToday } from '@/lib/progress/due'
import { reloadAfterClick } from '@/lib/release'

const [EpisodesDrawer, loadDrawer] = onDemand(() => import('./episodes-drawer').then((file) => file.EpisodesDrawer))

/**
 * Mobile menu button for the episodes drawer. Lazy-loads the heavy drawer chunk after initial render, and only on
 * viewports narrower than `64rem` where the sidebar isn't visible.
 */
export function EpisodesButton() {
  const [isOpen, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const { questions, drills } = useDueToday()
  const hasDue = questions.length + drills.length > 0

  useEffect(() => {
    const narrow = matchMedia('(width < 64rem)')

    const follow = () => {
      // On failure, clicking the button retries loading.
      if (narrow.matches) loadDrawer().catch(() => {})
      // Close the drawer once the persistent sidebar becomes visible.
      else setOpen(false)
    }

    follow()
    narrow.addEventListener('change', follow)

    return () => narrow.removeEventListener('change', follow)
  }, [])

  return (
    <>
      <span className="relative inline-flex">
        <Button
          ref={button}
          icon="menu"
          // Top bar lacks room for a wider touch target on phones.
          className="pointer-coarse:min-w-10"
          label={m.shell_open_episodes()}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => {
            setOpen(true)

            loadDrawer().catch(() => {
              // Reset open state after a failed load so the next click can retry.
              setOpen(false)
              void reloadAfterClick()
            })
          }}
        />
        {hasDue && (
          <i
            aria-hidden
            className="pointer-events-none absolute top-2 inset-e-2 size-2 rounded-full bg-bean ring-2 ring-paper bar:hidden forced-colors:bg-highlight"
          />
        )}
      </span>
      <EpisodesDrawer open={isOpen} onOpenChange={setOpen} button={button} />
    </>
  )
}
