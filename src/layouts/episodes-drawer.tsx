import { Drawer } from '@base-ui/react/drawer'
import type { RefObject } from 'react'

import { Button, ButtonLink } from '@/components/ui/button'
import { ANYWHERE_ON_PAGE } from '@/components/ui/page-link'
import { backdropClass } from '@/components/ui/popup'
import { LanguageSwitch, SoundControls } from '@/features/settings'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'

import { Due } from './due'
import { EpisodeList } from './episode-list'

type EpisodesDrawerProps = {
  open: boolean
  onOpenChange: (isOpen: boolean) => void
  /** Trigger button that receives focus when the drawer closes. */
  button: RefObject<HTMLButtonElement | null>
}

/** Slide-over episodes drawer for narrow viewports; lazy-loaded by `EpisodesButton`. */
export function EpisodesDrawer({ open, onOpenChange, button }: EpisodesDrawerProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection="left">
      <Drawer.Portal>
        {/* Fade backdrop smoothly in sync with swipe-to-dismiss progress. */}
        <Drawer.Backdrop
          className={cn(backdropClass, 'opacity-[calc(1-var(--drawer-swipe-progress,0))] data-swiping:duration-0')}
        />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-stretch">
          <Drawer.Popup
            finalFocus={button}
            data-scroll-container="episodes"
            className="h-dvh w-[min(21rem,88vw)] touch-auto overflow-y-auto overscroll-contain border-e-2 border-line bg-paper text-ink outline-none transition-transform duration-220 ease-out transform-[translateX(var(--drawer-swipe-movement-x))] data-ending-style:transform-[translateX(-100%)] data-starting-style:transform-[translateX(-100%)] starting:transform-[translateX(-100%)] data-swiping:duration-0 motion-reduce:transition-none"
          >
            <Drawer.Content
              onClick={(e) => {
                if (e.target instanceof Element && e.target.closest('a')) onOpenChange(false)
              }}
            >
              <header className="sticky top-0 z-1 flex items-center justify-between bg-paper px-drawer py-2.5">
                <Drawer.Title className="[text-box:trim-both_cap_alphabetic]">{m.shell_episodes()}</Drawer.Title>
                <Drawer.Close render={<Button icon="close" label={m.ui_close()} className="-me-3" />} />
              </header>
              <p className="grid grid-cols-2 gap-2 px-drawer pt-1 pb-5">
                <ButtonLink to="/cheatsheet" activeOptions={ANYWHERE_ON_PAGE} className="bar:hidden">
                  {m.site_cheatsheet()}
                </ButtonLink>
                <ButtonLink to="/playground" activeOptions={ANYWHERE_ON_PAGE}>
                  {m.site_playground()}
                </ButtonLink>
                <ButtonLink to="/practice" activeOptions={ANYWHERE_ON_PAGE} className="bar:hidden">
                  <span>{m.site_practice()}</span>
                  <Due />
                </ButtonLink>
                <ButtonLink to="/glossary" activeOptions={ANYWHERE_ON_PAGE}>
                  {m.site_glossary()}
                </ButtonLink>
              </p>
              <div className="px-[0.65rem] pb-6">
                <EpisodeList />
              </div>
              {/* Shown only at very large text sizes (`tiny:hidden`) when the top bar runs out of room. */}
              <div className="mx-drawer mb-6 grid gap-5 border-t-2 border-dashed border-hair pt-5 tiny:hidden">
                <SoundControls />
                <LanguageSwitch />
              </div>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
