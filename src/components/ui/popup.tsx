import { Dialog } from '@base-ui/react/dialog'
import { Popover } from '@base-ui/react/popover'
import type { ComponentProps, ReactElement, ReactNode } from 'react'

import { cn } from '@/lib/cn'

/** Shared popover surface styles with a directional enter offset from its trigger. */
export const popupClass =
  'rounded-[0.4rem_1rem_0.9rem_1rem] border-2 border-line bg-card text-ui text-ink shadow-drop outline-none transition-enter duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:data-starting-style:data-[side=bottom]:-translate-y-1 motion-safe:data-starting-style:data-[side=top]:translate-y-1'

/** Popover container anchored to a trigger element. */
export const PopoverBox = ({
  trigger,
  label,
  className,
  children,
}: {
  trigger: ReactElement
  /** Accessible name for the popover; omit when rendering a `Popover.Title` inside. */
  label?: string
  className?: string
  children: ReactNode
}) => (
  <Popover.Root>
    <Popover.Trigger render={trigger} />
    <Popover.Portal>
      <Popover.Positioner sideOffset={7} align="end" collisionPadding={16} className="z-30">
        <Popover.Popup aria-label={label} className={cn(popupClass, 'max-w-[calc(100vw-2rem)]', className)}>
          {children}
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>
)

/**
 * Dialog backdrop styles. Here and in dialogs, `starting:` duplicates `data-starting-style:` because Base UI only sets
 * that attribute when an already-mounted element opens, whereas on-demand dialogs mount open on first load.
 */
export const backdropClass =
  'fixed inset-0 z-40 bg-veil transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0 starting:opacity-0 ios:absolute ios:min-h-dvh'

/** Modal dialog wrapper. Pass a `Dialog.Title` inside and use `Dialog.Close` for close buttons. */
export const DialogBox = ({
  open,
  onOpenChange,
  className,
  children,
  ...props
}: Pick<ComponentProps<typeof Dialog.Root>, 'open' | 'onOpenChange'> & ComponentProps<typeof Dialog.Popup>) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Backdrop className={backdropClass} />
      <Dialog.Popup
        className={cn(
          'fixed left-1/2 z-50 w-[calc(100vw-1.5rem)] -translate-x-1/2 overscroll-contain rounded-wobble border-2 border-line bg-card text-ink shadow-drop outline-none transition-enter duration-200 ease-settle data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:data-starting-style:translate-y-5 starting:opacity-0 motion-safe:starting:translate-y-5',
          className,
        )}
        {...props}
      >
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
)
