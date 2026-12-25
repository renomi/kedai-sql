import { ParaglideMessage } from '@inlang/paraglide-js-react'
import { useState } from 'react'

import { PageLink } from '@/components/ui/page-link'
import { m } from '@/i18n/paraglide/messages'
import { invariant } from '@/lib/assert'
import { useGuide } from '@/lib/content'
import { useIsProgressLoaded } from '@/stores/loading'
import { useSolvedDrillCount } from '@/stores/progress'

import { BackupProgress, type LastChange } from './backup-progress'
import { DrillList } from './drill-list'
import { Reviews } from './reviews'
import { StartOver } from './start-over'

/** Practice landing page: due reviews, full drill list, progress backup, and reset controls. */
export function PracticePage() {
  const [last, setLast] = useState<LastChange>()

  return (
    <>
      <h1 tabIndex={-1}>{m.site_practice()}</h1>
      <p className="lead">{m.practice_lead()}</p>
      <SolvedCount />
      <Reviews />
      <h2>{m.practice_all_drills()}</h2>
      <DrillList />
      <h2>{m.practice_backup()}</h2>
      <BackupProgress last={last} setLast={setLast} />
      <h2>{m.practice_start_over()}</h2>
      <StartOver isDeleted={last === 'deleted'} onDelete={() => setLast('deleted')} />
    </>
  )
}

function SolvedCount() {
  const { episodes, counts } = useGuide()
  const first = invariant(episodes[0], 'The guide has no episodes.')
  const isLoaded = useIsProgressLoaded()
  const solved = useSolvedDrillCount(episodes.flatMap((e) => e.drills.map(({ id }) => id)))

  // Reserve line height until saved progress loads to prevent layout shift.
  if (!isLoaded) return <p aria-hidden>{'\u00a0'}</p>

  return (
    <p>
      {solved > 0 ? (
        m.practice_solved({ solved, total: counts.drills })
      ) : (
        <ParaglideMessage
          message={m.practice_none_solved}
          markup={{
            link: ({ children }) => (
              <PageLink to="/episodes/$episodeId" params={{ episodeId: first.id }}>
                {children}
              </PageLink>
            ),
          }}
        />
      )}
    </p>
  )
}
