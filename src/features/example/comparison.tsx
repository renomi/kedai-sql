import { SqlBlock } from '@/components/sql/code'
import { CopyButton } from '@/components/sql/copy-button'
import { Result } from '@/components/sql/result'
import { Paragraphs, RichText } from '@/components/sql/rich-text'
import { Card } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { plain, type Comparison as ComparisonBlock, type ComparisonSide } from '@generated'

/** Comparison block showing a weaker query alongside a better alternative. */
export const Comparison = ({ block }: { block: ComparisonBlock }) => (
  <Card
    id={block.id}
    title={<RichText text={block.title} />}
    tools={<CopyButton what={m.example_better_version()} text={block.better.sql} />}
    className="pb-inset"
  >
    <div className="mx-(--pad) grid grid-cols-1 gap-6">
      <Side side={block.weaker} />
      <Side side={block.better} isBetter />
    </div>
    <div className="mx-(--pad) mt-4 grid gap-2.5 text-base">
      <Paragraphs text={block.why} />
    </div>
  </Card>
)

const Side = ({ side, isBetter = false }: { side: ComparisonSide; isBetter?: boolean }) => (
  <div className="grid grid-cols-1 gap-2">
    <p className={cn('flex items-center gap-1.5 font-bold', isBetter ? 'text-leaf' : 'text-cherry')}>
      <Icon name={isBetter ? 'check' : 'cross'} />
      <span>
        <RichText text={side.tag} />
      </span>
    </p>
    <SqlBlock sql={side.sql} label={plain(side.tag)} />
    {side.recording && (
      <Result result={side.recording} types={false} label={m.example_result_of({ title: plain(side.tag) })} />
    )}
  </div>
)
