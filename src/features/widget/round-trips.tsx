import { type CSSProperties, useId, useState } from 'react'

import { RichText } from '@/components/sql/rich-text'
import { Slider } from '@/components/ui/slider'
import { m } from '@/i18n/paraglide/messages'
import type { Rich } from '@generated'

import { Picture } from './picture'

/** Server execution time per query in ms; must match the figure in the note below. */
const WORK = 0.2

/** Total latency in ms for sequential round trips. */
const costOf = (trips: number, network: number): number => trips * (network + WORK)

/** Formats values under 10 with one decimal place; uses `.` across all locales like other measurements. */
const inMs = (cost: number): string => (cost < 10 ? cost.toFixed(1) : String(Math.round(cost)))

/** Widget illustrating the latency cost of issuing a separate query per customer versus fewer round trips. */
export function RoundTrips({ note }: { note: Rich }) {
  const [customers, setCustomers] = useState(50)
  const [network, setNetwork] = useState(2)

  const ways = [
    { name: m.widget_trips_each(), trips: customers + 1 },
    { name: m.widget_trips_two(), trips: 2 },
    { name: m.widget_trips_one(), trips: 1 },
  ].map((way) => ({ ...way, cost: costOf(way.trips, network) }))

  const longest = Math.max(...ways.map(({ cost }) => cost))

  return (
    <Picture id="trips" title={m.widget_trips_title()}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))] gap-x-8 gap-y-4">
        <Knob
          name={m.widget_trips_customers()}
          shown={String(customers)}
          value={customers}
          min={10}
          max={200}
          step={10}
          onChange={setCustomers}
        />
        <Knob
          name={m.widget_trips_network()}
          shown={m.widget_trips_ms({ ms: network })}
          value={network}
          min={0.5}
          max={20}
          step={0.5}
          onChange={setNetwork}
        />
      </div>
      <dl className="grid gap-near text-ui">
        {ways.map(({ name, trips, cost }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd className="flex items-center gap-near whitespace-nowrap">
              <span
                style={{ '--share': `${(cost / longest) * 100}%` } as CSSProperties}
                className="h-[1.1rem] w-[calc(var(--share)*0.66)] min-w-1 rounded-[0.2rem_0.5rem_0.5rem_0.2rem] bg-bean forced-colors:bg-highlight"
              />
              <span>{m.widget_trips_cost({ count: trips, ms: inMs(cost) })}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-base">
        <RichText text={note} />
      </p>
    </Picture>
  )
}

/** Labeled slider with its current value displayed above. */
function Knob({
  name,
  shown,
  ...slider
}: {
  name: string
  shown: string
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
}) {
  const id = useId()

  return (
    <div>
      <p className="flex justify-between gap-4 text-ui font-semibold">
        <span id={id}>{name}</span>
        <span aria-hidden className="font-mono whitespace-nowrap">
          {shown}
        </span>
      </p>
      <Slider labelledBy={id} valueText={shown} {...slider} />
    </div>
  )
}
