import { Prose } from '@/components/sql/rich-text'
import { cn } from '@/lib/cn'
import type { Prose as ProseData } from '@generated'

/** Block-scoped prose, slightly smaller and tighter than page copy, spanning the full block width. */
export const Note = ({ text, className }: { text: ProseData; className?: string }) => (
  <Prose text={text} className={cn('max-w-none text-base [&>*+*]:mt-near', className)} />
)
