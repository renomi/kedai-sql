import { Tabs } from '@base-ui/react/tabs'

import { RichText } from '@/components/sql/rich-text'
import { TabRow, tabClass } from '@/components/ui/tab-row'
import { cn } from '@/lib/cn'
import type { Walkthrough } from '@generated'

/** Tab bar of step labels; must be rendered inside `Tabs.Root`. */
export const Steps = ({
  steps,
  current,
  labelledBy,
}: {
  steps: Walkthrough['steps']
  current: number
  labelledBy: string
}) => (
  <TabRow current={current} loopFocus={false} aria-labelledby={labelledBy} className="scrollbar-none">
    {steps.map((step, i) => (
      <Tabs.Tab key={i} value={i} className={cn(tabClass, 'flex items-center gap-1.5 px-[0.6rem]')}>
        {/* Screen readers already announce the tab index; hide the decorative step badge. */}
        <b aria-hidden className="inline-grid size-[1.35rem] place-content-center rounded-full border-mid text-caption">
          {i + 1}
        </b>
        <RichText text={step.label} />
      </Tabs.Tab>
    ))}
  </TabRow>
)
