import { Popover } from '@base-ui/react/popover'
import { createContext, type ReactNode, use, useRef, useState } from 'react'

import { PageLink } from '@/components/ui/page-link'
import { popupClass } from '@/components/ui/popup'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { episodeLabel, type Inline, type Prose as ProseData, type Rich, type Term, type Terms } from '@generated'

type TermsOnPage = {
  terms: Terms
  handle: Popover.Handle<Term>
}

const TermsContext = createContext<TermsOnPage | null>(null)

/** Provides page glossary terms and mounts the shared definition popover. */
export function TermsProvider({ terms, children }: { terms: Terms; children: ReactNode }) {
  const [handle] = useState(() => Popover.createHandle<Term>())
  const isOpenedByHover = useRef(false)

  return (
    <TermsContext value={{ terms, handle }}>
      {children}
      <Popover.Root
        handle={handle}
        onOpenChange={(isOpen, { reason, cancel }) => {
          if (isOpen) isOpenedByHover.current = reason === 'trigger-hover'
          // Keep the popover open if the reader clicks a term that was already opened on hover.
          else if (isOpenedByHover.current && reason === 'trigger-press') cancel()
        }}
      >
        {({ payload: term }) => (
          <Popover.Portal>
            <Popover.Positioner sideOffset={7} align="start" collisionPadding={16} className="z-30">
              <Popover.Popup className={cn(popupClass, 'max-w-[min(22rem,calc(100vw-2rem))] px-[1.1rem] py-[0.85rem]')}>
                {term && (
                  <>
                    <p>
                      <Popover.Title render={<strong />}>{term.name}</Popover.Title> <RichText text={term.text} />
                    </p>
                    <p className="mt-1.5 flex gap-4">
                      <PageLink to="/glossary" hash={term.id}>
                        {m.site_glossary()}
                      </PageLink>
                      <EpisodeLink {...term.episode} />
                    </p>
                  </>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        )}
      </Popover.Root>
    </TermsContext>
  )
}

/** Inline glossary term trigger; falls back to plain text if no definition exists on this page. */
function TermWord({ id, children }: { id: string; children: ReactNode }) {
  const page = use(TermsContext)
  const term = page?.terms[id]
  if (!term) return children

  return (
    <Popover.Trigger
      handle={page.handle}
      payload={term}
      // Hover opens for mouse pointers (delayed to ignore drive-by cursors); touch and keyboard activate on press.
      openOnHover
      delay={200}
      closeDelay={100}
      className="cursor-help rounded-[0.2rem] text-start [font:inherit] underline decoration-bean decoration-dotted decoration-2 underline-offset-[0.22em] hover:bg-crema-tint data-popup-open:bg-crema-tint"
    >
      {children}
    </Popover.Trigger>
  )
}

/** Episode cross-reference link formatted as e.g. `EP 07`. */
export const EpisodeLink = ({ id, n }: { id: string; n: number }) => (
  <PageLink to="/episodes/$episodeId" params={{ episodeId: id }}>
    {episodeLabel(n)}
  </PageLink>
)

/** Inserts `<wbr>` after the dot in long `schema.identifier` code spans so they can wrap cleanly. */
const breakable = (code: string): ReactNode =>
  code.length > 20 && /^\w+\.\w+$/.test(code) ? (
    <>
      {code.slice(0, code.indexOf('.') + 1)}
      <wbr />
      {code.slice(code.indexOf('.') + 1)}
    </>
  ) : (
    code
  )

function Piece({ of: piece }: { of: Inline }) {
  if (typeof piece === 'string') return piece

  switch (piece.t) {
    case 'code':
      return <code>{breakable(piece.text)}</code>
    case 'strong':
      return (
        <strong>
          <RichText text={piece.c} />
        </strong>
      )
    case 'em':
      return (
        <em>
          <RichText text={piece.c} />
        </em>
      )
    case 'link':
      return (
        <a href={piece.href}>
          <RichText text={piece.c} />
        </a>
      )
    case 'term':
      return (
        <TermWord id={piece.id}>
          <RichText text={piece.c} />
        </TermWord>
      )
    case 'episode':
      return <EpisodeLink id={piece.id} n={piece.n} />
    case 'english':
      return (
        <span lang="en">
          <RichText text={piece.c} />
        </span>
      )
  }
}

/** Renders inline rich text with code spans, links, and glossary triggers. */
export const RichText = ({ text }: { text: Rich }) => text.map((piece, i) => <Piece key={i} of={piece} />)

/** Renders block-level paragraphs and lists; the caller controls vertical spacing between blocks. */
export const Paragraphs = ({ text }: { text: ProseData }) =>
  text.map((block, i) => {
    if (block.t === 'p') {
      return (
        <p key={i}>
          <RichText text={block.c} />
        </p>
      )
    }

    const List = block.t

    return (
      <List key={i}>
        {block.items.map((item, j) => (
          <li key={j}>
            <RichText text={item} />
          </li>
        ))}
      </List>
    )
  })

/** Prose container applying readable measure styling around `Paragraphs`. */
export const Prose = ({ text, className }: { text: ProseData; className?: string }) => (
  <div className={cn('prose', className)}>
    <Paragraphs text={text} />
  </div>
)
