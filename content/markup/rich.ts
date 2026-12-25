/** Text with markup, as data. The page turns this data into React elements, so it never has to parse HTML. */
export type Inline =
  | string
  | { t: 'code'; text: string }
  | { t: 'strong' | 'em'; c: Rich }
  | { t: 'link'; href: string; c: Rich }
  /** A word of the glossary. The page shows its explanation in a popover. */
  | { t: 'term'; id: string; c: Rich }
  | { t: 'episode'; id: string; n: number }
  /** A passage without a translation. The page marks it as English, so that screen readers pronounce it correctly. */
  | { t: 'english'; c: Rich }

export type Rich = Inline[]

export type Prose = ({ t: 'p'; c: Rich } | { t: 'ul' | 'ol'; items: Rich[] })[]

export const episodeLabel = (n: number): string => `EP\u00a0${String(n).padStart(2, '0')}`

/** Returns the text without its markup, for titles, labels and searching. */
export const plain = (rich: Rich): string =>
  rich
    .map((x) =>
      typeof x === 'string' ? x : x.t === 'code' ? x.text : x.t === 'episode' ? episodeLabel(x.n) : plain(x.c),
    )
    .join('')
