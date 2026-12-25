import './home.css'

import { ParaglideMessage } from '@inlang/paraglide-js-react'
import type { ReactNode } from 'react'

import { ButtonLink, TextButton } from '@/components/ui/button'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { useGuide } from '@/lib/content'
import { takeFocus } from '@/lib/focus'
import { useDueToday } from '@/lib/progress/due'
import { useIsProgressLoaded } from '@/stores/loading'
import { useIsWelcomed, useLastEpisode, useStamps } from '@/stores/progress'
import type * as Data from '@generated'

import { Menu } from './menu'
import { isReturning, nextEpisode } from './next-episode'
import { Receipt } from './receipt'

/**
 * Home page. Leads with a query that updates alongside its result to show what the guide does before any reading is needed;
 * `walkthrough` is passed as a prop because it belongs to another feature.
 */
export function HomePage({
  home,
  walkthrough,
  onChooseStart,
}: {
  home: Data.Home
  walkthrough: ReactNode
  /** Opens the welcome dialog to offer a starting point. */
  onChooseStart: () => void
}) {
  // On a first visit, the welcome dialog covers the page; animations pause until it is closed.
  const isLoaded = useIsProgressLoaded()
  const isWelcomed = useIsWelcomed()
  const isCovered = isLoaded && !isWelcomed

  return (
    <>
      <div className="@container">
        <div className="grid items-end gap-x-12 gap-y-5 @split:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <h1 className="text-[clamp(min(2.75rem,14vw),1.9rem+3.6vw,min(4.25rem,14vw))] leading-none @split:text-[min(7cqi,4.25rem)]">
            <ParaglideMessage
              message={m.home_title}
              markup={{
                swipe: ({ children }) => (
                  <span className="swipe" data-paused={isCovered || undefined}>
                    {children}
                  </span>
                ),
              }}
            />
          </h1>
          <div className="grid gap-5">
            <p className="lead">{m.home_lead()}</p>
            <Start />
          </div>
        </div>
      </div>

      {walkthrough}

      <div className="@container">
        <div className="grid items-center gap-x-14 gap-y-10 pt-4 @split:grid-cols-[21.5rem_minmax(0,1fr)]">
          <Receipt receipt={home.receipt} isCovered={isCovered} />
          <div className="grid gap-6">
            <Facts />
            <p>{m.home_for_whom()}</p>
            <Where onChooseStart={onChooseStart} />
          </div>
        </div>
      </div>

      <h2>{m.home_menu()}</h2>
      <p>{m.home_menu_beans()}</p>
      <Menu />
    </>
  )
}

/** Start/continue action buttons. Initial render shows the start state because prerendered HTML has no reader progress. */
function Start() {
  const { episodes } = useGuide()
  const last = useLastEpisode()
  const episode = nextEpisode({ last, stamps: useStamps() }, episodes)
  const { questions, drills } = useDueToday()
  const due = questions.length + drills.length

  // Reserve width for each button's longest label to prevent layout shift when saved progress loads.
  return (
    <p className="flex flex-wrap gap-3 print:hidden">
      {episode && (
        <ButtonLink
          to="/episodes/$episodeId"
          params={{ episodeId: episode.id }}
          variant="primary"
          size="big"
          icon="play"
          className="min-w-[min(16rem,100%)]"
        >
          {isReturning(last, episodes) ? m.home_continue({ n: episode.n }) : m.home_start({ n: episode.n })}
        </ButtonLink>
      )}
      {(!episode || due > 0) && (
        <ButtonLink
          to="/practice"
          variant={episode ? 'plain' : 'primary'}
          size="big"
          icon="repeat"
          className="min-w-[min(14.6rem,100%)]"
        >
          {due > 0 ? m.home_due({ count: due }) : m.home_practice()}
        </ButtonLink>
      )}
      {(!episode || due === 0) && (
        <ButtonLink to="/playground" size="big" icon="terminal" className="min-w-[min(14.6rem,100%)]">
          {m.home_playground()}
        </ButtonLink>
      )}
    </p>
  )
}

const strong = ({ children }: { children?: ReactNode }) => <strong>{children}</strong>

function Facts() {
  const { postgres, counts } = useGuide()

  return (
    <ul className="grid gap-4 border-y-2 border-dashed border-hair py-5">
      <li>
        <ParaglideMessage message={m.home_fact_postgres} inputs={{ version: postgres }} markup={{ strong }} />
      </li>
      <li>
        <ParaglideMessage
          message={m.home_fact_practice}
          inputs={{ questions: counts.questions, drills: counts.drills }}
          markup={{ strong }}
        />
      </li>
      <li>
        <ParaglideMessage message={m.home_fact_account} markup={{ strong }} />
      </li>
    </ul>
  )
}

function Where({ onChooseStart }: { onChooseStart: () => void }) {
  const { counts } = useGuide()

  return (
    <p>
      <ParaglideMessage
        message={m.home_where}
        inputs={{ cards: counts.cards }}
        markup={{
          start: ({ children }) => (
            <TextButton
              aria-haspopup="dialog"
              onClick={(e) => {
                takeFocus(e)
                onChooseStart()
              }}
            >
              {children}
            </TextButton>
          ),
          sheet: ({ children }) => <PageLink to="/cheatsheet">{children}</PageLink>,
        }}
      />
    </p>
  )
}
