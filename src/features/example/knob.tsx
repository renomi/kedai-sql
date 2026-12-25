import { RichText } from '@/components/sql/rich-text'
import { Button } from '@/components/ui/button'
import type { Rich } from '@generated'

/** Input for a query parameter value, either typed or picked from preset buttons. */
export const Knob = ({
  id,
  label,
  options,
  value,
  onChange,
  onRun,
  onPick,
}: {
  id: string
  label: Rich
  options: string[]
  value: string
  onChange: (value: string) => void
  onRun: () => void
  onPick: (value: string) => void
}) => (
  <div className="grid gap-1.5">
    <label htmlFor={`knob-${id}`} className="text-ui font-semibold">
      <RichText text={label} />
    </label>
    <input
      id={`knob-${id}`}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) onRun()
      }}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      className="w-full rounded-lg border-2 border-line bg-card px-[0.8rem] py-2 font-mono text-ui max-sm:text-base"
    />
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <Button key={option} size="small" onClick={() => onPick(option)}>
          <code className="border-0 bg-transparent p-0">{option}</code>
        </Button>
      ))}
    </div>
  </div>
)
