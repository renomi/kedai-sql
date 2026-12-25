import type { ReactNode } from 'react'

import { ButtonLink } from '@/components/ui/button'
import { ANYWHERE_ON_PAGE } from '@/components/ui/page-link'
import { TipsProvider } from '@/components/ui/tip'
import { LanguageOffer, ToolbarFollowsTheme, WakeSound } from '@/features/settings'
import { m } from '@/i18n/paraglide/messages'
import { focusOn, titleOfPage } from '@/lib/focus'

import { Arrival } from './arrival'
import { EpisodeList } from './episode-list'
import { Header } from './header'
import { Frame } from './page'
import { StoresFromDisk } from './stores-from-disk'

/** Persistent shell around the active route (`children`); stays mounted across navigation. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <TipsProvider>
      {/* SVG displacement filter giving edges a hand-drawn, stamped look. */}
      <svg width="0" height="0" className="absolute" aria-hidden focusable={false}>
        <filter id="wobbly">
          <feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="2" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="4" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <StoresFromDisk />
      <ToolbarFollowsTheme />
      <WakeSound />
      <Arrival />
      {/* Portaled popovers and dialogs render outside this stacking context, keeping them above the page. */}
      <div className="isolate flex min-h-dvh flex-col">
        <a
          href="#content"
          onClick={(e) => {
            // Skip writing #content to the URL hash; hashes are reserved for page section links.
            e.preventDefault()
            focusOn(titleOfPage())
          }}
          className="fixed inset-s-2 top-2 z-20 translate-y-[-200%] rounded-lg bg-action px-4 py-2.5 text-on-action no-underline focus:translate-y-0 print:hidden"
        >
          {m.site_skip()}
        </a>
        <Header />
        <LanguageOffer />
        <Frame
          side={
            <>
              <EpisodeList />
              <p className="mt-6 px-3">
                <ButtonLink to="/glossary" activeOptions={ANYWHERE_ON_PAGE} size="small">
                  {m.site_glossary()}
                </ButtonLink>
              </p>
            </>
          }
        >
          {children}
        </Frame>
      </div>
      <noscript>
        <p className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-line bg-card px-6 py-3">{m.site_no_script()}</p>
      </noscript>
    </TipsProvider>
  )
}
