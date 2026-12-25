import { Dialog } from '@base-ui/react/dialog'
import { useRef, useState } from 'react'

import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { DialogBox } from '@/components/ui/popup'
import { m } from '@/i18n/paraglide/messages'
import { getLocale } from '@/i18n/paraglide/runtime'
import { takeFocus } from '@/lib/focus'
import { readBackup, restoreBackup, writeBackup } from '@/stores/backup'

/**
 * Most recent progress-wide change. Only one status message is shown so restoring progress clears a prior deletion
 * notice, and vice versa.
 */
export type LastChange = 'restored' | 'unsaved' | 'unreadable' | 'deleted'

function download() {
  const link = document.createElement('a')
  link.download = 'kedai-sql-progress.json'

  // Keep the object URL after click() because the browser may read the blob later; the file is small and freed on unload.
  link.href = URL.createObjectURL(new Blob([writeBackup()], { type: 'application/json' }))
  link.click()
}

/**
 * Exports and restores browser-local progress as a file. Safari deletes local storage after seven days of browser use
 * without visiting the guide: https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
 */
export function BackupProgress({ last, setLast }: { last?: LastChange; setLast: (last?: LastChange) => void }) {
  const [backup, setBackup] = useState<ReturnType<typeof readBackup>>()
  const [isAsking, setAsking] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const keep = useRef<HTMLButtonElement>(null)

  const look = async (file: File) => {
    const found = readBackup(await file.text().catch(() => ''))
    setBackup(found)
    setAsking(found !== undefined)
    if (!found) setLast('unreadable')
  }

  const restore = () => {
    if (backup) setLast(restoreBackup(backup) ? 'restored' : 'unsaved')

    setAsking(false)
  }

  return (
    <>
      <p>{m.practice_backup_why()}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button icon="download" onClick={download}>
          {m.practice_backup_download()}
        </Button>
        <Button
          icon="page"
          onClick={(e) => {
            takeFocus(e)

            // Clear the prior file's status so screen readers announce the new result even if it matches the previous message.
            setLast(undefined)
            picker.current?.click()
          }}
        >
          {m.practice_backup_restore()}
        </Button>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={({ currentTarget }) => {
            const file = currentTarget.files?.[0]
            if (file) void look(file)

            // Reset input so re-selecting the same file still fires onChange.
            currentTarget.value = ''
          }}
        />
        <Status>
          {last === 'unreadable' && m.practice_backup_unreadable()}
          {last === 'restored' && m.practice_backup_restored()}
          {last === 'unsaved' && m.practice_backup_unsaved()}
        </Status>
      </div>
      <DialogBox
        open={isAsking}
        onOpenChange={setAsking}
        // Focus the keep button first so an accidental Enter press cannot overwrite progress.
        initialFocus={keep}
        className="top-[20vh] max-w-104 p-dialog"
      >
        <Dialog.Title className="text-hand-lg">{m.practice_backup_sure()}</Dialog.Title>
        <Dialog.Description className="mt-2">
          {backup &&
            m.practice_backup_what({ date: backup.exportedAt.toLocaleDateString(getLocale(), { dateStyle: 'long' }) })}
        </Dialog.Description>
        <div className="mt-5 flex flex-wrap gap-3">
          <Dialog.Close render={<Button ref={keep}>{m.practice_keep()}</Button>} />
          <Button variant="danger" icon="page" onClick={restore}>
            {m.practice_backup_replace()}
          </Button>
        </div>
      </DialogBox>
    </>
  )
}
