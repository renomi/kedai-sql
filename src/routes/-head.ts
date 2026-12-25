import { m } from '@/i18n/paraglide/messages'
import { baseLocale, getLocale, locales, localizeHref } from '@/i18n/paraglide/runtime'

/** Canonical origin for absolute SEO URLs. Set `VITE_SITE_URL` once the production domain is chosen. */
const SITE_URL: string = import.meta.env.VITE_SITE_URL ?? 'http://localhost:4180'

/**
 * Builds route `<head>` metadata (title, description, Open Graph, and bilingual alternate links) for a locale-free
 * `path`.
 */
export function pageHead({
  path,
  title,
  description,
  index = true,
}: {
  path: string
  /** Omit on the home page. */
  title?: string
  description: string
  /** Set `false` to emit `noindex` on pages that duplicate content from elsewhere. */
  index?: boolean
}) {
  const address = (locale: (typeof locales)[number]) => SITE_URL + localizeHref(path, { locale })
  const fullTitle = title ? `${title} · Kedai SQL` : m.site_title()

  return {
    meta: [
      { title: fullTitle },
      { name: 'description', content: description },
      { property: 'og:title', content: fullTitle },
      { property: 'og:description', content: description },
      { property: 'og:url', content: address(getLocale()) },
      { property: 'og:locale', content: getLocale() === 'id' ? 'id_ID' : 'en_US' },
      ...(index ? [] : [{ name: 'robots', content: 'noindex' }]),
    ],
    links: [
      { rel: 'canonical', href: address(getLocale()) },
      ...locales.map((locale) => ({ rel: 'alternate', hrefLang: locale as string, href: address(locale) })),
      { rel: 'alternate', hrefLang: 'x-default', href: address(baseLocale) },
    ],
  }
}
