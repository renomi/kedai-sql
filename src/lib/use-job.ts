import { useRef, useState } from 'react'

import { m } from '@/i18n/paraglide/messages'

import { explainFailure, postgres } from './postgres'

export type Job = {
  /** True while a job is in flight; prevents overlapping starts. */
  isBusy: boolean
  /** True once a job exceeds `PATIENCE` (or while Postgres boots) so the UI can show a progress state. */
  isSlow: boolean
  /** Single-line status message for a `Status` live region. */
  status: string
  setStatus: (status: string) => void
  /**
   * Runs `work` and returns its result, or `undefined` if it failed (updating `status`)
   * or was superseded by a newer job or `cancel()`.
   */
  start: <T>(work: () => Promise<T>, label?: string) => Promise<T | undefined>
  /** Abandons the current job and ignores its eventual result. */
  cancel: () => void
}

/**
 * Delay (ms) before showing a running status; most queries finish in 20–50 ms, so immediate
 * indicators would flicker.
 */
const PATIENCE = 200

/** Manages one async query at a time per component with debounced status reporting. */
export function useJob(firstStatus = ''): Job {
  const [isBusy, setBusy] = useState(false)
  const [isSlow, setSlow] = useState(false)
  const [status, setStatus] = useState(firstStatus)
  const latest = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const settle = () => {
    clearTimeout(timer.current)
    setSlow(false)
    setBusy(false)
  }

  async function start<T>(work: () => Promise<T>, label: string = m.engine_running()): Promise<T | undefined> {
    const ticket = ++latest.current
    const isLatest = () => ticket === latest.current

    const sayIt = () => {
      setSlow(true)
      setStatus(postgres.state === 'ready' ? label : m.engine_starting_first())
    }

    clearTimeout(timer.current)
    setBusy(true)

    // Every query is slow until Postgres finishes booting, so announce immediately.
    if (postgres.state === 'ready') timer.current = setTimeout(sayIt, PATIENCE)
    else sayIt()

    try {
      const value = await work()

      return isLatest() ? value : undefined
    } catch (e) {
      if (isLatest()) setStatus(explainFailure(e))

      return undefined
    } finally {
      if (isLatest()) settle()
    }
  }

  const cancel = () => {
    latest.current++
    settle()
  }

  return { isBusy, isSlow, status, setStatus, start, cancel }
}
