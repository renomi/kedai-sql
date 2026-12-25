import type { CSSProperties } from 'react'

import { cn } from '@/lib/cn'

/** Splits a plan line into its step, `(cost=… rows=…)` estimate, and `(actual …)` / `(never …)` execution stats. */
const STEP = /^(.*?)(?:\s+(\(cost=[^)]*\)))?(?:\s+(\((?:actual|never)[^)]*\)))?$/

const Figures = ({ text }: { text: string }) => {
  const rows = /\brows=[\d.]+/.exec(text)

  return (
    <span className="block ps-[calc(var(--name)*1ch)] text-soft">
      {rows ? (
        <>
          {text.slice(0, rows.index)}
          <b className="text-ink">{rows[0]}</b>
          {text.slice(rows.index + rows[0].length)}
        </>
      ) : (
        text
      )}
    </span>
  )
}

/**
 * Formats a Postgres query plan with cost and actual parentheticals stacked on separate lines so estimated and actual
 * row counts align vertically without altering the underlying text.
 * `pins` maps line indices to annotation numbers; `data-line` attributes expose each index for `Plan`.
 */
export const PlanText = ({ lines, pins }: { lines: string[]; pins?: Map<number, number> }) => (
  <pre className="px-4 py-[0.85rem] text-caption leading-[1.7] whitespace-pre-wrap [--deep:1ch] @max-card:[--deep:0.45ch]">
    {lines.map((line, i) => {
      const [, step = line, guess, real] = STEP.exec(line.trim()) ?? []
      const isLong = guess !== undefined && real !== undefined
      const pin = pins?.get(i)

      return (
        <span
          key={i}
          data-line={i}
          style={{ '--in': line.search(/\S|$/), '--name': step.startsWith('->') ? 4 : 2 } as CSSProperties}
          className={cn(
            '-mx-4 grid grid-cols-1 px-4',
            isLong && i > 0 && 'pt-[0.3rem]',
            // First grid column holds annotation pin numbers.
            pins && 'grid-cols-[1.95rem_minmax(0,1fr)] border-s-4 border-transparent ps-2',
            pin && 'border-crema bg-crema-tint',
          )}
        >
          {pins && (pin ? <Pin n={pin} /> : <span />)}
          <span className="ps-[calc(var(--in)*var(--deep)+2ch)] indent-[-2ch] wrap-anywhere">
            {step}
            {isLong ? (
              <>
                <Figures text={guess} />
                <Figures text={real} />
              </>
            ) : (
              // A single parenthetical fits inline next to its step.
              (guess ?? real) && ` ${guess ?? real}`
            )}
          </span>
        </span>
      )
    })}
  </pre>
)

/** Numbered badge linking a plan line to its annotation. */
export const Pin = ({ n, className }: { n: number; className?: string }) => (
  <b
    className={cn(
      'size-[1.45rem] rounded-full bg-crema text-center font-sans text-caption leading-[1.45rem] font-bold text-card',
      className,
    )}
  >
    {n}
  </b>
)
