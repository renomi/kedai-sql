import { SqlBlock } from '@/components/sql/code'
import { CopyButton } from '@/components/sql/copy-button'
import { OpenInPlayground } from '@/components/sql/open-in-playground'
import { EpisodeLink, RichText } from '@/components/sql/rich-text'
import { Tools } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { useIsTarget } from '@/lib/use-is-target'
import { type Card, plain } from '@generated'

/**
 * Cheat-sheet card with a complete query and explanation. Hidden cards stay in the DOM so anchor links still resolve.
 */
export function SheetCard({ card, isHidden }: { card: Card; isHidden: boolean }) {
  const isTarget = useIsTarget(card.id)
  const title = plain(card.title)

  return (
    <article
      id={card.id}
      hidden={isHidden}
      tabIndex={-1}
      aria-labelledby={`title-${card.id}`}
      className={cn(
        'rounded-wobble border-mid border-sheet-line bg-card pb-4 text-ui outline-none [--pad:0.9rem] leading-[1.55] forced-colors:border-2 print:break-inside-avoid print:text-[9pt]',
        isTarget &&
          'bg-[color-mix(in_oklab,var(--crema-tint)_55%,var(--card))] forced-colors:border-highlight print:bg-card',
      )}
    >
      <header className="flex min-h-14 items-center justify-between gap-3 px-(--pad) max-tiny:flex-wrap pt-[0.4rem] pb-[0.3rem] print:min-h-0">
        <h3 id={`title-${card.id}`} className="text-title">
          <RichText text={card.title} />
        </h3>
        <Tools>
          <CopyButton what={`“${title}”`} text={card.sql} />
          {/* Omit the playground button for parameterized cards, since the playground cannot supply $1 values. */}
          {!card.params && <OpenInPlayground what={`“${title}”`} sql={card.sql} />}
        </Tools>
      </header>
      <div className="grid grid-cols-1 gap-[0.7rem] px-(--pad)">
        <SqlBlock
          sql={card.sql}
          label={title}
          className="[&_pre]:px-[0.8rem] [&_pre]:py-box [&_pre]:text-caption print:[&_pre]:text-[7pt]"
        />
        <p>
          <RichText text={card.note} />{' '}
          <span className="whitespace-nowrap">
            <EpisodeLink {...card.episode} />
          </span>
        </p>
        {card.instead && (
          <p className="flex gap-close text-cherry">
            <Icon name="cross" className="mt-[0.27rem] size-4 print:mt-[0.15rem] print:size-3" />
            <span>
              {m.cheatsheet_instead()} <RichText text={card.instead} />
            </span>
          </p>
        )}
      </div>
    </article>
  )
}
