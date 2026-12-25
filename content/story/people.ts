import type { Who } from '#content/types.ts'

/** The people who write the messages. Their names stay the same in every language. */
export const people: Record<Who, { name: string; role: string }> = {
  rafi: { name: 'Rafi', role: 'Backend developer' },
  maya: { name: 'Maya', role: 'Shop owner' },
  ayu: { name: 'Ayu', role: 'Marketing' },
  bima: { name: 'Bima', role: 'Backend developer' },
  tari: { name: 'Tari', role: 'Packing and shipping' },
  pager: { name: 'Shop alarm', role: 'Watches the database' },
}
