import { getSoundSettings, USUAL_VOLUME } from '@/stores/settings'

import { isCalm } from './motion'

/**
 * Synthesized Web Audio cues and short Android Chromium haptics.
 * Both are supplementary—all feedback is also shown visually. Audio defaults to off;
 * haptics default to on unless reduced motion is preferred.
 */
type Cue =
  | 'right'
  | 'wrong'
  | 'bell'
  | 'solved'
  | 'stamp'
  | 'print'
  | 'reprint'
  | 'query'
  | 'error'
  | 'step'
  | 'copy'
  | 'click'

type Note = {
  /** Oscillator pitch in Hz; omitted for bandpass-filtered noise centered on `noise`. */
  hz?: number
  /** Target pitch in Hz for frequency glides. */
  to?: number
  noise?: number
  /** Start offset in seconds from the beginning of the cue. */
  at?: number
  lasts: number
  /** Peak gain from 0 to 1. */
  loud: number
}

/** Delay in seconds until a stamp hits the page, synced with the `slam` animation. */
const HIT = 0.17

const thud: Note[] = [
  { hz: 150, to: 52, at: HIT, lasts: 0.16, loud: 0.5 },
  { noise: 700, at: HIT, lasts: 0.06, loud: 0.5 },
]

/** Coffee shop counter bell. */
const bell = (at = 0): Note[] => [
  { hz: 2093, at, lasts: 1.3, loud: 0.14 },
  { hz: 5777, at, lasts: 0.45, loud: 0.05 },
  { hz: 4200, at, lasts: 0.8, loud: 0.03 },
]

/** Repeated paper-feed ticks for receipt printing. */
const print = (at = 0): Note[] =>
  Array.from({ length: 14 }, (_, i) => ({ noise: 2600, at: at + i * 0.064, lasts: 0.022, loud: 0.6 }))

/** Rising noise burst for tearing the previous receipt off the cutter. */
const tear: Note[] = [
  { noise: 1800, lasts: 0.045, loud: 0.28 },
  { noise: 2900, at: 0.028, lasts: 0.045, loud: 0.34 },
  { noise: 4200, at: 0.056, lasts: 0.04, loud: 0.24 },
]

const SOUNDS: Record<Cue, Note[]> = {
  // Ascending wooden notes for a correct answer; descending for a wrong one.
  right: [
    { hz: 784, lasts: 0.3, loud: 0.2 },
    { hz: 3136, lasts: 0.05, loud: 0.05 },
    { hz: 1175, at: 0.09, lasts: 0.45, loud: 0.2 },
    { hz: 4700, at: 0.09, lasts: 0.05, loud: 0.04 },
  ],
  wrong: [
    { hz: 370, lasts: 0.2, loud: 0.24 },
    { hz: 740, lasts: 0.09, loud: 0.07 },
    { hz: 277, at: 0.13, lasts: 0.34, loud: 0.28 },
    { hz: 554, at: 0.13, lasts: 0.14, loud: 0.08 },
  ],
  // Played when every question in a round is answered correctly on the first try.
  bell: bell(),
  solved: [...thud, ...bell(0.4)],
  stamp: thud,
  print: print(),
  reprint: [...tear, ...print(0.11)],
  query: [
    { hz: 660, lasts: 0.12, loud: 0.11 },
    { hz: 1320, lasts: 0.04, loud: 0.03 },
  ],
  error: [
    { hz: 220, to: 165, lasts: 0.14, loud: 0.14 },
    { noise: 550, lasts: 0.03, loud: 0.09 },
  ],
  step: [
    { noise: 2100, lasts: 0.028, loud: 0.16 },
    { hz: 520, to: 680, lasts: 0.035, loud: 0.04 },
  ],
  copy: [
    { noise: 3400, lasts: 0.014, loud: 0.18 },
    { hz: 1046, lasts: 0.045, loud: 0.07 },
    { hz: 1318, at: 0.045, lasts: 0.06, loud: 0.07 },
  ],
  click: [
    { noise: 3200, lasts: 0.012, loud: 0.3 },
    { hz: 900, to: 500, lasts: 0.03, loud: 0.1 },
  ],
}

