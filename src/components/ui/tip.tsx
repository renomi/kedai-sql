import { Tooltip } from '@base-ui/react/tooltip'
import { type ComponentProps, createContext, type ReactNode, use, useState } from 'react'

const TipsContext = createContext<Tooltip.Handle<string> | null>(null)

/** Shared single-instance tooltip portal rendered once at the app root, moving between triggers. */
export function TipsProvider({ children }: { children: ReactNode }) {
  const [handle] = useState(() => Tooltip.createHandle<string>())

  return (
    <TipsContext value={handle}>
      {children}
      <Tooltip.Root
        handle={handle}
        // Let Escape propagate so a single keypress closes both the tooltip and an enclosing popover.
        onOpenChange={(_, { reason, allowPropagation }) => {
          if (reason === 'escape-key') allowPropagation()
        }}
      >
        {({ payload }) => (
          <Tooltip.Portal>
            <Tooltip.Positioner
              sideOffset={6}
              collisionPadding={8}
              className="pointer-events-none z-60 data-anchor-hidden:invisible"
            >
              <Tooltip.Popup className="max-w-[min(18rem,calc(100vw-1rem))] rounded-[0.5rem_0.35rem_0.55rem_0.3rem] bg-ink px-[0.6rem] py-[0.3rem] text-caption leading-snug font-semibold text-paper transition-enter duration-150 data-ending-style:opacity-0 data-instant:duration-0 data-starting-style:opacity-0 motion-safe:data-starting-style:translate-y-0.5 forced-colors:border print:hidden">
                {payload}
              </Tooltip.Popup>
            </Tooltip.Positioner>
          </Tooltip.Portal>
        )}
      </Tooltip.Root>
    </TipsContext>
  )
}

/**
 * Tooltip trigger supporting both pointer hover and keyboard focus (unlike native `title`). Because screen readers do not
 * announce the tooltip, the trigger's accessible name must convey at least the same information.
 */
export function Tipped({ tip, ...props }: { tip: string } & ComponentProps<typeof Tooltip.Trigger>) {
  const handle = use(TipsContext)

  // Fallback when the app root fails to render a provider: buttons still work, just without tooltips.
  if (!handle) {
    return (
      <Tooltip.Root>
        <Tooltip.Trigger {...props} />
      </Tooltip.Root>
    )
  }

  return <Tooltip.Trigger handle={handle} payload={tip} {...props} />
}
