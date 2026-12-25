import { Tabs } from '@base-ui/react/tabs'
import { type ReactNode, useState } from 'react'

import { TabRow, tabClass } from '@/components/ui/tab-row'

type TabItem = {
  label: ReactNode
  content: ReactNode
}

/**
 * Tabbed card body with arrow-key tab navigation. Only the active panel stays mounted, so returning to a tab resets
 * its state.
 */
export function TabbedCard({
  items,
  labelledBy,
  onValueChange,
}: {
  items: TabItem[]
  /** ID of the card's title element for `aria-labelledby`. */
  labelledBy: string
  onValueChange: (value: number) => void
}) {
  const [current, setCurrent] = useState(0)

  return (
    <Tabs.Root
      value={current}
      onValueChange={(next: number) => {
        setCurrent(next)
        onValueChange(next)
      }}
    >
      <TabRow current={current} aria-labelledby={labelledBy}>
        {items.map((item, i) => (
          <Tabs.Tab key={i} value={i} className={tabClass}>
            {item.label}
          </Tabs.Tab>
        ))}
      </TabRow>
      {items.map((item, i) => (
        <Tabs.Panel key={i} value={i}>
          {item.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}
