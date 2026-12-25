import type { ReactNode } from 'react'

import { Card } from '@/components/ui/card'

/** Card frame wrapping an interactive widget. */
export const Picture = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => (
  <Card id={id} title={title} className="pb-inset [print-color-adjust:exact]">
    <div className="mx-(--pad) grid grid-cols-1 gap-apart">{children}</div>
  </Card>
)
