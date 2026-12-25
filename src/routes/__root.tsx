import sans from '@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2?url'
import hand from '@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2?url'
import { createRootRoute, HeadContent, Outlet, ScriptOnce, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { themeScript, TOOLBAR } from '@/features/settings'
import { getLocale, localizeHref } from '@/i18n/paraglide/runtime'
import { AppShell } from '@/layouts/app-shell'
import { loadGuide } from '@/lib/content'

import { Broken, Lost } from './-problems'

import appCss from '@/styles/app.css?url'

const font = (href: string) =>
  ({ rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous', href }) as const

export const Route = createRootRoute({
  loader: loadGuide,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      // Respect the reader's OS-level text size preference.
      { name: 'text-scale', content: 'scale' },
      { property: 'og:site_name', content: 'Kedai SQL' },
      { property: 'og:type', content: 'website' },
    ],
    links: [
      font(hand),
      font(sans),
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      // iOS/iPadOS home-screen icon (Safari < 26 doesn't support SVG here). Rendered on the paper background because
      // iOS turns transparency black; update both icons together.
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      // Per-locale web manifest so an installed home-screen shortcut opens in the language it was added from.
      { rel: 'manifest', href: localizeHref('/manifest.webmanifest') },
    ],
  }),
  shellComponent: Document,
  component: Root,
  notFoundComponent: Lost,
  errorComponent: Broken,
})

function Document({ children }: { children: ReactNode }) {
  return (
    // `themeScript` sets `data-theme` before hydration; suppress the resulting attribute mismatch.
    <html lang={getLocale()} suppressHydrationWarning>
      <head>
        <HeadContent />
        {/* Placed outside `head` because the router deduplicates meta tags by `name`. */}
        <meta name="color-scheme" content="light dark" suppressHydrationWarning />
        <meta name="theme-color" content={TOOLBAR.light} media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content={TOOLBAR.dark} media="(prefers-color-scheme: dark)" />
        <ScriptOnce>{themeScript}</ScriptOnce>
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function Root() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
