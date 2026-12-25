import type { Widget as WidgetData } from '@generated'

import { PagesRead } from './pages-read/pages-read'
import { PartsOfTable } from './parts-of-table/parts-of-table'
import { RoundTrips } from './round-trips'
import { SentenceToSql } from './sentence-to-sql'
import { TableMap } from './table-map/table-map'

/** Dispatches a widget block to its interactive component. */
export function Widget(widget: WidgetData) {
  switch (widget.name) {
    case 'anatomy':
      return <PartsOfTable {...widget} />
    case 'sentence':
      return <SentenceToSql {...widget} />
    case 'erd':
      return <TableMap {...widget} />
    case 'pages':
      return <PagesRead {...widget} />
    case 'roundtrips':
      return <RoundTrips {...widget} />
  }
}
