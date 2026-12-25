import { type RefObject, useLayoutEffect, useState } from 'react'

/** Table layout mode: `tight` reduces font size and column spacing; `cards` renders each row as a card. */
type Fit = 'table' | 'tight' | 'cards'

/**
 * Measures which layout fits without horizontal overflow (`table` -> `tight` -> `cards`).
 * Runs synchronously before paint so intermediate states are never visible.
 */
function measure(frame: HTMLElement): Fit {
  const table = frame.querySelector('table')
  const room = table?.parentElement
  if (!table || !room) return 'table'

  const before = frame.dataset.fit

  const fits = (fit: Fit) => {
    frame.dataset.fit = fit

    return table.offsetWidth <= room.clientWidth
  }

  const mayChange = () => getComputedStyle(table).getPropertyValue('--cards') === 'yes'
  const found = fits('table') || !mayChange() ? 'table' : fits('tight') ? 'tight' : 'cards'
  frame.dataset.fit = before

  return found
}

/**
 * Selects the widest readable layout (`table`, `tight`, or `cards`) for a results table.
 * Preserves tabular layout whenever possible; only tables opted in via `--cards: yes` in `sheet.css`
 * collapse to `tight` or `cards` on narrow screens. Re-measures whenever `content` changes.
 */
export function useFit(frame: RefObject<HTMLElement | null>, content: unknown): Fit {
  const [fit, setFit] = useState<Fit>('table')

  useLayoutEffect(() => {
    const node = frame.current
    if (!node) return

    let width = -1

    // Re-measure only on width changes; switching to `cards` increases height and must not re-trigger measurement.
    const check = () => {
      if (node.clientWidth === 0 || node.clientWidth === width) return

      width = node.clientWidth
      setFit(measure(node))
    }

    const again = () => {
      width = -1
      check()
    }

    check()
    const observer = new ResizeObserver(check)
    observer.observe(node)

    // Re-measure once web fonts finish loading in case initial measurement used fallback metrics.
    document.fonts.addEventListener('loadingdone', again)

    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone', again)
    }
  }, [frame, content])

  return fit
}
