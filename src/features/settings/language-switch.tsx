import { buttonClass } from '@/components/ui/button'
import { Tipped } from '@/components/ui/tip'
import { m } from '@/i18n/paraglide/messages'
import { getLocale, locales } from '@/i18n/paraglide/runtime'
import { cn } from '@/lib/cn'

import { LanguageLink, otherLocale } from './language-link'

/**
 * Link to the current page in the alternate language, displaying both locale codes with the active one filled. The
 * tooltip and accessible name identify the target language and start with both visible codes for voice control.
 */
export function LanguageSwitch() {
  const name = m.settings_language({}, { locale: otherLocale() })

  return (
    <Tipped
      tip={name}
      render={<LanguageLink />}
      className={buttonClass({ variant: 'quiet' }, true, 'max-tiny:-ms-2 max-tiny:justify-self-start')}
    >
      <span className="flex overflow-hidden rounded-[0.4rem_0.3rem_0.45rem_0.25rem] border-2 border-current font-mono text-xs leading-none font-bold">
        {locales.map((locale) => (
          <span
            key={locale}
            className={cn(
              'px-[0.3rem] py-[0.22rem]',
              locale === getLocale() &&
                'bg-ink text-paper forced-colors:bg-canvas-text forced-colors:text-canvas forced-colors:forced-color-adjust-none',
            )}
          >
            {locale.toUpperCase()}
          </span>
        ))}
      </span>
      <span className="sr-only">{name}</span>
    </Tipped>
  )
}
