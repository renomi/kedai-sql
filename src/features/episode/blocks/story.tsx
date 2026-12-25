import { TextTable } from '@/components/sql/text-table'
import type { Block } from '@generated'

import { CodeToCopy } from './code-to-copy'
import { Debt } from './debt'
import { Docs } from './docs'
import { Idea } from './idea'
import { Message } from './message'
import { Plan } from './plan/plan'
import { Snippet } from './snippet'
import { Trace } from './trace'

type StoryBlock = Extract<
  Block,
  { t: 'message' | 'idea' | 'debt' | 'table' | 'code' | 'snippet' | 'plan' | 'trace' | 'docs' }
>

/** Renders read-only episode blocks (non-interactive story and reference content). */
export function Story({ block }: { block: StoryBlock }) {
  switch (block.t) {
    case 'message':
      return <Message {...block} />
    case 'idea':
      return <Idea {...block} />
    case 'debt':
      return <Debt {...block} />
    case 'table':
      return <TextTable {...block} />
    case 'code':
      return <CodeToCopy {...block} />
    case 'snippet':
      return <Snippet {...block} />
    case 'plan':
      return <Plan {...block} />
    case 'trace':
      return <Trace {...block} />
    case 'docs':
      return <Docs {...block} />
  }
}
