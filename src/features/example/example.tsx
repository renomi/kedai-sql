import { useRef, useState } from 'react'

import { CopyButton } from '@/components/sql/copy-button'
import { OpenInPlayground } from '@/components/sql/open-in-playground'
import { Result, summary } from '@/components/sql/result'
import { RichText } from '@/components/sql/rich-text'
import { RunButton, SqlEditor } from '@/components/sql/sql-editor'
import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { useGuide } from '@/lib/content'
import { postgres } from '@/lib/postgres'
import { cue } from '@/lib/sound'
import { useJob } from '@/lib/use-job'
import { plain, type Example as ExampleBlock, type RunResult } from '@generated'

import { Knob } from './knob'
import { TabbedCard } from './tabbed-card'

/** Editable SQL example with a recorded result and optional tabbed presets. */
export function Example({ block, level }: { block: ExampleBlock; level?: 2 | 3 }) {
  const { id, title, presets } = block

  // Lifted editor SQL so the card header tools act on the current text.
  const [sql, setSql] = useState(() => originalOf(block, 0))
  const what = m.example_sql_of({ title: plain(title) })
  const tab = (i: number) => <Preset key={i} block={block} index={i} sql={sql} setSql={setSql} />

  return (
    <Card
      id={id}
      title={<RichText text={title} />}
      level={level}
      tools={
        <>
          <CopyButton what={what} text={sql} />
          <OpenInPlayground what={what} sql={sql} setup={block.setup} />
        </>
      }
    >
      {presets.length === 1 ? (
        tab(0)
      ) : (
        <TabbedCard
          labelledBy={`title-${id}`}
          onValueChange={(i) => setSql(originalOf(block, i))}
          items={presets.map((preset, i) => ({ label: <RichText text={preset.label} />, content: tab(i) }))}
        />
      )}
    </Card>
  )
}

const presetAt = ({ id, presets }: ExampleBlock, index: number) =>
  invariant(presets[index], `The example “${id}” has no preset ${index}.`)

/** Returns the preset's authored SQL with the knob placeholder filled in. */
function originalOf(block: ExampleBlock, index: number, value = block.knob?.value ?? ''): string {
  const { knob } = block
  const { sql } = presetAt(block, index)

  return knob ? sql.replaceAll(`{{${knob.id}}}`, () => value) : sql
}

type Shown = {
  result: RunResult
  /** True when triggered by a reader action rather than initial load. */
  isNew: boolean
  /** True when the result comes from the authored query rather than reader edits. */
  isOriginal: boolean
}

/** Single query preset; resets to its initial state whenever its tab is opened. */
function Preset({
  block,
  index,
  sql,
  setSql,
}: {
  block: ExampleBlock
  index: number
  sql: string
  setSql: (sql: string) => void
}) {
  const { knob, setup } = block
  const preset = presetAt(block, index)
  const title = plain(block.title)
  const recorded = m.example_recorded({ version: useGuide().postgres })
  const editor = useRef<HTMLTextAreaElement>(null)
  const output = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState(knob?.value ?? '')

  // Displayed result; undefined until the reader reveals a guess-first prompt or runs the query.
  const [shown, setShown] = useState<Shown | undefined>(
    preset.ask ? undefined : { result: preset.recording, isNew: false, isOriginal: true },
  )

  const job = useJob(preset.ask ? '' : recorded)
  const original = originalOf(block, index, value)

  const run = async (text = sql, param = value) => {
    const result = await job.start(() =>
      postgres.run('example', text, { fresh: true, setup, params: preset.bind && knob ? [param] : undefined }),
    )

    if (!result) return

    cue(result.statements.some((s) => s.error !== undefined) ? 'error' : 'query')
    setShown({ result, isNew: true, isOriginal: text === originalOf(block, index, param) })
    job.setStatus(summary(result))
  }

  const runWhenIdle = () => {
    if (!job.isBusy) void run()
  }

  const showRecording = (isNew: boolean) => {
    setShown({ result: preset.recording, isNew, isOriginal: true })
    job.setStatus(recorded)
  }

  const turnKnob = (next: string) => {
    setValue(next)
    setSql(originalOf(block, index, next))
  }

  const undo = () => {
    job.cancel()
    setSql(original)
    editor.current?.focus()
    if (value !== knob?.value && knob) void run(original)
    else if (preset.ask) {
      setShown(undefined)
      job.setStatus('')
    } else showRecording(false)
  }

  return (
    <div className="grid grid-cols-1 gap-apart px-(--pad) pt-4 pb-inset">
      {knob && (
        <Knob
          id={block.id}
          label={knob.label}
          options={knob.options ?? []}
          value={value}
          onChange={turnKnob}
          onRun={runWhenIdle}
          onPick={(option) => {
            turnKnob(option)
            void run(originalOf(block, index, option), option)
          }}
        />
      )}
      <SqlEditor ref={editor} value={sql} onChange={setSql} onRun={runWhenIdle} label={m.example_editor({ title })} />
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <RunButton isBusy={job.isBusy} onRun={() => void run()}>
          {m.ui_run()}
        </RunButton>
        <Status isWaiting={job.isSlow} className="flex-1">
          {job.status}
        </Status>
        {/* Appears on the first edit without shifting existing controls; collapses to icon-only beside the status on
            small screens. */}
        {sql !== original && (
          <Button
            variant="quiet"
            icon="reset"
            className="max-sm:relative max-sm:min-w-10 max-sm:border-hair max-sm:px-2 max-sm:[&>span]:sr-only"
            onClick={undo}
          >
            {m.example_undo()}
          </Button>
        )}
      </div>
      <div ref={output} tabIndex={-1} className="outline-none empty:hidden">
        {shown ? (
          <Result
            key={String(shown.isNew)}
            result={shown.result}
            label={m.example_result_of({ title })}
            isNew={shown.isNew}
          />
        ) : (
          preset.ask && (
            // Ungraded prediction prompt; styled differently from end-of-episode questions on purpose.
            <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 border-s-3 border-hair py-0.5 ps-4">
              <p className="flex-[1_1_16rem]">
                <strong>{m.example_guess_first()}</strong> <RichText text={preset.ask} />
              </p>
              <Button
                size="small"
                icon="next"
                onClick={() => {
                  showRecording(true)

                  // Move focus to the revealed result because clicking this button removes it.
                  requestAnimationFrame(() => output.current?.focus({ preventScroll: true }))
                }}
              >
                {m.example_show_result()}
              </Button>
            </div>
          )
        )}
      </div>
      {/* The note describes the original query's result, so hide it after reader edits. */}
      {shown?.isOriginal && preset.note && (
        <p className="text-base">
          <RichText text={preset.note} />
        </p>
      )}
    </div>
  )
}
