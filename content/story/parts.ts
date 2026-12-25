import type { PartId } from '#content/types.ts'

/** The parts of the year, in order. Only the code uses the id, so readers never see it. */
export const parts: { id: PartId; title: string }[] = [
  { id: 'warm-up', title: 'Warm-up' },
  { id: 'first-day', title: 'The first day' },
  { id: 'first-month', title: 'The first month' },
  { id: 'busy-days', title: 'Busy days' },
  { id: 'ten-million-orders', title: 'Ten million orders' },
  { id: 'on-your-own', title: 'On your own' },
]
