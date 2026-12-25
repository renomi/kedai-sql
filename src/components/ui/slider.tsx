import { Slider as Base } from '@base-ui/react/slider'

type SliderProps = {
  value: number
  min?: number
  max: number
  step?: number
  onChange: (value: number) => void
  /** Called when the reader releases the slider. */
  onSettle?: (value: number) => void
  /** Accessible value text read instead of the raw number. */
  valueText?: string
}

/** Accessible slider; pass `label`, or `labelledBy` when a visible label already exists on the page. */
export const Slider = ({
  value,
  min = 0,
  max,
  step = 1,
  onChange,
  onSettle,
  valueText,
  ...name
}: SliderProps & ({ label: string } | { labelledBy: string })) => (
  <Base.Root
    value={value}
    min={min}
    max={max}
    step={step}
    onValueChange={onChange}
    onValueCommitted={onSettle}
    aria-labelledby={'labelledBy' in name ? name.labelledBy : undefined}
    className="w-full"
  >
    {/* Ignore only horizontal (`x`) swipe gestures so dragging the slider doesn't drag a mobile drawer away while
        vertical list scrolling still works. */}
    <Base.Control
      data-base-ui-swipe-ignore="x"
      className="flex h-9 cursor-pointer touch-pan-y items-center select-none pointer-coarse:h-11"
    >
      <Base.Track className="h-2 w-full rounded-full border border-line bg-hair forced-colors:bg-gray-text">
        <Base.Indicator className="rounded-full bg-bean forced-colors:bg-highlight" />
        <Base.Thumb
          aria-label={'label' in name ? name.label : undefined}
          getAriaValueText={valueText === undefined ? undefined : () => valueText}
          className="size-5 rounded-full border-2 border-line bg-card has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky"
        />
      </Base.Track>
    </Base.Control>
  </Base.Root>
)
