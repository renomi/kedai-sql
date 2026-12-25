import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon'
import ArrowLeft02Icon from '@hugeicons/core-free-icons/ArrowLeft02Icon'
import ArrowRight02Icon from '@hugeicons/core-free-icons/ArrowRight02Icon'
import BulbIcon from '@hugeicons/core-free-icons/BulbIcon'
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon'
import CommandLineIcon from '@hugeicons/core-free-icons/CommandLineIcon'
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon'
import Download01Icon from '@hugeicons/core-free-icons/Download01Icon'
import FileTextIcon from '@hugeicons/core-free-icons/FileTextIcon'
import GithubIcon from '@hugeicons/core-free-icons/GithubIcon'
import LinkSquare02Icon from '@hugeicons/core-free-icons/LinkSquare02Icon'
import Menu01Icon from '@hugeicons/core-free-icons/Menu01Icon'
import Moon02Icon from '@hugeicons/core-free-icons/Moon02Icon'
import PlayIcon from '@hugeicons/core-free-icons/PlayIcon'
import ReceiptTextIcon from '@hugeicons/core-free-icons/ReceiptTextIcon'
import ReloadIcon from '@hugeicons/core-free-icons/ReloadIcon'
import Sun03Icon from '@hugeicons/core-free-icons/Sun03Icon'
import TablePropertiesIcon from '@hugeicons/core-free-icons/TablePropertiesIcon'
import Tick02Icon from '@hugeicons/core-free-icons/Tick02Icon'
import UndoIcon from '@hugeicons/core-free-icons/UndoIcon'
import VolumeHighIcon from '@hugeicons/core-free-icons/VolumeHighIcon'
import VolumeLowIcon from '@hugeicons/core-free-icons/VolumeLowIcon'
import VolumeMute02Icon from '@hugeicons/core-free-icons/VolumeMute02Icon'
import { HugeiconsIcon } from '@hugeicons/react'

import { cn } from '@/lib/cn'

/**
 * Semantic icon map backed by https://hugeicons.com. Import each icon individually rather than from the package index,
 * which re-exports thousands of icons and forces the dev server to serve them all.
 */
const ICONS = {
  menu: Menu01Icon,
  close: Cancel01Icon,
  copy: Copy01Icon,
  reset: UndoIcon,
  terminal: CommandLineIcon,
  page: FileTextIcon,
  download: Download01Icon,
  receipt: ReceiptTextIcon,
  sun: Sun03Icon,
  moon: Moon02Icon,
  check: Tick02Icon,
  cross: Cancel01Icon,
  next: ArrowRight02Icon,
  back: ArrowLeft02Icon,
  down: ArrowDown01Icon,
  bulb: BulbIcon,
  repeat: ReloadIcon,
  table: TablePropertiesIcon,
  sound: VolumeHighIcon,
  quiet: VolumeLowIcon,
  mute: VolumeMute02Icon,
  external: LinkSquare02Icon,
  github: GithubIcon,
  play: PlayIcon,
}

export type IconName = keyof typeof ICONS

export const Icon = ({ name, className }: { name: IconName; className?: string }) => (
  <HugeiconsIcon
    icon={ICONS[name]}
    // Hugeicons default to a 1.5 px stroke, which looks too thin beside our text.
    strokeWidth={2}
    // Free icons are outline-only; fill `play` so the run-query button stands out.
    fill={name === 'play' ? 'currentColor' : 'none'}
    aria-hidden
    focusable={false}
    className={cn('size-5 flex-none', className)}
  />
)
