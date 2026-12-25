import './shell.css'

import { useParams } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { Bean } from '@/components/sql/bean'
import { ButtonLink } from '@/components/ui/button'
import type { IconName } from '@/components/ui/icon'
import { ANYWHERE_ON_PAGE, PageLink } from '@/components/ui/page-link'
import { LanguageSwitch, SoundButton, ThemeToggle } from '@/features/settings'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { partOf, useGuide } from '@/lib/content'
import { useEngineState } from '@/stores/ui'

import { Due } from './due'
import { EpisodesButton } from './episodes-button'

/** Sticky site header. Prepends the episodes drawer trigger on narrow viewports. */
export function Header() {
  const guide = useGuide()
  const { episodeId } = useParams({ strict: false })

  return (
    <header
      data-part={partOf(guide, episodeId)}
      className={cn(
        'sticky top-0 z-10 flex min-h-(--top) items-center gap-2 border-b-2 border-line bg-paper px-[clamp(0.75rem,2vw,1.5rem)] max-bar:gap-1 max-bar:px-2 print:hidden',
        // Align the logo with the episodes sidebar and the trailing icon with the right rail on wide screens.
        'lg:ps-[calc(max(0px,50%-45rem)+1.4rem)] lg:pe-[calc(max(0px,50%-45rem)+1rem)]',
        episodeId && 'reading-progress',
      )}
    >
      <div className="lg:hidden">
        <EpisodesButton />
      </div>
      <PageLink
        to="/"
        className="flex items-center gap-2 font-hand text-[1.6rem] leading-none whitespace-nowrap text-ink no-underline pointer-coarse:min-h-11 max-bar:gap-1.5 max-bar:text-[1.4rem]"
      >
        <Bean className="size-[1.8rem] rotate-18" />
        <span className="[text-box:trim-both_cap_alphabetic] max-[22rem]:sr-only">Kedai SQL</span>
      </PageLink>
      <EngineLight />
      <nav
        aria-label={m.shell_tools()}
        className="ms-auto -me-1.5 flex items-center gap-1 max-bar:me-0 max-bar:gap-0 lg:-me-3"
      >
        <Tool to="/cheatsheet" icon="page" name={m.site_cheatsheet()} className="max-bar:hidden" />
        <Tool to="/playground" icon="terminal" name={m.site_playground()} className="max-roomy:hidden" />
        <Tool to="/practice" icon="repeat" name={m.site_practice()} className="max-bar:hidden">
          <Due />
        </Tool>
        <span aria-hidden className="mx-1.5 h-5 w-px bg-hair max-bar:hidden" />
        <Settings />
      </nav>
    </header>
  )
}

const Tool = ({
  to,
  icon,
  name,
  className,
  children,
}: {
  to: '/cheatsheet' | '/playground' | '/practice'
  icon: IconName
  name: string
  className?: string
  children?: ReactNode
}) => (
  <ButtonLink to={to} activeOptions={ANYWHERE_ON_PAGE} variant="quiet" icon={icon} className={className}>
    <span>{name}</span>
    {children}
  </ButtonLink>
)

/** At very large text sizes (below `tiny`), `LanguageSwitch` and `SoundButton` move into the episodes drawer. */
const Settings = () => (
  <>
    <span className="contents max-tiny:hidden">
      <LanguageSwitch />
      <SoundButton />
    </span>
    <ThemeToggle />
  </>
)

/**
 * Status indicator for Postgres once the reader triggers it. Not a live region; query cards already announce state
 * changes to screen readers.
 */
function EngineLight() {
  const guide = useGuide()
  const state = useEngineState()

  const text = {
    cold: '',
    booting: m.shell_engine_booting(),
    ready: m.shell_engine_ready({ version: guide.postgres }),
    failed: m.shell_engine_failed(),
  }[state]

  return (
    <span className="ms-3 text-caption whitespace-nowrap text-soft max-lg:hidden">
      {text && (
        <>
          <i
            className={cn(
              'me-1.5 inline-block size-[0.55rem] rounded-full bg-soft',
              state === 'ready' && 'bg-leaf',
              state === 'failed' && 'bg-cherry',
            )}
          />
          {text}
        </>
      )}
    </span>
  )
}
