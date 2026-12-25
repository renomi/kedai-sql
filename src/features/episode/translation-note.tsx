import { m } from '@/i18n/paraglide/messages'
import type { Episode } from '@generated'

/** Top-of-episode banner noting that some passages remain in English. */
export const TranslationNote = ({ missing, total }: Episode['untranslated']) =>
  missing > 0 && (
    <p className="rounded-lg border-mid border-dashed border-line bg-card px-4 py-2.5 text-ui">
      {missing === total ? m.episode_untranslated() : m.episode_partly_translated()}
    </p>
  )
