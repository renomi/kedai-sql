import { useId } from 'react'

import { CodeBlock, sourceOf } from '@/components/sql/code'
import { CopyButton } from '@/components/sql/copy-button'
import { RichText } from '@/components/sql/rich-text'
import { CardHead } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { type Code, plain, type Prose, type Rich } from '@generated'

import { Note } from './note'

/** Copyable, non-runnable SQL or shell commands that only make sense outside the page. */
export function CodeToCopy({ title, code, text }: { title: Rich; code: Code; text?: Prose }) {
  const id = useId()

  return (
    <article data-card aria-labelledby={`title-${id}`}>
      <CardHead
        id={id}
        title={<RichText text={title} />}
        tools={<CopyButton what={m.story_quoted({ title: plain(title) })} text={sourceOf(code)} />}
        className="min-h-0 pb-[0.3rem]"
      />
      <CodeBlock code={code} label={m.story_code({ title: plain(title) })} />
      {text && <Note text={text} className="mt-near" />}
    </article>
  )
}
