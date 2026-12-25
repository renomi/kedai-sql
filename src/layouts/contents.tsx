import { useLinkProps } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { RichText } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import type { Rich } from '@generated'

type Section = {
  id: string
  title: Rich
}

/** ID of the active section: the last heading that has entered or passed the top third of the viewport. */
function useCurrentSection(sections: Section[]): string | undefined {
  const [current, setCurrent] = useState<string>()

  useEffect(() => {
    const headings = sections.flatMap(({ id }) => document.getElementById(id) ?? [])
    const update = () => setCurrent(headings.findLast((h) => h.getBoundingClientRect().top < innerHeight / 3)?.id)

    // Extend the observer root well above the viewport so jump-scrolls past the top still trigger an intersection.
    const observer = new IntersectionObserver(update, { rootMargin: '100000px 0px -66% 0px', threshold: [0, 1] })
    for (const h of headings) observer.observe(h)

    return () => observer.disconnect()
  }, [sections])

  return current
}

/** Table of contents highlighting the active section. */
export function Contents({ sections }: { sections: Section[] }) {
  const current = useCurrentSection(sections)

  return (
    <nav aria-label={m.shell_on_this_page()} className="mb-8">
      <p className="mb-1.5 ps-[calc(0.6rem+3px)] font-hand text-hand-sm leading-tight text-soft">
        {m.shell_on_this_page()}
      </p>
      <ol>
        {sections.map(({ id, title }) => (
          <li key={id}>
            <SectionLink section={{ id, title }} isCurrent={id === current} />
          </li>
        ))}
      </ol>
    </nav>
  )
}

/**
 * Section link routed via `useLinkProps` so the back button tracks section jumps. Uses `<a>` rather than `Link` so
 * it isn't marked as the current page instead of the current section.
 */
function SectionLink({ section, isCurrent }: { section: Section; isCurrent: boolean }) {
  const link = useLinkProps({ to: '.', hash: section.id })

  return (
    <a
      {...link}
      aria-current={isCurrent ? 'true' : undefined}
      className="block border-s-3 border-hair px-2.5 py-[0.32rem] text-sm leading-label text-soft no-underline transition-colors hover:text-ink current:border-part current:text-ink forced-colors:current:border-highlight"
    >
      <RichText text={section.title} />
    </a>
  )
}
