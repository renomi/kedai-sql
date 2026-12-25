import { createFileRoute } from '@tanstack/react-router'

import { m } from '@/i18n/paraglide/messages'

import { Lost } from './-problems'

/** Prerendered to `404.html` for the static host's unmatched-route fallback. */
export const Route = createFileRoute('/404')({
  head: () => ({
    meta: [
      { title: `${m.site_lost_title()} · Kedai SQL` },
      { name: 'robots', content: 'noindex' },
      // `lostAddress` in src/router.tsx looks for this tag.
      { name: 'prerender-status-code', content: '404' },
    ],
  }),
  component: Lost,
})
