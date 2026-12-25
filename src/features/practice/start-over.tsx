import { Dialog } from '@base-ui/react/dialog'
import { useRef, useState } from 'react'

import { Status } from '@/components/sql/status'
import { Button } from '@/components/ui/button'
import { DialogBox } from '@/components/ui/popup'
import { m } from '@/i18n/paraglide/messages'
import { takeFocus } from '@/lib/focus'
import { useDraftActions } from '@/stores/drafts'
import { useProgressActions } from '@/stores/progress'

/** Confirmation dialog and trigger to clear all saved progress and drafts for the reader. */
export function StartOver({ isDeleted, onDelete }: { isDeleted: boolean; onDelete: () => void }) {
  const { forgetProgress } = useProgressActions()
  const { forgetDrafts } = useDraftActions()
  const [isAsking, setAsking] = useState(false)
  const keep = useRef<HTMLButtonElement>(null)

  const forget = () => {
    forgetProgress()
    forgetDrafts()
    onDelete()
    setAsking(false)
  }

  return (
    <>
      <p>{m.practice_what_goes()}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="danger"
          icon="reset"
          aria-haspopup="dialog"
          onClick={(e) => {
            takeFocus(e)
            setAsking(true)
          }}
        >
          {m.practice_delete()}
        </Button>
        <Status>{isDeleted && m.practice_deleted()}</Status>
      </div>
      <DialogBox
        open={isAsking}
        onOpenChange={setAsking}
        // Focus the keep button first so an accidental Enter press cannot delete progress.
        initialFocus={keep}
        className="top-[20vh] max-w-104 p-dialog"
      >
        <Dialog.Title className="text-hand-lg">{m.practice_delete_sure()}</Dialog.Title>
        <Dialog.Description className="mt-2">{m.practice_delete_what()}</Dialog.Description>
        <div className="mt-5 flex flex-wrap gap-3">
          <Dialog.Close render={<Button ref={keep}>{m.practice_keep()}</Button>} />
          <Button variant="danger" icon="reset" onClick={forget}>
            {m.practice_delete()}
          </Button>
        </div>
      </DialogBox>
    </>
  )
}
