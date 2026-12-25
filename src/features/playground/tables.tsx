import { Icon } from '@/components/ui/icon'
import { m } from '@/i18n/paraglide/messages'
import type { SchemaTable } from '@generated'

/** Reference list of shop tables and their column names for quick lookup. */
export const Tables = ({ tables, onLookInto }: { tables: SchemaTable[]; onLookInto: (table: string) => void }) => (
  <section aria-label={m.playground_tables()}>
    <p>{m.playground_tables_hint()}</p>
    <ul className="mt-2 grid grid-cols-1 gap-x-6 @min-[40rem]:grid-cols-2">
      {tables.map(({ name, columns }) => (
        <li key={name} className="border-t-mid border-dashed border-hair py-1">
          <div className="relative grid grid-cols-mark gap-x-2 rounded-lg px-2 py-1.5 transition-colors duration-100 hover:bg-well">
            <Icon name="table" className="mt-[0.2rem]" />
            {/* Keep button semantics on the table name while stretching its click target across the whole row. */}
            <button
              type="button"
              aria-describedby={`columns-${name}`}
              onClick={() => onLookInto(name)}
              className="text-start font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-sky"
            >
              {name}
            </button>
            <span id={`columns-${name}`} className="col-start-2 text-sm text-soft">
              {columns.map((c) => c.name).join(', ')}
            </span>
          </div>
        </li>
      ))}
    </ul>
  </section>
)