/** Vibration pattern durations in milliseconds (on, off, on, ...). */
const SHAKES: Record<Cue, number[]> = {
  right: [12],
  wrong: [18, 70, 18],
  bell: [15],
  solved: [0, HIT * 1000, 35, 190, 15],
  stamp: [0, HIT * 1000, 35],
  print: [],
  reprint: [10],
  query: [6],
  error: [14, 40, 14],
  step: [5],
  copy: [8],
  click: [8],
}

type Speaker = {
  ctx: AudioContext
  /** Master gain node controlled by the volume slider. */
  out: GainNode
  /** 1-second white noise buffer sliced by unpitched noise notes. */
  hiss: AudioBuffer
}

/**
 * Pre-generates a 1-second white noise buffer shared across cues (printing alone uses 14 slices).
 * One second covers all slices comfortably: the longest single burst (stamp) is 0.06s and all print ticks total 0.3s.
 */
function makeHiss(ctx: AudioContext): AudioBuffer {
  const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const samples = hiss.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  return hiss
}

/**
 * Schedules a cue's notes slightly ahead of `ctx.currentTime` (+0.01s) so notes never start
 * in the past and click.
 */
function perform({ ctx, out, hiss }: Speaker, notes: Note[]): void {
  const start = ctx.currentTime + 0.01

  for (const { hz, to, noise = 0, at = 0, lasts, loud } of notes) {
    const t = start + at
    const level = ctx.createGain()
    level.gain.setValueAtTime(0, t)
    level.gain.linearRampToValueAtTime(loud, t + 0.004)
    level.gain.exponentialRampToValueAtTime(0.0001, t + lasts)
    level.connect(out)

    if (hz) {
      const tone = ctx.createOscillator()
      tone.frequency.setValueAtTime(hz, t)
      if (to) tone.frequency.exponentialRampToValueAtTime(to, t + lasts)

      tone.connect(level)
      tone.start(t)
      tone.stop(t + lasts)
    } else {
      const piece = ctx.createBufferSource()
      piece.buffer = hiss
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.value = noise
      piece.connect(band).connect(level)
      // Randomize buffer offset so repeated printer ticks don't sound identical.
      piece.start(t, Math.random() * (hiss.duration - lasts), lasts)
    }
  }
}

/**
 * Maps linear slider volume to perceptual gain using a power curve; equals `1` at `USUAL_VOLUME`.
 */
const loudness = (volume: number): number => (volume / USUAL_VOLUME) ** 1.25

let speaker: Speaker | undefined

/**
 * Initializes or resumes the shared `AudioContext`, returning `undefined` when volume is `0`.
 * Must be called from a user gesture so browser autoplay policies allow playback.
 */
export function wakeSound(): Speaker | undefined {
  const { volume } = getSoundSettings()
  if (volume === 0) return undefined

  if (!speaker) {
    const ctx = new AudioContext()
    speaker = { ctx, out: ctx.createGain(), hiss: makeHiss(ctx) }
    speaker.out.connect(ctx.destination)
  }

  speaker.out.gain.value = loudness(volume)
  if (speaker.ctx.state !== 'running') void speaker.ctx.resume().catch(() => {})

  return speaker
}

export function cue(name: Cue): void {
  const awake = wakeSound()
  if (awake) perform(awake, SOUNDS[name])

  // `navigator.vibrate` is Chromium-only (unsupported in Safari/Firefox, no-op on desktop).
  if (!isCalm()) navigator.vibrate?.(SHAKES[name])
}

/** Runs the stamp-slam animation, timed to land in sync with the stamp audio cue. */
export function slam(node: Element | null | undefined): void {
  if (!node || isCalm()) return

  node.animate(
    [
      { scale: 2, opacity: 0, easing: 'ease-in' },
      { scale: 0.92, opacity: 1, offset: 0.6, easing: 'ease-out' },
      { scale: 1 },
    ],
    (HIT / 0.6) * 1000,
  )
}
