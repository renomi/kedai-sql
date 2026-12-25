import { ShikiMagicMovePrecompiled } from '@shikijs/magic-move/react'

import { Scroller } from '@/components/ui/scroller'
import { m } from '@/i18n/paraglide/messages'
import { useIsCalm } from '@/lib/motion'
import type { KeyedTokensInfo, Walkthrough } from '@generated'

const MOVEMENT = {
  duration: 420,
  delayMove: 0.15,
  delayEnter: 0.5,
  easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)',
  animateContainer: false,
  containerStyle: false,
}

/** Recolors inactive tokens to `--quiet` instead of lowering opacity, keeping contrast legible. */
const quieten = (code: KeyedTokensInfo): KeyedTokensInfo => ({
  ...code,
  tokens: code.tokens.map(({ htmlStyle, color, ...token }) => {
    if (!color) return token

    const isLit = typeof htmlStyle === 'object' && htmlStyle['--dim'] === '1'

    return { ...token, color: isLit ? color : 'var(--quiet)' }
  }),
})

/** SQL display for a step; tokens animate into their new positions when stepping through the walkthrough. */
export function StepCode({
  steps,
  current,
  sql,
  hasMoved,
  className,
}: {
  steps: Walkthrough['steps']
  current: number
  /** SQL text for the active step. */
  sql: string
  /**
   * False until the reader switches steps. Initial render still triggers Magic Move's mount pass even under reduced
   * motion, though no tokens move.
   */
  hasMoved: boolean
  className?: string
}) {
  const isCalm = useIsCalm()
  const codes = steps.map((s) => quieten(s.code))

  return (
    <Scroller label={m.walkthrough_query()} className={className}>
      {/* Plain copy for screen readers so they do not stop on every animated token. */}
      <pre className="sr-only select-none">
        <code>{sql}</code>
      </pre>
      <div aria-hidden className="w-max min-w-full">
        <ShikiMagicMovePrecompiled steps={codes} step={current} animate={!hasMoved || !isCalm} options={MOVEMENT} />
      </div>
    </Scroller>
  )
}
