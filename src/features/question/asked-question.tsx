import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { useState } from 'react'

import { SqlBlock } from '@/components/sql/code'
import { Feedback } from '@/components/sql/feedback'
import { Paragraphs, RichText } from '@/components/sql/rich-text'
import { Button } from '@/components/ui/button'
import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { findEpisode, useGuide } from '@/lib/content'
import { focusHere } from '@/lib/focus'
import type { Question } from '@generated'

import { Option } from './option'
import type { Asked } from './round'

/**
 * Single multiple-choice question prompt. First miss shows a hint; second miss reveals the explanation and queues a
 * retry.
 */
export function AskedQuestion({
  asked: { episode, question },
  options,
  number,
  total,
  isReview,
  isLast,
  takesFocus,
  onPick,
  onNext,
  onAskAgain,
}: {
  asked: Asked
  options: Question['options']
  number: number
  total: number
  isReview: boolean
  /** True once every question in the round has been answered correctly. */
  isLast: boolean
  /** Focus the question heading when advancing after the previous action button unmounts. */
  takesFocus: boolean
  onPick: (isRight: boolean) => void
  onNext: () => void
  onAskAgain: () => void
}) {
  const guide = useGuide()

  /** Option indices picked by the reader in order. */
  const [picked, setPicked] = useState<number[]>([])
  const last = options[picked.at(-1) ?? -1]
  const isRight = last?.ok ?? false
  const isClosed = isRight || picked.length > 1

  return (
    <div>
      <fieldset className="min-w-0">
        {/* Float the `<legend>` so browsers lay it out as block-like text above the options rather than on the fieldset border. */}
        <legend
          ref={takesFocus ? focusHere : undefined}
          tabIndex={-1}
          className="float-start mb-apart w-full scroll-my-28 text-lg leading-normal font-semibold text-pretty"
        >
          <span className="mb-1 block text-sm leading-normal font-normal text-soft">
            {isReview
              ? m.question_count_from({ number, total, episode: findEpisode(guide, episode).n })
              : m.question_count({ number, total })}
          </span>{' '}
          <RichText text={question.text} />
        </legend>
        {question.sql && <SqlBlock sql={question.sql} label={m.question_query()} className="clear-both mb-apart" />}
        <div className="clear-both grid grid-cols-1 gap-[0.45rem]">
          {options.map(({ text, ok }, i) => (
            <Option
              key={i}
              letter={'ABCDEF'.charAt(i)}
              text={text}
              mark={picked.includes(i) ? (ok ? 'right' : 'wrong') : undefined}
              isClosed={isClosed}
              onPick={() => {
                setPicked([...picked, i])
                onPick(ok)
              }}
            />
          ))}
        </div>
      </fieldset>
      <div role="status">
        {last &&
          (isRight ? (
            <Feedback key="right" tone="right" title={m.question_right()}>
              <Paragraphs text={question.why} />
            </Feedback>
          ) : (
            <Feedback key={picked.length} tone="wrong" title={isClosed ? m.question_wrong_again() : m.question_wrong()}>
              {isClosed ? (
                <Paragraphs text={question.why} />
              ) : (
                last.hint && (
                  <p>
                    <RichText text={last.hint} />
                  </p>
                )
              )}
              <ReadAgain place={question.read} episode={episode} />
            </Feedback>
          ))}
      </div>
      {isClosed && (
        <p className="mt-4 print:hidden">
          {isRight ? (
            <Button variant="primary" icon="next" onClick={onNext}>
              {isLast ? m.question_finish() : m.question_next()}
            </Button>
          ) : (
            <Button variant="primary" icon="repeat" onClick={onAskAgain}>
              {m.question_ask_again()}
            </Button>
          )}
        </p>
      )}
    </div>
  )
}

/** Link to the episode or section explaining the answer. */
function ReadAgain({ place: { episode, section }, episode: asking }: { place: Question['read']; episode: string }) {
  const message = episode.id === asking ? m.question_place : m.question_place_elsewhere

  return (
    <p>
      {m.question_read_again()}{' '}
      <PageLink to="/episodes/$episodeId" params={{ episodeId: episode.id }} hash={section?.id}>
        {section ? (
          <ParaglideMessage
            message={message}
            inputs={{ episode: episode.n }}
            markup={{ title: () => <RichText text={section.title} /> }}
          />
        ) : (
          m.question_place_start({ episode: episode.n })
        )}
      </PageLink>
    </p>
  )
}
