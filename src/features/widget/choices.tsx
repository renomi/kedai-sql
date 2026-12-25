import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'

/** Single-select toggle button group, hidden in print where all states are shown at once. */
export const Choices = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: ReactNode }[]
  value: T
  onChange: (value: T) => void
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-close print:hidden">
    {options.map((option) => (
      <Button
        key={option.value}
        size="small"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
      >
        <span>{option.label}</span>
      </Button>
    ))}
  </div>
)
