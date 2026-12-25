import { Prose, RichText } from '@/components/sql/rich-text'
import { Drill } from '@/features/drill'
import { Story } from '@/features/episode'
import { Comparison, Example } from '@/features/example'
import { Questions } from '@/features/question'
import { SoundButton } from '@/features/settings'
import { WalkthroughOnDemand } from '@/features/walkthrough/on-demand'
import { Widget } from '@/features/widget'
import type { Block } from '@generated'

/**
 * Dispatches an episode block to its feature component. `isBeforeSections` indicates the block precedes the first
 * section heading.
 */
export function EpisodeBlock({
  block,
  episode,
  isBeforeSections,
}: {
  block: Block
  episode: string
  isBeforeSections: boolean
}) {
  switch (block.t) {
    case 'prose':
      return <Prose text={block.text} />
    case 'heading':
      return (
        <h2 id={block.id} tabIndex={-1}>
          <RichText text={block.title} />
        </h2>
      )
    case 'example':
      return <Example block={block} level={isBeforeSections ? 2 : 3} />
    case 'comparison':
      return <Comparison block={block} />
    case 'walkthrough':
      return <WalkthroughOnDemand block={block} />
    case 'drill':
      return <Drill block={block} />
    case 'questions':
      return (
        <Questions
          items={block.items.map((question) => ({ episode, question }))}
          mix={block.mix}
          perfect={block.perfect && <RichText text={block.perfect} />}
          tools={<SoundButton />}
        />
      )
    case 'widget':
      return <Widget {...block} />
    default:
      return <Story block={block} />
  }
}
