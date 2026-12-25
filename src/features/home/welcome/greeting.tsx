import { Dialog } from '@base-ui/react/dialog'
import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { useRef } from 'react'

import { Bean } from '@/components/sql/bean'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { PageLink } from '@/components/ui/page-link'
import { DialogBox } from '@/components/ui/popup'
import { m } from '@/i18n/paraglide/messages'
import { findEpisode, useGuide } from '@/lib/content'

/** Three starting episodes ordered by SQL experience, from complete beginner to workplace use. */
const STARTS = [
  { episode: 'tables', who: m.welcome_new, what: m.welcome_new_what },
  { episode: 'grouping', who: m.welcome_simple, what: m.welcome_simple_what },
  { episode: 'transactions', who: m.welcome_work, what: m.welcome_work_what },
]

type GreetingProps = {
  open: boolean
  onClose: () => void
}

export function Greeting({ open, onClose }: GreetingProps) {
  const title = useRef<HTMLHeadingElement>(null)

  /** Set when navigating to another page so closing the dialog doesn't restore focus to the previous page. */
  const isLeaving = useRef(false)

  const leave = () => {
    isLeaving.current = true
    onClose()
  }

  return (
    <DialogBox
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose()
      }}
      // Focus the title so the dialog opens scrolled to the top (the first link sits far down on phones).
      initialFocus={title}
      finalFocus={() => !isLeaving.current}
      className="top-1/2 max-h-[calc(100dvh-1.5rem)] max-w-148 -translate-y-1/2 overflow-y-auto p-dialog motion-safe:data-starting-style:translate-y-[calc(-50%+1.25rem)] motion-safe:starting:translate-y-[calc(-50%+1.25rem)]"
    >
      <Dialog.Title ref={title} tabIndex={-1}>
        {m.welcome_title()}
      </Dialog.Title>
      <p className="mt-[0.85rem]">{m.welcome_about()}</p>
      <p className="mt-[0.85rem]">
        <ParaglideMessage
          message={m.welcome_no_sql}
          markup={{ strong: ({ children }) => <strong>{children}</strong> }}
        />
      </p>
      <h3 className="mt-[1.4rem]">{m.welcome_where()}</h3>
      <ul className="mt-[0.85rem] grid gap-2">
        {STARTS.map((start, i) => (
          <Start key={start.episode} start={start} level={i} onLeave={leave} />
        ))}
      </ul>
      <p className="mt-[0.85rem] text-ui text-soft">
        <ParaglideMessage
          message={m.welcome_aside}
          markup={{
            link: ({ children }) => (
              <PageLink to="/cheatsheet" onClick={leave}>
                {children}
              </PageLink>
            ),
          }}
        />
      </p>
      <p className="mt-[1.1rem]">
        <Dialog.Close render={<Button>{m.welcome_look_around()}</Button>} />
      </p>
    </DialogBox>
  )
}

function Start({ start, level, onLeave }: { start: (typeof STARTS)[number]; level: number; onLeave: () => void }) {
  const { id, n } = findEpisode(useGuide(), start.episode)

  return (
    <li>
      <PageLink
        to="/episodes/$episodeId"
        params={{ episodeId: id }}
        onClick={onLeave}
        className="group grid grid-cols-marks items-center gap-x-apart rounded-wobble-sm border-2 border-edge px-inset-sm py-[0.6rem] leading-label text-ink no-underline transition-colors hover:border-line hover:bg-crema-tint max-[30rem]:grid-cols-mark-end"
      >
        <span aria-hidden className="flex gap-[0.1rem] max-[30rem]:hidden">
          {STARTS.map((s, i) => (
            <Bean key={s.episode} empty={i > level} className="size-4 text-soft" />
          ))}
        </span>
        <span>
          <strong className="block">{start.who()}</strong>{' '}
          <span className="block text-ui text-soft">{start.what({ number: n })}</span>
        </span>
        <Icon
          name="next"
          className="transition-[translate] duration-200 ease-settle motion-safe:group-hover:translate-x-0.75"
        />
      </PageLink>
    </li>
  )
}
