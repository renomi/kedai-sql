import { createLink } from '@tanstack/react-router'
import type { ComponentProps, ReactNode } from 'react'

import { cn } from '@/lib/cn'

import { Icon, type IconName } from './icon'
import { LINK_DEFAULTS } from './page-link'
import { Tipped } from './tip'

type Look = {
  /** `quiet` omits the border; `danger` styles delete actions. */
  variant?: 'plain' | 'primary' | 'quiet' | 'danger'
  size?: 'small' | 'normal' | 'big'
  icon?: IconName
}

/** Match active colors to hover so touch presses show feedback. */
const variants = {
  plain: 'border-line bg-card on:hover:bg-crema-tint on:active:bg-crema-tint',
  primary:
    'border-action bg-action text-on-action on:hover:border-action-hover on:hover:bg-action-hover on:hover:text-paper on:active:border-action-hover on:active:bg-action-hover on:active:text-paper',
  quiet: 'border-transparent on:hover:bg-crema-tint on:active:bg-crema-tint',
  danger: 'border-cherry bg-card text-cherry on:hover:bg-cherry-tint on:active:bg-cherry-tint',
}

const sizes = {
  small: 'min-h-9 px-[0.7rem] py-[0.2rem] text-sm',
  normal: 'min-h-10 px-[0.85rem] py-[0.35rem] text-ui',
  big: 'min-h-12 px-[1.15rem] py-2 text-base',
}

export const buttonClass = (look: Look, isIcon: boolean, className?: string) =>
  cn(
    'group/button inline-flex items-center justify-center gap-[0.45rem] rounded-wobble-sm border-2 font-semibold text-ink no-underline transition-[background-color,border-color,color,translate,opacity] duration-150',
    // Apply press state immediately (a tap lasts ~100 ms); animate only on release.
    'on:active:translate-px on:active:duration-0',
    'current:bg-crema-tint aria-pressed:bg-crema-tint aria-pressed:shadow-[inset_0_0_0_1px_var(--line)]',
    'aria-disabled:cursor-default',
    // Center glyphs rather than their line box; without support, text sits half a pixel lower.
    '[&>span]:[text-box:trim-both_cap_alphabetic]',
    variants[look.variant ?? (isIcon ? 'quiet' : 'plain')],
    sizes[look.size ?? 'normal'],
    // Meet touch-target height without widening buttons, since the top bar has no horizontal room.
    'pointer-coarse:min-h-11',
    isIcon && 'min-w-10 p-[0.35rem] pointer-coarse:min-w-11',
    'leading-tight',
    'forced-colors:border-button-border forced-colors:current:border-highlight forced-colors:aria-pressed:border-highlight',
    className,
  )

/** Icon hover transitions, plus rotation for `down` while expanded. */
const moves: Partial<Record<IconName, string>> = {
  next: 'motion-safe:group-hover/button:translate-x-0.75',
  back: 'motion-safe:group-hover/button:-translate-x-0.75',
  down: 'group-aria-expanded/button:rotate-180',
  reset: 'motion-safe:group-hover/button:-rotate-50',
}

const MovingIcon = ({ name }: { name: IconName }) => (
  <Icon
    name={name}
    className={cn('transition-[translate,rotate] duration-250 ease-settle motion-reduce:transition-none', moves[name])}
  />
)

const Inside = ({ icon, iconEnd, children }: { icon?: IconName; iconEnd?: IconName; children?: ReactNode }) => (
  <>
    {icon && <MovingIcon name={icon} />}
    {typeof children === 'string' ? <span>{children}</span> : children}
    {iconEnd && <MovingIcon name={iconEnd} />}
  </>
)

/** Icon-only buttons require a `label`, which also serves as the tooltip (skipped for `close`, which is self-explanatory). */
type Named = { children: ReactNode; label?: string } | { children?: undefined; label: string }

export function Button({
  variant,
  size,
  icon,
  iconEnd,
  label,
  className,
  children,
  tip = children || icon === 'close' ? undefined : label,
  ...props
}: Look &
  Named &
  Omit<ComponentProps<'button'>, 'children' | 'title'> & {
    /** Trailing icon rendered after the text. */
    iconEnd?: IconName
    tip?: string
  }) {
  const button = {
    type: 'button',
    'aria-label': label,
    className: buttonClass({ variant, size }, !children, className),
    children: (
      <Inside icon={icon} iconEnd={iconEnd}>
        {children}
      </Inside>
    ),
    ...props,
  } as const

  return tip ? <Tipped tip={tip} {...button} /> : <button {...button} />
}

const ButtonAnchor = createLink(
  ({ variant, size, icon, className, children, ...props }: Look & ComponentProps<'a'>) => (
    <a className={buttonClass({ variant, size }, !children, className)} {...props}>
      <Inside icon={icon}>{children}</Inside>
    </a>
  ),
)

/** Router link styled as a button. */
export const ButtonLink: typeof ButtonAnchor = (props) => <ButtonAnchor {...LINK_DEFAULTS} {...props} />

/** Inline button styled as a link for in-page actions. */
export const TextButton = (props: Omit<ComponentProps<'button'>, 'className'>) => (
  <button
    type="button"
    className="inline text-start text-sky underline decoration-1 underline-offset-[0.18em] hover:decoration-2"
    {...props}
  />
)
