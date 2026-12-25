import { useEffect, useState } from 'react'

/**
 * Debounces `value` by 600 ms. Used for the cheat-sheet result count so screen readers announce it once typing pauses
 * instead of on every keystroke.
 */
export function useSettled<T>(value: T): T {
  const [settled, setSettled] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), 600)

    return () => clearTimeout(timer)
  }, [value])

  return settled
}
