/** All terms with their definitions. `ep` is the episode that explains the term. */
export const glossary: { name: string; ep: string; def: string }[] = [
  {
    name: 'Table',
    ep: 'tables',
    def: 'A named list of rows that all have the same columns, close to a typed `Order[]` that lives on disk.',
  },
  {
    name: 'Primary key',
    ep: 'tables',
    def: 'The column, or columns, that identify one row. Always unique, never `NULL`.',
  },
  {
    name: 'Foreign key',
    ep: 'tables',
    def: 'A column that points to a row in another table. Postgres refuses a value that points to nothing.',
  },
  {
    name: 'NULL',
    ep: 'nulls',
    def: 'A missing or unknown value. Comparing anything with it gives *unknown*, not true or false.',
  },
  {
    name: 'Aggregate',
    ep: 'grouping',
    def: 'A function that turns many rows into one value: `count`, `sum`, `avg`, `min`, `max`, `jsonb_agg`.',
  },
  { name: 'Query', ep: 'tables', def: 'A question to the database, written in SQL.' },
  {
    name: 'Clause',
    ep: 'tables',
    def: 'One part of a query, named after the word it starts with, such as `WHERE` or `ORDER BY`.',
  },
  { name: 'Alias', ep: 'tables', def: 'A temporary name for a column or table inside one query, written with `AS`.' },
  {
    name: 'Bind parameter',
    ep: 'search',
    def: 'A placeholder such as `$1`. The value travels separately from the SQL, so it can never become code.',
  },
  { name: 'SQL injection', ep: 'search', def: 'An attack where user input is glued into a query and runs as SQL.' },
  {
    name: 'Join',
    ep: 'joins',
    def: 'Puts matching rows of two tables side by side. *Inner* keeps matches only, *left* keeps every row of the left table.',
  },
  {
    name: 'Cardinality',
    ep: 'joins',
    def: 'How many rows on one side match a row on the other: one-to-one, one-to-many or many-to-many.',
  },
  { name: 'Fan-out', ep: 'fan-out', def: 'When a join repeats a row once per match, so that totals become too large.' },
  {
    name: 'Lateral',
    ep: 'fan-out',
    def: 'A subquery that runs once per row on its left and may use that row, like a `flatMap` callback.',
  },
  { name: 'Normalization', ep: 'schema', def: 'Designing tables so that every fact is stored in exactly one place.' },
  {
    name: 'Constraint',
    ep: 'schema',
    def: 'A rule that Postgres checks on every write: `NOT NULL`, `UNIQUE`, `CHECK`, `PRIMARY KEY`, `FOREIGN KEY`.',
  },
  {
    name: 'Window function',
    ep: 'windows',
    def: 'Computes over a group of rows but keeps every row. Written with `OVER (…)`.',
  },
  {
    name: 'CTE',
    ep: 'ctes',
    def: 'Common table expression: a named step of a query, written with `WITH name AS (…)`.',
  },
  {
    name: 'Transaction',
    ep: 'transactions',
    def: 'A group of statements between `BEGIN` and `COMMIT` that all take effect, or none.',
  },
  {
    name: 'Upsert',
    ep: 'transactions',
    def: 'Insert a row, or update it if it already exists: `INSERT … ON CONFLICT … DO UPDATE`.',
  },
  {
    name: 'Idempotency',
    ep: 'transactions',
    def: 'Running the same operation twice leaves the same result as running it once.',
  },
  {
    name: 'Outbox',
    ep: 'transactions',
    def: 'A table of work that still has to be done, such as emails to send. You write to it in the same transaction as your data, so a crash can’t lose the work.',
  },
  {
    name: 'Row lock',
    ep: 'locks',
    def: 'An `UPDATE` holds the row until its transaction ends. Other writers of that row wait. Readers do not.',
  },
  { name: 'Deadlock', ep: 'locks', def: 'Two transactions wait for each other. Postgres cancels one of them.' },
  {
    name: 'Isolation level',
    ep: 'locks',
    def: 'Decides which changes of other transactions a running transaction can see. The default is `READ COMMITTED`.',
  },
  { name: 'JSONB', ep: 'jsonb', def: 'JSON stored in a parsed, binary form. Postgres can search and index it.' },
  { name: 'N+1', ep: 'jsonb', def: 'One query for a list, then one more for every item. The network waiting adds up.' },
  {
    name: 'Function',
    ep: 'procedures',
    def: 'Reusable code in SQL or PL/pgSQL that returns a value or rows. You call it inside a query. It belongs to the transaction of that query, so it can’t `COMMIT` or `ROLLBACK`.',
  },
  {
    name: 'Trigger',
    ep: 'procedures',
    def: 'A rule on a table that runs a function by itself before or after an `INSERT`, `UPDATE` or `DELETE`, whoever sends it.',
  },
  {
    name: 'Stored procedure',
    ep: 'procedures',
    def: 'Code that is saved in the database and run with `CALL`. Unlike a function, it can `COMMIT` or `ROLLBACK` between two steps, which helps with work in batches.',
  },
  { name: 'Page', ep: 'indexes', def: 'The 8 KB block in which Postgres reads and writes tables and indexes.' },
  {
    name: 'Index',
    ep: 'indexes',
    def: 'A sorted or structured copy of some columns that finds rows without reading the whole table.',
  },
  { name: 'B-tree', ep: 'indexes', def: 'The default index: a sorted tree, good for `=`, ranges and `ORDER BY`.' },
  {
    name: 'GIN index',
    ep: 'jsonb',
    def: 'An index of the parts inside a value: JSON keys, array items, words or three-letter groups.',
  },
  {
    name: 'Partial index',
    ep: 'explain',
    def: 'An index with a `WHERE` clause. It holds only the rows you search for, so it stays small.',
  },
  {
    name: 'Keyset pagination',
    ep: 'indexes',
    def: 'Asking for the rows *after* the last one shown, instead of counting rows to skip.',
  },
  {
    name: 'Planner',
    ep: 'explain',
    def: 'The part of Postgres that chooses how to run a query, based on statistics about your data.',
  },
  {
    name: 'Sequential scan',
    ep: 'explain',
    def: 'Reading a whole table from start to end. Fine for small tables or when you need most rows.',
  },
  {
    name: 'MVCC',
    ep: 'explain',
    def: 'Multi-version concurrency control: a change writes a new row version, so readers never wait for writers.',
  },
  {
    name: 'Dead tuple',
    ep: 'explain',
    def: 'An old version of a row that nobody can see any more. `VACUUM` makes its space reusable.',
  },
  {
    name: 'Vacuum',
    ep: 'explain',
    def: 'Cleans up dead row versions. Autovacuum does it in the background. Leave it on.',
  },
  {
    name: 'Migration',
    ep: 'migrations',
    def: 'A versioned script that changes the schema, run in the same order everywhere.',
  },
  { name: 'Role', ep: 'operations', def: 'A user or a group in Postgres. Rights are granted to roles.' },
  {
    name: 'Row-level security',
    ep: 'operations',
    def: 'Policies on a table that decide which rows a role can see or change.',
  },
  {
    name: 'Connection pooler',
    ep: 'operations',
    def: 'A program between app and database that lets many clients share few connections.',
  },
  {
    name: 'WAL',
    ep: 'operations',
    def: 'Write-ahead log: every change is written here first. It makes crash recovery, replicas and point-in-time restore possible.',
  },
  {
    name: 'Embedding',
    ep: 'toolbox',
    def: 'A list of numbers that represents the meaning of a text, so that similar texts lie close together.',
  },
]
