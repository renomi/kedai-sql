import { ParaglideMessage } from '@inlang/paraglide-js-react'
import type { ReactNode } from 'react'

import { Cup } from '@/components/sql/cup'
import { Button } from '@/components/ui/button'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { focusHere } from '@/lib/focus'

type EndProps = {
  total: number
  /** Count of questions that took more than one attempt. */
  late: number
  /** True if the round was just completed; false if restored from an earlier visit. */
  isLive: boolean
  isReview: boolean
  perfect?: ReactNode
  onRepeat: () => void
}

/** End-of-round summary showing score, coffee cup fill, and scheduled reviews. */
export const RoundEnd = (props: EndProps) => {
  const { total, late, isLive, isReview, onRepeat } = props

  return (
    <div className="grid justify-items-start gap-2.5 @lg:grid-cols-mark-end @lg:gap-x-6">
      {/* Cup fill represents the share of first-try correct answers. */}
      <Cup full={(total - late) / total} isLive={isLive} className="@lg:col-start-2 @lg:row-span-3 @lg:self-center" />
      <p
        ref={isLive ? focusHere : undefined}
        tabIndex={-1}
        className="scroll-my-28 font-hand text-hand-xl leading-heading text-balance outline-none @lg:col-start-1 @lg:self-end"
      >
        <Headline {...props} />
      </p>
      <WhatComesBack {...props} />
      {!isReview && (
        <Button icon="repeat" className="mt-[0.35rem] @lg:col-start-1 print:hidden" onClick={onRepeat}>
          {m.question_repeat_all()}
        </Button>
      )}
    </div>
  )
}

function Headline({ total, late, isLive, perfect }: EndProps) {
  if (!isLive) return m.question_end_answered({ count: total })
  if (late > 0) return m.question_end_late({ right: total - late, total })

  return perfect ?? m.question_end_perfect({ count: total })
}

/** Notice explaining that missed questions will return for review. */
function WhatComesBack({ total, late, isLive, isReview }: EndProps) {
  if (late === 0 && !isReview) return null

  const text = isReview ? (
    late > 0 ? (
      m.question_review_missed({ count: late })
    ) : (
      m.question_review_passed({ count: total })
    )
  ) : (
    <ParaglideMessage
      message={isLive ? m.question_missed_tomorrow : m.question_missed_come_back}
      inputs={{ count: late }}
      markup={{ link: ({ children }) => <PageLink to="/practice">{children}</PageLink> }}
    />
  )

  return <p className="@lg:col-start-1">{text}</p>
}
