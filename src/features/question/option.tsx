import './question.css'

import { RichText } from '@/components/sql/rich-text'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import type { Rich } from '@generated'

type Mark = 'right' | 'wrong'

const looks = {
  open: 'border-edge aria-disabled:border-hair on:hover:border-line on:hover:bg-well on:active:bg-crema-tint',
  right: 'border-leaf',
  wrong: 'border-cherry',
}

/** Answer choice button. Must not leak correctness in DOM attributes before selection. */
export const Option = ({
  letter,
  text,
  mark,
  isClosed,
  onPick,
}: {
  letter: string
  text: Rich
  mark: Mark | undefined
  /** True when the question is locked against further picks. */
  isClosed: boolean
  onPick: () => void
}) => {
  const isOff = isClosed || mark !== undefined

  return (
    <button
      type="button"
      // Use `aria-disabled` instead of `disabled` so keyboard focus stays on the button.
      aria-disabled={isOff || undefined}
      onClick={isOff ? undefined : onPick}
      className={cn(
        'flex w-full items-baseline gap-[1.05rem] rounded-panel border-mid py-[0.55rem] ps-inset pe-inset-sm text-start leading-normal transition-colors duration-150 aria-disabled:cursor-default',
        // Opt into cap-height vertical centering where `text-box` is supported.
        '*:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:py-[0.95rem]',
        looks[mark ?? 'open'],
        isOff && !mark && 'text-soft',
      )}
    >
      <b
        aria-hidden
        className={cn(
          'relative font-mono text-sm leading-label font-semibold text-soft',
          mark === 'right' && 'text-leaf',
        )}
      >
        {letter}
        {mark && <Pencil mark={mark} />}
      </b>
      <span className="min-w-0">
        <RichText text={text} />
      </span>
      {mark && (
        <span
          className={cn(
            'ms-auto flex-none font-bold whitespace-nowrap',
            mark === 'right' ? 'text-leaf' : 'text-cherry',
          )}
        >
          <Icon
            name={mark === 'right' ? 'check' : 'cross'}
            className="me-0.5 inline-block size-[1.1rem] align-[-0.2em] [&_path]:stroke-3"
          />
          {mark === 'right' ? m.question_mark_right() : m.question_mark_wrong()}
        </span>
      )}
    </button>
  )
}

/** Hand-drawn SVG mark over the option letter: a circle for right answers, a strikethrough for wrong ones. */
const Pencil = ({ mark }: { mark: Mark }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden
    focusable={false}
    className={cn('pencil', mark === 'right' ? 'stroke-leaf' : 'stroke-cherry')}
  >
    <path
      pathLength={1}
      d={mark === 'right' ? 'M21 6C15 1 5 3 3 11s4 12 11 11 10-9 6-15C18 3.5 14 2 10 3' : 'M3 17C9 14 15 10 21 6'}
    />
  </svg>
)
