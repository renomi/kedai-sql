import { Sql } from '@/components/sql/code'
import { RichText } from '@/components/sql/rich-text'
import { PageLink } from '@/components/ui/page-link'
import { cn } from '@/lib/cn'
/* oxlint-disable jsx-a11y/no-redundant-roles, jsx-a11y/no-interactive-element-to-noninteractive-role --
   On a narrow screen the rows and cells become blocks, and some browsers then forget that this is a table. */
import type { Card, CheatSheet } from '@generated'

const linkClass = 'text-inherit decoration-hair underline-offset-[0.2em] hover:decoration-crema'

/**
 * Multi-column syntax summary grouped by topic.
 * Renders in two columns when wide enough, and stacks each entry's syntax below its label on narrow screens.
 */
export function SyntaxTables({ sections, found }: { sections: CheatSheet['sections']; found: Map<string, number[]> }) {
  const topics = sections.flatMap((section) => {
    const lines = section.cards.flatMap((card) =>
      card.syntax
        .map(({ want, sql }, i) => ({ card, i, want, sql }))
        .filter(({ i }) => found.get(card.id)?.includes(i)),
    )

    return lines.length > 0 ? [{ section, lines }] : []
  })

  return (
    <div className="@container overflow-hidden rounded-[0.65rem] border-mid border-line bg-sheet">
      <div
        className={cn(
          // Offset by 1px so the outer border replaces the top line above the first topic.
          '-mt-px gap-x-px [column-rule:1px_solid_var(--line)]',
          topics.length > 1 && '@split:columns-2 print:columns-2',
        )}
      >
        {topics.map((topic) => (
          <SyntaxTable key={topic.section.id} {...topic} />
        ))}
      </div>
    </div>
  )
}

const SyntaxTable = ({
  section,
  lines,
}: {
  section: CheatSheet['sections'][number]
  /** `i` is the line index on its card. */
  lines: (Card['syntax'][number] & { card: Card; i: number })[]
}) => (
  <div className="break-inside-avoid">
    <p
      id={`syntax-${section.id}`}
      className="border-y border-line bg-sheet-head px-cell-x py-1 text-ui font-bold leading-5 print:bg-transparent print:py-0.5 print:text-[8.5pt]"
    >
      <PageLink to="/cheatsheet" hash={section.id} className={linkClass}>
        <RichText text={section.title} />
      </PageLink>
    </p>
    <table
      role="table"
      aria-labelledby={`syntax-${section.id}`}
      className="w-full table-fixed border-separate border-spacing-0 text-sm leading-5 print:text-[7.5pt] print:leading-normal"
    >
      <tbody role="rowgroup" className="@max-card:block print:table-row-group">
        {lines.map(({ card, i, want, sql }) => (
          <tr
            key={`${card.id}-${i}`}
            role="row"
            className="even:bg-sheet-alt @max-card:block print:table-row print:even:bg-transparent"
          >
            <th
              role="rowheader"
              scope="row"
              className="w-35 py-cell-y ps-cell-x text-start align-top font-normal @max-card:block @max-card:w-auto @max-card:pe-cell-x @max-card:pb-0 print:table-cell print:w-[27%] print:pe-0 print:pb-cell-y"
            >
              <PageLink to="/cheatsheet" hash={card.id} className={linkClass}>
                <RichText text={want} />
              </PageLink>
            </th>
            <td
              role="cell"
              className="py-cell-y ps-2 pe-[0.4rem] align-top @max-card:block @max-card:px-cell-x @max-card:pt-0 @max-card:pb-[0.4rem] print:table-cell print:py-cell-y print:ps-2 print:pe-[0.4rem]"
            >
              {/* Hanging indent (2ch) for both explicit line breaks and wrapped SQL. */}
              <code className="block border-0 bg-transparent p-0 ps-[2ch] indent-[-2ch] text-caption whitespace-pre-wrap print:text-[7pt]">
                <Sql>{sql}</Sql>
              </code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)
