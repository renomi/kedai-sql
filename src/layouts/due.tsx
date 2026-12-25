import { m } from '@/i18n/paraglide/messages'
import { useDueToday } from '@/lib/progress/due'

/**
 * Badge showing the count of reviews due today.
 * Uses `<b>` rather than `<span>` because button styles trim vertical spacing on `<span>` text.
 */
export function Due() {
  const { questions, drills } = useDueToday()
  const count = questions.length + drills.length
  if (count === 0) return null

  return (
    <b
      data-badge
      className="min-w-[1.4em] rounded-full bg-bean px-[0.35em] text-center text-caption leading-normal font-bold text-paper"
    >
      <span className="sr-only">{m.shell_due({ count })}</span>
      <span aria-hidden>{count}</span>
    </b>
  )
}
