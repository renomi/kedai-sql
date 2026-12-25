import type { KeyboardEvent, ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import type { IconName } from '@/components/ui/icon'
import { cn } from '@/lib/cn'
import { useIsMounted, useRunKeys } from '@/lib/platform'
import { warmUp } from '@/lib/postgres'

import { Sql } from './code'

/**
 * Native `<textarea>` layered over a syntax-highlighted `<pre>` mirror. The mirror sizes both layers to fit the SQL,
 * while `Tab` retains normal browser focus navigation.
 */
export function SqlEditor({
  value,
  onChange,
  onRun,
  label,
  ref,
  className,
}: {
  value: string
  onChange: (sql: string) => void
  /** Invoked when the reader presses `Ctrl+Enter` or `⌘+Enter`. */
  onRun: () => void
  label: string
  ref?: React.Ref<HTMLTextAreaElement>
  className?: string
}) {
  const isMounted = useIsMounted()

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return

    if (e.metaKey || e.ctrlKey) {
      e.preventDefault()
      onRun()

      return
    }

    if (e.shiftKey || e.altKey) return

    // Preserve current line's leading-space indentation on Enter.
    const area = e.currentTarget
    const before = area.value.slice(0, area.selectionStart)
    const line = before.slice(before.lastIndexOf('\n') + 1)
    const indent = line.search(/[^ ]|$/)
    if (indent === 0) return

    e.preventDefault()
    insert(area, `\n${' '.repeat(indent)}`)
  }

  return (
    <div
      className={cn(
        'fade-edges overflow-x-auto rounded-panel border-mid border-line bg-code-paper scrollbar-thin focus-within:outline-3 focus-within:outline-offset-1 focus-within:outline-sky',
        '[&_:is(pre,textarea)]:min-h-18 [&_:is(pre,textarea)]:px-4 [&_:is(pre,textarea)]:py-[0.85rem] [&_:is(pre,textarea)]:text-sm/[1.6] [&_:is(pre,textarea)]:whitespace-pre [&_:is(pre,textarea)]:[grid-area:1/1]',
        // Keep `text-base` on small screens so iOS doesn't zoom on focus.
        'max-sm:[&_:is(pre,textarea)]:px-3 max-sm:[&_:is(pre,textarea)]:text-base/[1.6]',
        // Wrap long lines in print view by hiding the non-wrapping textarea and showing the `<pre>` mirror.
        'print:[&_pre]:whitespace-pre-wrap print:[&_textarea]:hidden',
        className,
      )}
    >
      <div className="grid w-max min-w-full print:w-auto">
        <pre aria-hidden className="forced-colors:invisible">
          <Sql>{value}</Sql>
          {'\n'}
        </pre>
        <textarea
          ref={ref}
          name="sql"
          aria-label={label}
          value={value}
          // Pre-warm Postgres only on actual edits, not on passive Tab focus or touch scroll.
          onChange={(e) => {
            warmUp()
            onChange(e.target.value)
          }}
          // Stay read-only until hydration so pre-hydration keystrokes aren't lost.
          readOnly={!isMounted}
          onKeyDown={onKeyDown}
          rows={1}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="size-full resize-none overflow-hidden text-transparent caret-ink outline-none selection:bg-sky/32 selection:text-transparent forced-colors:text-canvas-text"
        />
      </div>
    </div>
  )
}

/** A button that does the same as Ctrl or ⌘ with Enter in the editor. Its tip shows these keys. */
export function RunButton({
  isBusy,
  onRun,
  icon = 'play',
  children,
}: {
  isBusy: boolean
  onRun: () => void
  icon?: IconName
  children: ReactNode
}) {
  const runKeys = useRunKeys()

  return (
    <Button
      variant="primary"
      icon={icon}
      tip={runKeys}
      aria-keyshortcuts="Meta+Enter Control+Enter"
      aria-disabled={isBusy}
      onClick={() => {
        if (!isBusy) onRun()
      }}
      // Ignore touch pointers, which fire `pointerenter` during scrolling.
      onPointerEnter={(e) => {
        if (e.pointerType !== 'touch') warmUp()
      }}
    >
      {children}
    </Button>
  )
}

/** Inserts `text` at the cursor via `execCommand` to preserve the native undo stack, with a `setRangeText` fallback. */
function insert(area: HTMLTextAreaElement, text: string): void {
  if (document.execCommand('insertText', false, text)) return

  area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end')
  area.dispatchEvent(new Event('input', { bubbles: true }))
}
