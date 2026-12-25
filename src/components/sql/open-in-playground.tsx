import { useNavigate } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'
import { m } from '@/i18n/paraglide/messages'
import { useDraftActions } from '@/stores/drafts'

/** Loads a card's SQL into the playground. `what` differentiates the button's accessible label across cards. */
export function OpenInPlayground({ what, sql, setup }: { what: string; sql: string; setup?: string }) {
  const navigate = useNavigate()
  const { putInPlayground } = useDraftActions()

  const open = () => {
    putInPlayground(setup ? `-- ${m.playground_setup()}\n${setup}\n\n${sql}` : sql)
    void navigate({ to: '/playground' })
  }

  return <Button icon="terminal" label={m.ui_open_in_playground({ what })} tip={m.ui_tip_playground()} onClick={open} />
}
