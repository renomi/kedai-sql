/** The texts of the small interactive pictures in the episodes. */

export const anatomyColumns = ['id', 'customer_id', 'bean', 'status', 'total_idr']

/** The page shows the recorded result of this query. */
export const anatomySql = `SELECT ${anatomyColumns.join(', ')} FROM orders ORDER BY id LIMIT 6;`

/** The page uses `id` to mark the part in the table. */
export const anatomy: { id: 'table' | 'row' | 'column' | 'pk' | 'fk' | 'null'; label: string; text: string }[] = [
  {
    id: 'table',
    label: 'Table',
    text: 'A named list of rows with the same columns. This one is called `orders`, and here you see its first six rows and some of its ten columns.',
  },
  { id: 'row', label: 'Row', text: 'One order, here number 5001. Its bean is Bali Kintamani, and it is already paid.' },
  {
    id: 'column',
    label: 'Column',
    text: 'One property that every row has. Its type is fixed, here `TEXT`, and so are its rules: only four values are allowed.',
  },
  {
    id: 'pk',
    label: 'Primary key',
    text: 'The `id` tells rows apart. Postgres makes sure that it is never empty and never used twice.',
  },
  {
    id: 'fk',
    label: 'Foreign key',
    text: '`customer_id` points to a row in `customers`. Orders 5001, 5002 and 5005 all belong to customer 101, Nadia. Postgres refuses a number that does not exist there.',
  },
  {
    id: 'null',
    label: 'NULL',
    text: 'Nobody wrote down the bean of order 5006. `NULL` means *unknown*, which is different from an empty text or a zero.',
  },
]

/** The compile step replaces the words in braces with measured numbers. */
export const pages = {
  none: '**{pages} pages** read, **{ms} ms**, with three processes working at once.',
  index: '**{pages} pages** read, **{ms} ms**: 3 of the index, then the 50 pages that hold the rows.',
  note: 'Each square stands for {perSquare} pages of 8 KB. The table has {pages} of them.',
}

export const roundtrips =
  'Calculated as trips × (network + 0.2 ms of work), one after the other. Two milliseconds is common between two machines in one data centre region.'
