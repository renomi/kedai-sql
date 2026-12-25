import { Paragraphs, RichText } from '@/components/sql/rich-text'
import { useGuide } from '@/lib/content'
import type { Prose, Rich, Who } from '@generated'

import { Avatar } from './avatar'

/** Message from a colleague to the reader; consecutive messages tighten spacing to group together. */
export function Message({ who, where, text }: { who: Who; where: Rich; text: Prose }) {
  const { name, role } = useGuide().people[who]

  return (
    <figure data-message className="grid grid-cols-mark items-start gap-apart [[data-message]+&]:mt-4">
      <Avatar who={who} />
      <div className="grid grid-cols-1 gap-[0.35rem] rounded-[0.3rem_1.1rem_1rem_1.2rem] border-2 border-line bg-card px-[1.1rem] pt-3 pb-inset-sm">
        <figcaption className="text-sm text-soft">
          <strong className="me-1.5 text-body text-ink">{name}</strong>{' '}
          <span>
            <RichText text={role} />
            {'\u00a0·'}
          </span>{' '}
          <span>
            <RichText text={where} />
          </span>
        </figcaption>
        <Paragraphs text={text} />
      </div>
    </figure>
  )
}
