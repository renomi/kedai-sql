import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { cue } from '@/lib/sound'

/** Copies `text` to the clipboard. `what` differentiates the button's accessible label across the page. */
export function CopyButton({ what, text }: { what: string; text: string }) {
  const [said, setSaid] = useState<'copied' | 'refused' | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // VoiceOver suppresses consecutive identical status messages; alternate a trailing non-breaking space so every copy
  // announces.
  const [times, setTimes] = useState(0)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    clearTimeout(timer.current)

    try {
      await navigator.clipboard.writeText(text)
      cue('copy')
      setSaid('copied')
      setTimes((n) => n + 1)
    } catch {
      setSaid('refused')
    }

    timer.current = setTimeout(() => setSaid(null), 2000)
  }

  return (
    <span className="relative inline-flex">
      <Button
        icon={said === 'copied' ? 'check' : 'copy'}
        label={m.ui_copy({ what })}
        tip={m.ui_tip_copy()}
        onClick={() => void copy()}
      />
      <span
        role="status"
        className="absolute inset-e-0 top-[calc(100%+0.25rem)] z-3 w-max max-w-56 rounded-lg bg-ink text-sm text-paper not-empty:px-[0.7rem] not-empty:py-[0.3rem]"
      >
        {said === 'copied' && m.ui_copied() + (times % 2 ? '' : '\u00a0')}
        {said === 'refused' && m.ui_copy_refused()}
      </span>
    </span>
  )
}
