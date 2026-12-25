import { type Answers, isAnswered, keyOf, wasMissed } from '@/lib/progress/rules'
import type { Question } from '@generated'

/** Question paired with its episode ID, used together as the progress storage key. */
export type Asked = {
  episode: string
  question: Question
}

type Options = Question['options']

/**
 * Pure-data state for a question round where each question requires a right answer to advance. Kept framework-free
 * so unit tests can exercise it without rendering a page.
 */
export type Round = {
  order: Asked[]
  /** Keys of answered questions; `missed` tracks keys that required multiple attempts. */
  right: string[]
  missed: string[]
  /** Active question and its option order, or null when the round is complete. */
  now: { asked: Asked; options: Options } | null
  /** Increments on each card transition; 0 is the initial render state. */
  turn: number
  /** True on repeat rounds; shuffles option order so position memory cannot give away the answer. */
  isRepeat: boolean
}

export const keyOfAsked = ({ episode, question }: Asked): string => keyOf(episode, question.id)

export function shuffled<T>(items: readonly T[]): T[] {
  const left = [...items]
  const out: T[] = []

  // Draw remaining items at random until exhausted.
  while (left.length > 0) out.push(...left.splice(Math.floor(Math.random() * left.length), 1))

  return out
}

/** Places a question onto the card, preserving build-time option order on first attempts. */
function put(round: Round, asked: Asked | undefined, moves = round.isRepeat): Round {
  if (!asked) return { ...round, now: null }

  const { options } = asked.question

  return { ...round, now: { asked, options: moves ? shuffled(options) : options } }
}

const firstOpen = ({ order, right }: Round) => order.find((q) => !right.includes(keyOfAsked(q)))

/**
 * Initializes a round, sorting previously answered questions first so the question counter stays monotonic. Pass `mix`
 * to shuffle questions.
 */
export function begin(items: Asked[], answers: Answers = {}, mix = false): Round {
  const right = items.map(keyOfAsked).filter((key) => isAnswered(answers, key))
  const isOpen = (q: Asked) => Number(!right.includes(keyOfAsked(q)))
  const order = (mix ? shuffled(items) : items).toSorted((a, b) => isOpen(a) - isOpen(b))
  const missed = right.filter((key) => wasMissed(answers, key))
  const round: Round = { order, right, missed, now: null, turn: 0, isRepeat: false }

  return put(round, firstOpen(round))
}

/** Starts a fresh repeat or review round including previously answered questions. */
export function beginAgain(items: Asked[], mix = false, turn = 0): Round {
  const order = mix ? shuffled(items) : items

  return put({ order, right: [], missed: [], now: null, turn, isRepeat: true }, order[0])
}

const withKey = (keys: string[], key: string) => (keys.includes(key) ? keys : [...keys, key])

export function markAnswer(round: Round, key: string, isRight: boolean): Round {
  return isRight ? { ...round, right: withKey(round.right, key) } : { ...round, missed: withKey(round.missed, key) }
}

export const goOn = (round: Round): Round => put({ ...round, turn: round.turn + 1 }, firstOpen(round))

export const askAgain = (round: Round): Round => put({ ...round, turn: round.turn + 1 }, round.now?.asked, true)

/** Progress track dot state for a question (`late` means solved after at least one miss). */
export function dotOf({ right, missed, now }: Round, asked: Asked): 'right' | 'late' | 'now' | 'open' {
  const key = keyOfAsked(asked)
  if (right.includes(key)) return missed.includes(key) ? 'late' : 'right'

  return now?.asked === asked ? 'now' : 'open'
}
