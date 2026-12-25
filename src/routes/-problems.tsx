import { useRouter } from '@tanstack/react-router'
import { type RefObject, useEffect, useRef } from 'react'

import { Button, ButtonLink } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { Page } from '@/layouts/page'
import { postgres } from '@/lib/postgres'
import { reloadAfterClick, reloadIfOutdated } from '@/lib/release'

/** Not-found view for unknown routes; also prerendered as `404.html`. */
export const Lost = () => (
  <Page>
    <h1 tabIndex={-1}>{m.site_lost_title()}</h1>
    <p className="lead">{m.site_lost_text()}</p>
    <p>
      <ButtonLink to="/" variant="primary" size="big">
        {m.site_lost_home()}
      </ButtonLink>
    </p>
  </Page>
)

/**
 * Returns true when a hard reload won't discard reader state: the error page itself has no state and drafts save on
 * navigation, unless the reader navigated back (`title` unmounted) or Postgres holds modified playground tables.
 */
const isNothingToLose = (title: RefObject<HTMLElement | null>) => title.current !== null && !postgres.holdsChanges

/**
 * Route error fallback (e.g., for failed chunk/network loads). Auto-reloads when a newer deployment is detected.
 */
export function Broken() {
  const router = useRouter()
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => void reloadIfOutdated(() => isNothingToLose(title)), [])

  const tryAgain = async () => {
    if (!(await reloadAfterClick(() => isNothingToLose(title)))) await router.invalidate()
  }

  return (
    <Page>
      <title>{`${m.site_broken_title()} · Kedai SQL`}</title>
      <h1 ref={title} tabIndex={-1}>
        {m.site_broken_title()}
      </h1>
      <p className="lead">{m.site_broken_text()}</p>
      <p>
        <Button variant="primary" size="big" onClick={() => void tryAgain()}>
          {m.site_broken_again()}
        </Button>
      </p>
    </Page>
  )
}
