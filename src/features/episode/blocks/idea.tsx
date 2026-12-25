import { useId } from 'react'

import { Prose, RichText } from '@/components/sql/rich-text'
import type { Prose as ProseData, Rich } from '@generated'

/** Rule-to-remember callout styled as a note taped to the page. */
export function Idea({ title, text }: { title: Rich; text: ProseData }) {
  const id = useId()

  return (
    <div
      role="note"
      aria-labelledby={id}
      data-card
      className="kraft relative rounded-[0.2rem_0.2rem_1.4rem_0.3rem/0.2rem_0.2rem_0.5rem_0.3rem] bg-crema-tint px-6 pt-[1.35rem] pb-[1.4rem] shadow-[0_0.7rem_0.9rem_-0.75rem_oklch(19.1%_0.017_54/0.45)] before:absolute before:top-[-0.7rem] before:left-1/2 before:h-[1.35rem] before:w-26 before:-translate-x-1/2 before:rotate-[-1.5deg] before:bg-[color-mix(in_oklab,var(--bean)_38%,transparent)] forced-colors:border-2 print:break-inside-avoid print:border print:shadow-none print:before:hidden"
    >
      <p id={id} className="font-hand text-2xl leading-heading text-balance">
        <RichText text={title} />
      </p>
      <Prose text={text} className="mt-2 max-w-none [&>*+*]:mt-2" />
    </div>
  )
}
