import type { Episode } from '#content/types.ts'

import tables from './00-tables/episode.ts'
import writes from './01-writes/episode.ts'
import grouping from './02-grouping/episode.ts'
import search from './03-search/episode.ts'
import joins from './04-joins/episode.ts'
import fanOut from './05-fan-out/episode.ts'
import schema from './06-schema/episode.ts'
import reports from './07-reports/episode.ts'
import windows from './08-windows/episode.ts'
import nulls from './09-nulls/episode.ts'
import ctes from './10-ctes/episode.ts'
import transactions from './11-transactions/episode.ts'
import locks from './12-locks/episode.ts'
import jsonb from './13-jsonb/episode.ts'
import indexes from './14-indexes/episode.ts'
import explain from './15-explain/episode.ts'
import migrations from './16-migrations/episode.ts'
import operations from './17-operations/episode.ts'
import toolbox from './18-toolbox/episode.ts'
import lastTickets from './19-last-tickets/episode.ts'

/** All episodes in reading order. */
export const episodes: Episode[] = [
  tables,
  writes,
  grouping,
  search,
  joins,
  fanOut,
  schema,
  reports,
  windows,
  nulls,
  ctes,
  transactions,
  locks,
  jsonb,
  indexes,
  explain,
  migrations,
  operations,
  toolbox,
  lastTickets,
]
