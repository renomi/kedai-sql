import { Button, buttonClass } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { baseLocale, getLocale } from '@/i18n/paraglide/runtime'
import { focusOn, titleOfPage } from '@/lib/focus'
import { useIsMounted } from '@/lib/platform'
import { useAreSettingsLoaded } from '@/stores/loading'
import { useIsLanguageOffered, useSettingsActions } from '@/stores/settings'

import { LanguageLink } from './language-link'
import { prefersIndonesian } from './prefers-indonesian'

const indonesian = { locale: 'id' } as const

/**
 * Prompts readers whose browser prefers Indonesian to switch locales. Rendered only on English pages (in Indonesian) as
 * a fixed bottom overlay so reading layout stays stable, and stays dismissed once answered.
 */
export function LanguageOffer() {
  const isMounted = useIsMounted()
  const isLoaded = useAreSettingsLoaded()
  const isAnswered = useIsLanguageOffered()
  const { closeLanguageOffer } = useSettingsActions()
  if (getLocale() !== baseLocale) return null

  const isShown = isMounted && isLoaded && !isAnswered && prefersIndonesian(navigator.languages)

  const refuse = () => {
    closeLanguageOffer()

    // Dismissing removes this button, so move focus back to the page.
    focusOn(titleOfPage(), { preventScroll: true })
  }

  return (
    // Keep the live region mounted before the offer appears so screen readers announce the insertion.
    <div role="status" lang="id" className="fixed inset-x-3 bottom-3 z-9 flex justify-end print:hidden">
      {isShown && (
        <div className="flex max-w-104 flex-wrap items-center gap-x-2 gap-y-2.5 rounded-wobble border-2 border-line bg-card px-4 py-3 shadow-drop motion-safe:animate-appear">
          <p className="w-full text-ui leading-normal">{m.settings_offer({}, indonesian)}</p>
          <LanguageLink className={buttonClass({ variant: 'primary' }, false)}>
            <span>{m.settings_offer_yes({}, indonesian)}</span>
          </LanguageLink>
          <Button variant="quiet" onClick={refuse}>
            {m.settings_offer_no({}, indonesian)}
          </Button>
        </div>
      )}
    </div>
  )
}
