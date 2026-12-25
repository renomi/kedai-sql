import { type ClassValue, clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * Register custom theme tokens from `src/styles/app.css` with `tailwind-merge`.
 * Unknown `border-*` or `text-*` tokens are treated as colors—without this,
 * `border-mid` and `border-line` would conflict and drop the first class.
 */
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'ui', 'body', 'hand-sm', 'hand-md', 'title', 'hand-lg', 'hand-xl'],
      leading: ['heading', 'hand', 'label'],
      spacing: ['close', 'near', 'apart', 'inset', 'inset-sm', 'dialog', 'drawer', 'box', 'cell-x', 'cell-y'],
      radius: ['wobble', 'wobble-sm', 'panel', 'stamp'],
      shadow: ['drop'],
      ease: ['settle'],
      breakpoint: ['tiny', 'bar', 'roomy', 'rail'],
      container: ['card', 'sessions', 'split'],
    },
    classGroups: {
      'grid-cols': [{ 'grid-cols': ['mark', 'mark-end', 'marks'] }],
      'border-w': [{ border: ['mid'] }],
      'border-w-t': [{ 'border-t': ['mid'] }],
      'border-w-b': [{ 'border-b': ['mid'] }],
      transition: [{ transition: ['enter'] }],
    },
  },
})

/** Merges class names, resolving Tailwind conflicts in favor of later entries. */
export const cn = (...names: ClassValue[]): string => merge(clsx(names))
