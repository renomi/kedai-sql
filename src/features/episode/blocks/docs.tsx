import { RichText } from '@/components/sql/rich-text'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import type { Rich } from '@generated'

/** Reference links to the manual; prints full URLs alongside labels because links aren't clickable on paper. */
export const Docs = ({ links }: { links: { label: Rich; href: string }[] }) => (
  <nav aria-label={m.story_docs()} className="border-t-2 border-dashed border-hair pt-5 print:break-inside-avoid">
    <p className="font-hand text-2xl leading-hand">{m.story_read_more()}</p>
    <ul className="mt-1.5 flex flex-wrap gap-x-6 gap-y-[0.3rem]">
      {links.map(({ label, href }) => (
        <li key={href}>
          <a
            href={href}
            target="_blank"
            rel="noopener"
            className="inline-flex min-h-7 items-center wrap-anywhere gap-[0.3rem] print:inline print:after:content-['_('_attr(href)_')']"
          >
            <span>
              <RichText text={label} />
            </span>
            <Icon name="external" className="size-[0.95rem] print:hidden" />
          </a>
        </li>
      ))}
    </ul>
  </nav>
)
