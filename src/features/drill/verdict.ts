import { m } from '@/i18n/paraglide/messages'
import type { MessagePart } from '@/i18n/paraglide/runtime'
import { invariant } from '@/lib/assert'
import type { Difference, Verdict } from '@engine/types'
import type { Drill, Inline, Rich } from '@generated'

type Explanation = {
  title: string
  /** Each item is a paragraph. */
  text: Rich[]
}

/** Translates an engine verdict into localized prose using the drill's authored `feedback`. */
export function explain(verdict: Verdict, feedback: Drill['feedback']): Explanation {
  if (verdict.ok) return { title: m.drill_correct(), text: verdict.reordered ? [[m.drill_reordered()]] : [] }

  const isHidden = 'dataset' in verdict && verdict.dataset === 'hidden'

  return { title: isHidden ? m.drill_almost() : m.drill_not_yet(), text: problem(verdict, feedback) }
}

function problem(verdict: Extract<Verdict, { ok: false }>, feedback: Drill['feedback']): Rich[] {
  switch (verdict.code) {
    case 'empty':
      return [[m.drill_empty()]]
    case 'text-rule':
      return [invariant(feedback.text[verdict.rule], `Check ${verdict.rule} of the text has no feedback.`)]

    case 'postgres-error': {
      const { message: error, line, detail, hint } = verdict.error

      const said =
        verdict.dataset === 'hidden'
          ? [m.drill_only_visible(), ' ', ...feedback.hidden, ' ', ...rich(m.drill_rejected_there.parts({ error }))]
          : rich(line ? m.drill_rejected_at.parts({ line, error }) : m.drill_rejected.parts({ error }))

      return [
        said,
        ...(detail ? [rich(m.drill_error_more.parts({ label: m.ui_error_detail(), text: detail }))] : []),
        ...(hint ? [rich(m.drill_error_more.parts({ label: m.ui_error_hint(), text: hint }))] : []),
      ]
    }

    case 'mismatch': {
      const { dataset, difference } = verdict
      if (dataset === 'visible') return [differs(difference, m.drill_rows_here)]

      return [[m.drill_only_visible(), ' ', ...feedback.hidden, ' ', ...differs(difference, m.drill_rows_there)]]
    }

    case 'half-done':
      return [rich(m.drill_half_done.parts({ after: verdict.after }))]
    case 'wrong-plan':
      return [invariant(feedback.plan, 'A drill that checks the plan needs feedback about it.')]
  }
}

const list = (names: string[]) => names.join(', ')

function differs(d: Difference, rows: (inputs: { what: string }) => string): Rich {
  switch (d.code) {
    case 'no-result':
      return [m.drill_no_result()]
    case 'column-count':
      return rich(m.drill_column_count.parts({ count: d.expected.length, names: list(d.expected), got: d.got }))
    case 'order':
      return [m.drill_order()]

    case 'rows': {
      const missing = d.missing > 0 && m.drill_missing({ count: d.missing })
      const extra = d.extra > 0 && m.drill_extra({ count: d.extra })
      const what = missing && extra ? m.drill_missing_and_extra({ missing, extra }) : missing || extra || ''
      const names = d.expectedColumns

      return [rows({ what }), ...(names ? [' ', ...rich(m.drill_columns_should_be.parts({ names: list(names) }))] : [])]
    }
  }
}

/** Converts message parts with `{#code}` and `{#english}` tags into content `Rich` nodes. */
function rich(parts: MessagePart[]): Rich {
  const out: Rich = []
  let inside: string[] | undefined

  for (const part of parts) {
    if (part.type === 'markup-start') inside = []
    else if (part.type === 'markup-end' && inside) {
      const text = inside.join('')
      out.push(part.name === 'code' ? { t: 'code', text } : ({ t: 'english', c: [text] } satisfies Inline))
      inside = undefined
    } else if (part.type === 'text') (inside ?? out).push(part.value)
  }

  return out
}
