import { useLocation } from '@tanstack/react-router'
import type { ComponentProps } from 'react'

import { baseLocale, getLocale, locales, localizeHref } from '@/i18n/paraglide/runtime'
import { useIsMounted } from '@/lib/platform'
import { useSettingsActions } from '@/stores/settings'

/** The alternate locale (the one this page is not in). */
export const otherLocale = () => locales.find((locale) => locale !== getLocale()) ?? baseLocale

/**
 * Links to the current route in the other language as a full-document navigation, since Guide data is loaded for one
 * locale at a time. Following it counts as an explicit language choice and dismisses the language offer permanently.
 */
export function LanguageLink({ children, onClick, ...props }: Omit<ComponentProps<'a'>, 'href' | 'hrefLang' | 'lang'>) {
  const { pathname, hash } = useLocation()
  const { closeLanguageOffer } = useSettingsActions()

  // The server never receives the URL hash, so append it only after mount.
  const place = useIsMounted() && hash ? `#${hash}` : ''
  const locale = otherLocale()

  return (
    <a
      href={localizeHref(pathname, { locale }) + place}
      hrefLang={locale}
      lang={locale}
      onClick={(e) => {
        closeLanguageOffer()
        onClick?.(e)
      }}
      {...props}
    >
      {children}
    </a>
  )
}
