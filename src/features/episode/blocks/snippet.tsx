import { CodeBlock, sourceOf } from '@/components/sql/code'
import { CopyButton } from '@/components/sql/copy-button'
import { RichText } from '@/components/sql/rich-text'
import { Card } from '@/components/ui/card'
import { m } from '@/i18n/paraglide/messages'
import { type Code, plain, type Prose, type Rich } from '@generated'

import { Note } from './note'

/** Shows the same idea in TypeScript, the reader's working language. */
export const Snippet = ({ id, title, code, text }: { id: string; title: Rich; code: Code; text: Prose }) => (
  <Card
    id={id}
    title={
      <>
        <span className="block font-sans text-sm leading-label font-bold text-sky">{m.story_in_typescript()}</span>{' '}
        <RichText text={title} />
      </>
    }
    tools={<CopyButton what={m.story_quoted({ title: plain(title) })} text={sourceOf(code)} />}
    className="pb-inset"
    headClassName="pt-[0.9rem] pb-[0.3rem]"
  >
    <Note text={text} className="mx-(--pad) mb-[0.7rem]" />
    <CodeBlock code={code} label={plain(title)} className="mx-(--pad)" />
  </Card>
)
