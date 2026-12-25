import './theme-toggle.css'

import type { MouseEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import { cn } from '@/lib/cn'
import { isCalm } from '@/lib/motion'
import { cue } from '@/lib/sound'

import { setTheme, type Theme, useTheme } from '../theme'

/** Toggles between light and dark themes. */
export function ThemeToggle() {
  const theme = useTheme()
  const target = theme === 'dark' ? 'light' : 'dark'

  // Prerendered HTML does not know the active theme, so use a generic label until mount; CSS picks the right icon
  // immediately.
  const label = theme === null ? m.settings_theme() : target === 'light' ? m.settings_to_light() : m.settings_to_dark()

  const swap = (e: MouseEvent<HTMLButtonElement>) => {
    cue('click')
    if (isCalm() || !document.startViewTransition) changeAtOnce(target)
    else spreadLight(e.currentTarget, target)
  }

  return (
    <Button variant="quiet" label={label} tip={label} onClick={swap} className="min-w-10 p-[0.35rem]">
      <>
        <Icon
          name="moon"
          className={cn(turns, 'in-data-[theme=dark]:hidden dark:[:root:not([data-theme=light])_&]:hidden')}
        />
        <Icon
          name="sun"
          className={cn(turns, 'hidden in-data-[theme=dark]:block dark:[:root:not([data-theme=light])_&]:block')}
        />
      </>
    </Button>
  )
}

const turns = 'transition-[rotate] duration-250 ease-settle motion-safe:group-hover/button:rotate-25'

/**
 * Switches themes in a single frame. `data-lamp` suppresses element transitions so buttons and links do not linger on
 * their old colors.
 */
function changeAtOnce(target: Theme): void {
  const root = document.documentElement
  root.toggleAttribute('data-lamp', true)
  setTheme(target)

  // The first frame paints the new colors; clearing `data-lamp` earlier would re-enable transitions mid-switch.
  requestAnimationFrame(() => requestAnimationFrame(() => root.toggleAttribute('data-lamp', false)))
}

/** Most recently started view transition. */
let latest: ViewTransition | undefined

/** Reveals the new theme as an expanding circle from the button out to the furthest viewport corner. */
function spreadLight(button: HTMLElement, target: Theme): void {
  const root = document.documentElement
  const { x, y, width, height } = button.getBoundingClientRect()
  const [left, top] = [x + width / 2, y + height / 2]
  const furthest = Math.hypot(Math.max(left, innerWidth - left), Math.max(top, innerHeight - top))
  const circle = (radius: number) => `circle(${radius}px at ${left}px ${top}px)`

  root.toggleAttribute('data-lamp', true)
  const change = document.startViewTransition(() => setTheme(target))
  latest = change

  // During the view transition, clicks hit the root snapshot rather than the button, so forward hits within its bounds.
  const pressAgain = ({ target: clicked, clientX, clientY }: globalThis.MouseEvent) => {
    const isOnButton = Math.abs(clientX - left) <= width / 2 && Math.abs(clientY - top) <= height / 2
    if (clicked === root && isOnButton) button.click()
  }

  root.addEventListener('click', pressAgain)

  change.ready
    .then(() =>
      root.animate(
        { clipPath: [circle(0), circle(furthest)] },
        { duration: 450, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    // Starting a new transition aborts the previous one and rejects its promise, which is expected.
    .catch(() => {})

  void change.finished.finally(() => {
    root.removeEventListener('click', pressAgain)
    // Only clear `data-lamp` if no newer transition has superseded this one.
    if (change === latest) root.toggleAttribute('data-lamp', false)
  })
}
