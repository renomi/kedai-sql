import { useEffect } from 'react'

import { onDemand } from '@/components/ui/on-demand'
import { reloadAfterClick } from '@/lib/release'
import { useIsProgressLoaded } from '@/stores/loading'
import { useIsWelcomed, useProgressActions } from '@/stores/progress'

const [Greeting, loadGreeting] = onDemand(() => import('./greeting').then((file) => file.Greeting))

/** Onboarding dialog offering a starting point; opens automatically on first home-page visit or when `isOpen` is true. */
export function Welcome({ isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void }) {
  // Until saved progress finishes loading, every reader appears new.
  const isLoaded = useIsProgressLoaded()
  const isFirstVisit = !useIsWelcomed() && isLoaded
  const { closeWelcome } = useProgressActions()
  const isWanted = isOpen || isFirstVisit

  useEffect(() => {
    if (!isWanted) return

    loadGreeting().catch(() => {
      // The page works without the dialog, and the in-page button retries loading it.
      closeWelcome()
      onOpenChange(false)
      if (isOpen) void reloadAfterClick()
    })
  }, [isWanted, isOpen, onOpenChange, closeWelcome])

  return (
    <Greeting
      open={isWanted}
      onClose={() => {
        closeWelcome()
        onOpenChange(false)
      }}
    />
  )
}
