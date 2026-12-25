import { findPart } from '@/lib/content'
import { type Answers, isAnswered, keyOf, type SolvedDrills, wasMissed } from '@/lib/progress/rules'
import { type EpisodeSummary, type Guide, plain, type Roast } from '@generated'

/** Single episode row in the `my_year` table summarizing the reader's progress. */
export type YearRow = {
  episode: number
  title: string
  part: string
  beans: number
  stamped: boolean
  questions: number
  firstTry: number
  drills: number
}

/** Bean cost per episode roast level, matching the home page menu. */
const BEANS: Record<Roast, number> = { light: 1, medium: 2, dark: 3, espresso: 4 }

export const yearOf = (
  guide: Pick<Guide, 'episodes' | 'parts'>,
  done: { stamps: string[]; questions: Answers; drills: SolvedDrills },
): YearRow[] => guide.episodes.map((e) => rowOf(e, plain(findPart(guide, e.part).title), done))

function rowOf(
  { id, n, title, roast, questions, drills }: EpisodeSummary,
  part: string,
  done: { stamps: string[]; questions: Answers; drills: SolvedDrills },
): YearRow {
  const answered = questions.map((question) => keyOf(id, question)).filter((key) => isAnswered(done.questions, key))

  return {
    episode: n,
    title: plain(title),
    part,
    beans: BEANS[roast],
    stamped: done.stamps.includes(id),
    questions: answered.length,
    firstTry: answered.filter((key) => !wasMissed(done.questions, key)).length,
    drills: drills.filter((drill) => drill.id in done.drills).length,
  }
}

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`

/** Builds the SQL schema and `INSERT` statements populating `my_year` from the reader's progress. */
export const yearTable = (year: YearRow[]): string => `CREATE TABLE my_year (
  episode   INT PRIMARY KEY,
  title     TEXT NOT NULL,
  part      TEXT NOT NULL,
  beans     INT NOT NULL,     -- how hard it is, from 1 to 4
  stamped   BOOLEAN NOT NULL,
  questions INT NOT NULL,     -- answered
  first_try INT NOT NULL,     -- right on the first try
  drills    INT NOT NULL      -- solved
);
INSERT INTO my_year VALUES
${year
  .map(
    (r) =>
      `  (${r.episode}, ${quote(r.title)}, ${quote(r.part)}, ${r.beans}, ${r.stamped}, ${r.questions}, ${r.firstTry}, ${r.drills})`,
  )
  .join(',\n')};`

/** Query driving the year receipt lines: stamped episode count, part name, and total bean cost per part. */
export const YEAR_SQL = `SELECT count(*), part, sum(beans)
FROM my_year
WHERE stamped
GROUP BY part
ORDER BY min(episode);`
