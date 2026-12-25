import { Prose } from '@/components/sql/rich-text'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import type { Prose as ProseData } from '@generated'

/** Shortcut callout: `planted` marks where the shop takes it; `paid` marks the later episode where it pays for it. */
export const Debt = ({ kind, text }: { kind: 'planted' | 'paid'; text: ProseData }) => (
  <div
    role="note"
    className={cn(
      'rounded-[0.4rem] border-2 border-dashed bg-card px-5 pt-4 pb-[1.1rem] print:break-inside-avoid',
      kind === 'paid' ? 'border-leaf' : 'border-bean',
    )}
  >
    <p className={cn('mb-[0.3rem] font-hand text-hand-md leading-hand', kind === 'paid' ? 'text-leaf' : 'text-bean')}>
      {kind === 'paid' ? m.story_debt_paid() : m.story_debt_planted()}
    </p>
    <Prose text={text} className="max-w-none" />
  </div>
)
