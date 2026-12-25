import { EpisodeLink, RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { useIsTarget } from '@/lib/use-is-target'
import type * as Data from '@generated'

/** Alphabetical glossary of database terms referenced by inline prose popovers. */
export const GlossaryPage = ({ glossary: { terms } }: { glossary: Data.Glossary }) => (
  <>
    <h1 tabIndex={-1}>{m.site_glossary()}</h1>
    <p className="lead">{m.glossary_lead({ count: terms.length })}</p>
    <dl>
      {terms.map((term) => (
        <Entry key={term.id} term={term} />
      ))}
    </dl>
  </>
)

function Entry({ term }: { term: Data.Term }) {
  const isTarget = useIsTarget(term.id)

  return (
    <div
      id={term.id}
      tabIndex={-1}
      className={cn(
        'border-b border-dotted border-soft py-[0.8rem] print:break-inside-avoid',
        isTarget &&
          'bg-crema-tint shadow-[-0.8rem_0_var(--crema-tint),0.8rem_0_var(--crema-tint)] forced-colors:outline-2',
      )}
    >
      {/* Keep term names in English across all locales, as those are the terms readers search for. */}
      <dt lang="en" className="font-hand text-hand-md leading-[1.3]">
        {term.name}
      </dt>
      <dd>
        <RichText text={term.text} /> <EpisodeLink {...term.episode} />
      </dd>
    </div>
  )
}
