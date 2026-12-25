import { Collapsible } from '@base-ui/react/collapsible'
import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { useRef, useState } from 'react'

import { CopyButton } from '@/components/sql/copy-button'
import { Result, summary } from '@/components/sql/result'
import { RunButton, SqlEditor } from '@/components/sql/sql-editor'
import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { useGuide } from '@/lib/content'
import { EngineError, postgres } from '@/lib/postgres'
import { cue } from '@/lib/sound'
import { useJob } from '@/lib/use-job'
import { useCanBringBack, useDraftActions, usePlaygroundDraft } from '@/stores/drafts'
import { usePlaygroundStart, useUiActions } from '@/stores/ui'
import type * as Data from '@generated'

import { Tables } from './tables'

/** Default preview query run when the reader selects a table. */
const lookInto = (table: string): string => `SELECT * FROM ${table} ORDER BY 1 LIMIT 20;`

/** Free-form SQL playground backed by an isolated data copy that persists changes until reset. */
export function PlaygroundPage({ playground: { sql: example, tables } }: { playground: Data.Playground }) {
  const { postgres: version } = useGuide()
  const start = `${m.playground_start().replaceAll(/^/gm, '-- ')}\n${example}`
  const sql = usePlaygroundDraft() ?? start
  const canBringBack = useCanBringBack()
  const { bringBack, putInPlayground, typeInPlayground } = useDraftActions()
  const playgroundStart = usePlaygroundStart()
  const { forgetPlaygroundStart, rememberPlaygroundStart } = useUiActions()
  const [result, setResult] = useState<Data.RunResult>()
  const [isShowingTables, setIsShowingTables] = useState(false)
  const job = useJob()
  const card = useRef<HTMLElement>(null)
  const editor = useRef<HTMLTextAreaElement>(null)

  /**
   * Rewrites timeout/crash errors to note that Postgres stopped and changes were lost, unless Postgres failed at
   * startup before any state existed.
   */
  const explainLoss = (e: unknown): never => {
    if (!(e instanceof EngineError) || e.isAtStart) throw e

    forgetPlaygroundStart()
    throw new Error(e.kind === 'timeout' ? m.playground_stopped() : m.playground_crashed())
  }

  const run = async (text = sql) => {
    const next = await job.start(() => postgres.run('playground', text).catch(explainLoss))
    if (!next) return

    cue(next.statements.some((s) => s.error !== undefined) ? 'error' : 'query')
    // Detect if Postgres restarted since the last playground run (e.g. after a timeout on another page).
    const isLost = playgroundStart !== null && playgroundStart !== postgres.starts
    rememberPlaygroundStart(postgres.starts)
    setResult(next)
    job.setStatus(isLost ? m.playground_restarted() : summary(next))
  }

  const reset = async () => {
    const isDone = await job.start(async () => {
      await postgres.reset('playground')

      return true
    }, m.playground_resetting())

    if (!isDone) return

    rememberPlaygroundStart(postgres.starts)
    setResult(undefined)
    job.setStatus(m.playground_reset_done())
  }

  const bringBackMine = () => {
    bringBack()
    job.setStatus('')
    editor.current?.focus()
  }

  const showTable = (table: string) => {
    // Collapse the table list to leave room for the query result.
    setIsShowingTables(false)
    putInPlayground(lookInto(table))
    void run(lookInto(table))

    // On coarse-pointer devices, avoid focusing the editor so the virtual keyboard does not cover the new result.
    const target = matchMedia('(pointer: coarse)').matches ? card : editor
    target.current?.focus({ preventScroll: true })
    if (card.current && card.current.getBoundingClientRect().top < 0) card.current.scrollIntoView()
  }

  return (
    <>
      <h1>{m.playground_title()}</h1>
      <p className="lead">
        <ParaglideMessage
          message={m.playground_lead}
          inputs={{ version }}
          markup={{ code: ({ children }) => <code>{children}</code> }}
        />
      </p>
      <section
        ref={card}
        tabIndex={-1}
        data-card
        aria-label={m.playground_label()}
        className="@container grid scroll-mt-22 grid-cols-1 gap-apart rounded-wobble border-mid border-sheet-line bg-card p-inset outline-none max-sm:p-[0.8rem] forced-colors:border-2"
      >
        <SqlEditor
          ref={editor}
          value={sql}
          onChange={(next) => typeInPlayground(next, start)}
          onRun={() => {
            if (!job.isBusy) void run()
          }}
          label={m.playground_editor()}
          className="[&_:is(pre,textarea)]:min-h-46 sm:[&_:is(pre,textarea)]:min-h-56"
        />
        <Collapsible.Root open={isShowingTables} onOpenChange={setIsShowingTables} className="print:hidden">
          <div className="flex flex-wrap items-center gap-2 *:aria-disabled:opacity-60 *:aria-disabled:delay-200">
            <RunButton isBusy={job.isBusy} onRun={() => void run()}>
              {m.ui_run()}
            </RunButton>
            <Collapsible.Trigger
              render={
                <Button icon="table" iconEnd="down">
                  {m.playground_tables()}
                </Button>
              }
            />
            <Button
              icon="reset"
              aria-disabled={job.isBusy}
              onClick={() => {
                if (!job.isBusy) void reset()
              }}
            >
              {m.playground_reset()}
            </Button>
            {canBringBack && (
              <Button variant="quiet" icon="back" className="max-sm:border-hair" onClick={bringBackMine}>
                {m.playground_bring_back()}
              </Button>
            )}
            <span className="ms-auto -me-3">
              <CopyButton what={m.playground_the_sql()} text={sql} />
            </span>
          </div>
          {/* Expand below the editor so the reader can look up columns while typing; `hiddenUntilFound` keeps collapsed
              columns searchable via browser Find. */}
          <Collapsible.Panel
            hiddenUntilFound
            className="h-(--collapsible-panel-height) overflow-clip transition-[height] duration-200 ease-settle data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none"
          >
            <div className="pt-apart">
              <Tables tables={tables} onLookInto={showTable} />
            </div>
          </Collapsible.Panel>
        </Collapsible.Root>
        {/* Take an empty status out of grid flow so it does not add an empty row gap. */}
        <Status isWaiting={job.isSlow} className="empty:absolute">
          {job.status}
        </Status>
        {result && <Result result={result} isNew />}
      </section>
    </>
  )
}
