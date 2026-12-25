import { useEffect, useId } from 'react'

import { Button } from '@/components/ui/button'
import type { IconName } from '@/components/ui/icon'
import { PopoverBox } from '@/components/ui/popup'
import { Slider } from '@/components/ui/slider'
import { m } from '@/i18n/paraglide/messages'
import { cue, wakeSound } from '@/lib/sound'
import { useSettingsActions, useVolume } from '@/stores/settings'

const speakerFor = (volume: number): IconName => (volume === 0 ? 'mute' : volume < 50 ? 'quiet' : 'sound')

/** Popover button for volume controls, also placed beside questions where readers look for it. */
export function SoundButton() {
  const volume = useVolume()
  const label = volume === 0 ? m.settings_sound_off() : m.settings_sound_at({ volume })

  return (
    <PopoverBox
      label={m.settings_sound()}
      trigger={<Button icon={speakerFor(volume)} label={label} />}
      className="w-76 rounded-[1rem_0.4rem_1rem_0.9rem] px-inset pt-4 pb-[0.8rem]"
    >
      <SoundControls />
    </PopoverBox>
  )
}

/** Volume slider and mute toggle, rendered inside `SoundButton` and in the drawer when the top bar lacks space. */
export function SoundControls() {
  const volume = useVolume()
  const { changeVolume, toggleSound } = useSettingsActions()
  const name = useId()
  const level = volume === 0 ? m.settings_off() : `${volume}%`

  return (
    <div role="group" aria-labelledby={name}>
      <p id={name} className="font-hand text-hand-sm leading-tight">
        {m.settings_sound()}
      </p>
      <p className="text-sm leading-[1.45] text-soft">{m.settings_sound_note()}</p>
      <div className="mt-2 flex items-center gap-[0.35rem]">
        <Button
          icon={speakerFor(volume)}
          label={volume === 0 ? m.settings_turn_on() : m.settings_turn_off()}
          className="ms-[-0.6rem]"
          onClick={() => {
            toggleSound()
            cue('right')
          }}
        />
        <Slider
          label={m.settings_volume()}
          valueText={level}
          value={volume}
          max={100}
          step={5}
          onChange={(next) => {
            changeVolume(next)

            // Update the volume of any currently playing sound.
            wakeSound()
          }}
          // Play a sample on release so the reader hears the new volume.
          onSettle={() => cue('right')}
        />
        {/* Screen readers already announce the volume via the slider. */}
        <span aria-hidden className="min-w-[2.9rem] text-end font-mono text-caption font-semibold">
          {level}
        </span>
      </div>
    </div>
  )
}

/**
 * Unlocks audio on every click and keydown event. Safari only starts audio during a user gesture, whereas most cues fire
 * later (e.g., when Postgres responds). Render once at the app root.
 */
export function WakeSound(): null {
  useEffect(() => {
    const wake = () => void wakeSound()
    addEventListener('click', wake, { capture: true, passive: true })
    addEventListener('keydown', wake, { capture: true, passive: true })

    return () => {
      removeEventListener('click', wake, { capture: true })
      removeEventListener('keydown', wake, { capture: true })
    }
  }, [])

  return null
}
