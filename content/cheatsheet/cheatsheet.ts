type Recipe = {
  /** Part of the address, so it has to be unique in the whole cheat sheet. Sections count as well. */
  id: string
  /** What the reader wants to do. */
  title: string
  /** Other words that people search for. The filter uses them, and so does the page search of the browser. */
  words: string
  /**
   * The lines of this card in the table at the top: what the reader wants, and the syntax for it. A “…” stands for a
   * part that is left out. The rest has to be in `sql`, or in a statement of its own in the test, so that the table
   * can't show SQL that nobody ran.
   */
  syntax: [want: string, sql: string][]
  /** A query that runs on the Kedai tables without any changes. The tests check this. */
  sql: string
  note: string
  /** The older or riskier way that this card replaces. The filter searches it, too. */
  instead?: string
  /** The id of the episode that explains it. */
  ep: string
  /** The values for $1 and so on. The playground can't send them, so such a card has no button for it. */
  params?: string[]
}

type Section = {
  id: string
  title: string
  recipes: Recipe[]
}

export const cheatsheet: Section[] = [
  {
    id: 'read',
    title: 'Read rows',
    recipes: [
      {
        id: 'pick-rows',
        title: 'Pick columns and rows',
        words: 'sort top newest select *',
        syntax: [
          [
            'A full query',
            `SELECT … FROM … WHERE … GROUP BY …
HAVING … ORDER BY … LIMIT …`,
          ],
          ['Some columns', 'SELECT id, status, … FROM orders'],
          ['Sort, take ten', 'ORDER BY created_at DESC, … LIMIT 10'],
        ],
        sql: `SELECT id, status, total_idr
FROM orders
WHERE status = 'paid'
ORDER BY created_at DESC, id DESC
LIMIT 10;`,
        note: 'Name the columns you need. End the sort with a unique column such as `id`, because rows with the same time can otherwise change places between two runs. `GROUP BY` and `HAVING` go between `WHERE` and `ORDER BY`.',
        instead: '`SELECT *` in application code, which also fetches the columns you don’t use',
        ep: 'tables',
      },
      {
        id: 'conditions',
        title: 'Filter by a list, a range or NULL',
        words: 'filter is null',
        syntax: [
          ['One of a list', `status IN ('paid', 'shipped')`],
          ['In a range', 'total_idr BETWEEN 100000 AND 250000'],
          ['Has a value', 'bean IS NOT NULL'],
          ['Has no value', 'bean IS NULL'],
        ],
        sql: `SELECT id, bean, total_idr
FROM orders
WHERE status IN ('paid', 'shipped')
  AND total_idr BETWEEN 100000 AND 250000
  AND bean IS NOT NULL;`,
        note: '`BETWEEN` includes both ends, which is fine for whole numbers. For timestamps, see “Get everything from one month”.',
        instead: '`bean <> NULL`, which never matches a row',
        ep: 'tables',
      },
      {
        id: 'and-or',
        title: 'Combine AND and OR',
        words: 'parentheses brackets both either not',
        syntax: [['And, or', `status = 'paid' AND (… OR …)`]],
        sql: `SELECT id, bean, status, total_idr
FROM orders
WHERE status = 'paid'
  AND (bean ILIKE '%bali%'
    OR total_idr > 150000);`,
        note: 'Postgres evaluates `AND` before `OR`. Without the parentheses, you would also get every order over Rp 150.000, whatever its status.',
        ep: 'search',
      },
      {
        id: 'search-text',
        title: 'Search text, ignoring capitals',
        words: 'like contains autocomplete case insensitive upper lower',
        syntax: [['Contains a word', `bean ILIKE '%bali%'`]],
        sql: `SELECT id, bean
FROM orders
WHERE bean ILIKE '%bali%';`,
        note: '`%` stands for any number of characters and `_` for exactly one. On a big table, this is slow without the index from “Speed up a search inside a word”.',
        ep: 'search',
      },
      {
        id: 'bind-parameter',
        title: 'Put user input into a query',
        words: 'sql injection placeholder prepared statement',
        syntax: [['User input', 'WHERE email = $1']],
        sql: `SELECT id, email
FROM customers
WHERE email = $1;`,
        note: 'Your driver sends the value separately, so it can never run as SQL. `$1` can only stand for a value. If visitors choose a column or a sort direction, pick it from a fixed list in your code.',
        instead: 'gluing the input into the SQL string, which allows SQL injection',
        ep: 'search',
        params: ['nadia@dev.io'],
      },
      {
        id: 'list-parameter',
        title: 'Pass a whole list as one parameter',
        words: 'array many ids',
        syntax: [['A list as one input', 'id = ANY ($1::bigint[])']],
        sql: `SELECT id, email
FROM customers
WHERE id = ANY ($1::bigint[]);`,
        note: 'With `pg`, put the array inside the array of parameters: `[[101, 102]]`. An empty list works too, and matches no rows.',
        instead: 'building `IN ($1, $2, $3, …)` in a loop',
        ep: 'search',
        params: ['{101,102}'],
      },
      {
        id: 'each-value-once',
        title: 'List each value once',
        words: 'distinct unique duplicates different',
        syntax: [['Each value once', 'SELECT DISTINCT status FROM orders']],
        sql: `SELECT DISTINCT status
FROM orders
ORDER BY status;`,
        note: 'With several columns, `DISTINCT` compares the whole row. If you also want a number for each value, use `GROUP BY`.',
        ep: 'grouping',
      },
      {
        id: 'labels',
        title: 'Turn a number into a label',
        words: 'if else switch case when',
        syntax: [['If / else', `CASE WHEN … THEN 'large' … ELSE … END`]],
        sql: `SELECT id, total_idr,
  CASE
    WHEN total_idr >= 200000 THEN 'large'
    WHEN total_idr >= 100000 THEN 'medium'
    ELSE 'small'
  END AS size
FROM orders;`,
        note: 'The first `WHEN` that is true wins, like a chain of `if` and `else if`. Without an `ELSE`, the other rows get `NULL`.',
        ep: 'reports',
      },
      {
        id: 'next-page',
        title: 'Load the next page',
        words: 'keyset cursor pagination infinite scroll',
        syntax: [['Next page', 'WHERE (created_at, id) < (…)']],
        sql: `SELECT id, created_at, total_idr
FROM orders
WHERE (created_at, id)
  < ('2026-11-29T02:00:00Z', 5018)
ORDER BY created_at DESC, id DESC
LIMIT 5;`,
        note: 'The two values come from the last row on the screen. With an index on `(created_at DESC, id DESC)`, page 1,000 is as fast as page 1.',
        instead: '`OFFSET`, which reads every row it skips',
        ep: 'indexes',
      },
    ],
  },
  {
    id: 'null',
    title: 'Missing values',
    recipes: [
      {
        id: 'fallback',
        title: 'Fall back to another value',
        words: 'default nullish',
        syntax: [['Fallback value', 'coalesce(nickname, full_name, handle)']],
        sql: `SELECT id,
  coalesce(nickname, full_name, handle) AS name
FROM customers;`,
        note: '`coalesce` returns the first value that isn’t `NULL`, like `a ?? b ?? c` in TypeScript.',
        ep: 'nulls',
      },
      {
        id: 'null-safe',
        title: 'Compare values that may be NULL',
        words: 'not equal !=',
        syntax: [['Differs, or is NULL', `bean IS DISTINCT FROM 'Java Preanger'`]],
        sql: `SELECT id, bean
FROM orders
WHERE bean IS DISTINCT FROM 'Java Preanger';`,
        note: 'Orders without a bean stay in the result. With `<>` they would disappear, because a comparison with `NULL` is neither true nor false.',
        instead: "`bean <> 'Java Preanger'` on a column that allows `NULL`",
        ep: 'nulls',
      },
      {
        id: 'safe-division',
        title: 'Calculate a percentage',
        words: 'rate percent divide by zero',
        syntax: [['Never divide by 0', '… / nullif(count(*), 0)']],
        sql: `SELECT roastery_id,
  round(100.0
    * count(*) FILTER (WHERE status = 'refunded')
    / nullif(count(*), 0), 1) AS refund_percent
FROM orders
GROUP BY roastery_id;`,
        note: 'Postgres drops the fraction when it divides two integers, so the calculation starts with `100.0`. `nullif` turns a zero into `NULL`, so you never divide by zero.',
        instead: '`a / b` with two integers',
        ep: 'nulls',
      },
    ],
  },
  {
    id: 'group',
    title: 'Group and total',
    recipes: [
      {
        id: 'numbers',
        title: 'Count, average, lowest and highest',
        words: 'aggregate avg min max count distinct mean',
        syntax: [
          ['Count rows', 'count(*)'],
          ['Count each once', 'count(DISTINCT customer_id)'],
          ['Average, min, max', 'avg(total_idr), min(…), max(…)'],
        ],
        sql: `SELECT count(*) AS orders,
  count(DISTINCT customer_id) AS customers,
  round(avg(total_idr)) AS average,
  min(total_idr) AS lowest,
  max(total_idr) AS highest
FROM orders;`,
        note: '`count(*)` counts rows. `count(bean)` only counts the rows with a bean, and `avg`, `sum`, `min` and `max` skip `NULL` in the same way.',
        ep: 'grouping',
      },
      {
        id: 'total-per-group',
        title: 'Get a total per group',
        words: 'aggregate reduce',
        syntax: [
          ['Total per group', 'sum(total_idr) … GROUP BY roastery_id'],
          ['Only some groups', 'HAVING sum(total_idr) > 250000'],
        ],
        sql: `SELECT roastery_id,
  count(*) AS orders,
  sum(total_idr) AS collected
FROM orders
WHERE status IN ('paid', 'shipped')
GROUP BY roastery_id
HAVING sum(total_idr) > 250000
ORDER BY collected DESC;`,
        note: '`WHERE` filters rows before the grouping, and `HAVING` filters groups after it. Store money in whole rupiah, and add the “Rp” and the dots when you show it.',
        ep: 'grouping',
      },
      {
        id: 'several-totals',
        title: 'Get several totals from one query',
        words: 'conditional count kpi dashboard',
        syntax: [['Count some rows', 'count(*) FILTER (WHERE …)']],
        sql: `SELECT
  count(*) AS orders,
  count(*) FILTER (
    WHERE status = 'pending') AS open,
  sum(total_idr) FILTER (
    WHERE status = 'refunded') AS refunded_idr
FROM orders;`,
        note: 'Postgres reads the table once, and each `FILTER` decides which rows its total includes.',
        instead: "`sum(CASE WHEN status = 'refunded' THEN … END)`, or one query per number",
        ep: 'reports',
      },
      {
        id: 'grand-total',
        title: 'Add a line with the grand total',
        words: 'subtotal summary',
        syntax: [['Add a grand total', 'GROUP BY ROLLUP (status)']],
        sql: `SELECT
  CASE WHEN grouping(status) = 1 THEN 'all'
    ELSE status END AS status,
  count(*) AS orders
FROM orders
GROUP BY ROLLUP (status)
ORDER BY grouping(orders.status), orders DESC;`,
        note: '`ROLLUP` adds a summary row. `grouping()` is 1 on that row, so you can label it and sort it last.',
        ep: 'reports',
      },
    ],
  },
  {
    id: 'join',
    title: 'Combine tables',
    recipes: [
      {
        id: 'inner-join',
        title: 'Put matching rows side by side',
        words: 'lookup relation',
        syntax: [['Matching rows', 'JOIN customers c ON c.id = o.customer_id']],
        sql: `SELECT o.id, c.email, o.total_idr
FROM orders o
JOIN customers c
  ON c.id = o.customer_id;`,
        note: 'A row without a match is left out. Give every table a short name, and write it in front of every column.',
        instead: '`FROM orders, customers`, where it’s easy to forget the condition',
        ep: 'joins',
      },
      {
        id: 'left-join',
        title: 'Keep rows without a match',
        words: 'outer join',
        syntax: [['Keep unmatched', 'LEFT JOIN orders o ON …']],
        sql: `SELECT c.email, count(o.id) AS paid_orders
FROM customers c
LEFT JOIN orders o
  ON o.customer_id = c.id AND o.status = 'paid'
GROUP BY c.id;`,
        note: 'A condition on the right table belongs in `ON`. In `WHERE`, it would remove the customers you wanted to keep. Count `o.id`, because `count(*)` gives a customer without orders a 1.',
        ep: 'joins',
      },
      {
        id: 'not-exists',
        title: 'Find only the rows without a match',
        words: 'anti join missing not in',
        syntax: [['Only unmatched', 'WHERE NOT EXISTS (SELECT 1 FROM …)']],
        sql: `SELECT c.id, c.email
FROM customers c
WHERE NOT EXISTS (
  SELECT 1 FROM orders o
  WHERE o.customer_id = c.id
);`,
        note: 'Without the `NOT`, you get the customers who have at least one order, and each of them only once.',
        instead: '`NOT IN (SELECT …)`, which returns nothing as soon as the list contains a `NULL`',
        ep: 'nulls',
      },
      {
        id: 'total-then-join',
        title: 'Join two lists without counting twice',
        words: 'fan-out duplicate double counting',
        syntax: [['Total, then join', 'JOIN (SELECT … GROUP BY order_id) i ON …']],
        sql: `SELECT o.id, o.total_idr, i.units, s.parcels
FROM orders o
JOIN (
  SELECT order_id, sum(qty) AS units
  FROM order_items GROUP BY order_id
) i ON i.order_id = o.id
LEFT JOIN (
  SELECT order_id, count(*) AS parcels
  FROM shipments GROUP BY order_id
) s ON s.order_id = o.id;`,
        note: 'An order with three items and two parcels becomes six rows if you join both lists directly. Here, each list is first reduced to one row per order, so nothing is counted twice.',
        instead: '`sum(DISTINCT …)` on top of two joins, which counts two equal amounts only once',
        ep: 'fan-out',
      },
      {
        id: 'latest-n',
        title: 'Get the latest few rows per group',
        words: 'top n per group',
        syntax: [['Latest 3 per group', 'CROSS JOIN LATERAL (SELECT … LIMIT 3) o']],
        sql: `SELECT c.email, o.id, o.created_at
FROM customers c
CROSS JOIN LATERAL (
  SELECT id, created_at FROM orders
  WHERE customer_id = c.id
  ORDER BY created_at DESC, id DESC
  LIMIT 3
) o;`,
        note: 'The inner query runs once per customer. To keep customers without orders, write `LEFT JOIN LATERAL (…) o ON true`.',
        ep: 'fan-out',
      },
      {
        id: 'union-all',
        title: 'Put two results into one list',
        words: 'merge concat',
        syntax: [['Two lists into one', 'SELECT … UNION ALL SELECT …']],
        sql: `SELECT email, 'customer' AS source FROM customers
UNION ALL
SELECT email, 'opted out' FROM opt_outs;`,
        note: 'Both queries need the same number of columns, with matching types. Plain `UNION` also removes duplicates. That costs extra work, so use it only when you need it.',
        ep: 'ctes',
      },
    ],
  },
  {
    id: 'steps',
    title: 'CTEs and window functions',
    recipes: [
      {
        id: 'cte',
        title: 'Split a query into named steps',
        words: 'common table expression with',
        syntax: [['Name a step', 'WITH spending AS (…) SELECT …']],
        sql: `WITH spending AS (
  SELECT customer_id, sum(total_idr) AS rupiah
  FROM orders
  WHERE status IN ('paid', 'shipped')
  GROUP BY customer_id
)
SELECT c.email, s.rupiah
FROM spending s
JOIN customers c
  ON c.id = s.customer_id
ORDER BY s.rupiah DESC;`,
        note: 'You can read it from top to bottom, and it isn’t slower, because Postgres folds a step that is used once into the main query.',
        instead: 'subqueries inside subqueries',
        ep: 'ctes',
      },
      {
        id: 'distinct-on',
        title: 'Keep one row per group',
        words: 'latest per group dedupe',
        syntax: [
          [
            'One row per group',
            `SELECT DISTINCT ON (customer_id) …
ORDER BY customer_id, created_at DESC`,
          ],
        ],
        sql: `SELECT DISTINCT ON (customer_id)
  customer_id, id, created_at
FROM orders
ORDER BY customer_id, created_at DESC, id DESC;`,
        note: 'Postgres sorts the rows and keeps the first one of each group, which is the latest order here. The sort has to start with the `DISTINCT ON` columns.',
        instead: 'joining the table to its own `max(created_at)`',
        ep: 'ctes',
      },
      {
        id: 'running-total',
        title: 'Add a running total or previous row',
        words: 'window function cumulative rank row_number',
        syntax: [
          ['Running total', 'sum(total_idr) OVER (ORDER BY id)'],
          ['Previous row', 'lag(created_at) OVER (ORDER BY id)'],
        ],
        sql: `SELECT id, customer_id, total_idr,
  sum(total_idr) OVER w AS so_far,
  lag(created_at) OVER w AS previous_order
FROM orders
WINDOW w AS (
  PARTITION BY customer_id
  ORDER BY created_at, id
);`,
        note: 'A window function calculates over a group and still keeps every row. `row_number()`, `rank()` and `lead()` go in the same place.',
        ep: 'windows',
      },
      {
        id: 'tree',
        title: 'Walk down a tree',
        words: 'hierarchy parent children comments recursive',
        syntax: [['Walk down a tree', 'WITH RECURSIVE tree AS (… UNION ALL …)']],
        sql: `WITH RECURSIVE tree AS (
  SELECT id, handle, 0 AS level
  FROM customers WHERE id = 101
  UNION ALL
  SELECT c.id, c.handle, t.level + 1
  FROM customers c
  JOIN tree t
    ON c.referred_by = t.id
)
SELECT * FROM tree ORDER BY level, id;`,
        note: 'The query starts with one row and adds the next level until a round finds nothing. If your data can loop, add `CYCLE id SET looped USING path`.',
        ep: 'ctes',
      },
    ],
  },
  {
    id: 'dates',
    title: 'Dates and time zones',
    recipes: [
      {
        id: 'one-month',
        title: 'Get everything from one month',
        words: 'date range period between',
        syntax: [
          ['One month', 'created_at >= … AND created_at < …'],
          ['The last 30 days', `created_at >= now() - interval '30 days'`],
        ],
        sql: `SELECT id, created_at
FROM orders
WHERE created_at >= '2026-11-01 Asia/Jakarta'
  AND created_at <  '2026-12-01 Asia/Jakarta';`,
        note: 'Include the start and leave out the end. `created_at` stands alone on its side, so Postgres can use an index on it. Without the name of a zone, you get midnight in the time zone of your connection.',
        instead: '`BETWEEN`, which loses the last day, or `date_trunc(…, created_at) = …`, which can’t use the index',
        ep: 'reports',
      },
      {
        id: 'local-day',
        title: 'Group by day in a local time zone',
        words: 'timezone daily',
        syntax: [['Day in a time zone', `(… AT TIME ZONE 'Asia/Jakarta')::date`]],
        sql: `SELECT
  (created_at AT TIME ZONE 'Asia/Jakarta')::date
    AS day,
  sum(total_idr) AS rupiah
FROM orders
GROUP BY day
ORDER BY day;`,
        note: "Write the name of the zone. With `AT TIME ZONE '+07'` you would go the wrong way, because in that notation a plus means west of London.",
        instead: '`created_at::date`, which depends on the time zone of the connection',
        ep: 'reports',
      },
      {
        id: 'every-day',
        title: 'Show days without any rows',
        words: 'chart gaps calendar',
        syntax: [['A row for each day', `generate_series(…, interval '1 day')`]],
        sql: `SELECT d::date AS day, count(o.id) AS orders
FROM generate_series(
  timestamp '2026-11-01',
  timestamp '2026-11-30',
  interval '1 day') AS d
LEFT JOIN orders o
  ON o.created_at >= d AT TIME ZONE 'Asia/Jakarta'
  AND o.created_at < (d + interval '1 day')
    AT TIME ZONE 'Asia/Jakarta'
GROUP BY d
ORDER BY d;`,
        note: '`generate_series` makes one row per day, and the `LEFT JOIN` adds the orders to it. A chart then shows a zero for a quiet day, where it would otherwise have a gap.',
        ep: 'reports',
      },
    ],
  },
  {
    id: 'write',
    title: 'Change data',
    recipes: [
      {
        id: 'insert-returning',
        title: 'Insert a row and get its id',
        words: 'create add new',
        syntax: [
          [
            'Add a row',
            `INSERT INTO customers (email, handle)
VALUES (…) RETURNING id`,
          ],
        ],
        sql: `INSERT INTO customers (email, handle)
VALUES ('mira@dev.io', 'mira')
RETURNING id;`,
        note: '`RETURNING` also works for `UPDATE` and `DELETE`, and it can return any column.',
        instead: 'a second query for `max(id)`, which may find somebody else’s row',
        ep: 'writes',
      },
      {
        id: 'change-row',
        title: 'Change a row',
        words: 'update set edit',
        syntax: [
          [
            'Change a row',
            `UPDATE orders SET status = 'shipped'
WHERE id = 5020`,
          ],
        ],
        sql: `UPDATE orders
SET status = 'shipped'
WHERE id = 5020
RETURNING id, status;`,
        note: 'Without `WHERE`, this changes every row of the table. `RETURNING` shows you which rows it was.',
        ep: 'writes',
      },
      {
        id: 'upsert',
        title: 'Insert a row, or update it if it exists',
        words: 'upsert merge save',
        syntax: [
          [
            'Add or update',
            `ON CONFLICT (product_id)
DO UPDATE SET bags = EXCLUDED.bags`,
          ],
        ],
        sql: `INSERT INTO inventory (product_id, bags)
VALUES (1, 30)
ON CONFLICT (product_id)
DO UPDATE SET bags = EXCLUDED.bags
RETURNING product_id, bags;`,
        note: '`EXCLUDED` is the row you tried to insert. The columns in `ON CONFLICT` need a unique index or constraint.',
        instead:
          'a `SELECT` first and then an `INSERT` or `UPDATE`, which can go wrong when two requests arrive at once',
        ep: 'transactions',
      },
      {
        id: 'ignore-repeat',
        title: 'Ignore a request that arrives twice',
        words: 'idempotency retry webhook duplicate',
        syntax: [['Skip if it exists', 'ON CONFLICT (…) DO NOTHING']],
        sql: `INSERT INTO orders (customer_id, roastery_id,
  status, total_idr, idempotency_key)
VALUES (104, 1, 'paid', 90000, 'BEAN-99')
ON CONFLICT (idempotency_key) DO NOTHING
RETURNING id;`,
        note: 'The second request inserts nothing and gets no row back, so your code knows that the order exists already. If a label or an email has to follow, save it as a job in the same transaction. Otherwise a crash after the commit loses it.',
        ep: 'transactions',
      },
      {
        id: 'safe-decrement',
        title: 'Change a number others change too',
        words: 'stock counter race lost update',
        syntax: [['Count down safely', 'SET bags = bags - 1 WHERE … bags >= 1']],
        sql: `UPDATE inventory
SET bags = bags - 1
WHERE product_id = 7 AND bags >= 1
RETURNING bags;`,
        note: 'The check and the change are one statement, so two buyers can’t both get the last bag. If no row comes back, the product is sold out.',
        instead: 'reading the number, calculating in code and writing it back',
        ep: 'locks',
      },
      {
        id: 'delete-returning',
        title: 'Delete rows, but check them first',
        words: 'remove undo',
        syntax: [['Delete rows', 'DELETE FROM email_jobs WHERE …']],
        sql: `BEGIN;
DELETE FROM email_jobs
WHERE status = 'sent'
RETURNING id, template;
ROLLBACK; -- COMMIT when the list is right`,
        note: 'Without the `WHERE`, this deletes every row. Inside a transaction, you can read the returned list and still roll back.',
        ep: 'writes',
      },
      {
        id: 'transaction',
        title: 'Make several changes, all or nothing',
        words: 'commit rollback atomic',
        syntax: [['All or nothing', 'BEGIN; … COMMIT;']],
        sql: `BEGIN;
UPDATE inventory SET bags = bags - 1
WHERE product_id = 1 AND bags >= 1;
UPDATE orders SET status = 'shipped'
WHERE id = 5020;
COMMIT;`,
        note: 'In code, send all statements over the same connection. An `UPDATE` that finds no row isn’t an error, so check for that and roll back yourself. Don’t wait for another service, such as Midtrans, while the transaction is open.',
        ep: 'transactions',
      },
      {
        id: 'next-job',
        title: 'Let several workers share a queue',
        words: 'worker job lock cron outbox',
        syntax: [['Job queue', 'FOR UPDATE SKIP LOCKED']],
        sql: `UPDATE email_jobs
SET status = 'sending', claimed_at = now()
WHERE id = (
  SELECT id FROM email_jobs
  WHERE status = 'queued' OR (
    status = 'sending' AND
    claimed_at < now() - interval '5 min')
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE SKIP LOCKED
)
RETURNING id, template;`,
        note: 'Each worker gets a different job, and none of them waits for another. Do the work after this statement, then set the job to `sent`. If a worker crashes, its job is taken again after five minutes, so a job can run twice.',
        instead: 'keeping a transaction open while you call another service',
        ep: 'locks',
      },
    ],
  },
  {
    id: 'design',
    title: 'Create and change tables',
    recipes: [
      {
        id: 'create-table',
        title: 'Create a table',
        words: 'data types defaults primary key foreign key schema',
        syntax: [
          ['New table', 'CREATE TABLE refunds (…)'],
          [
            'Id that counts up',
            `BIGINT GENERATED ALWAYS AS IDENTITY
PRIMARY KEY`,
          ],
          ['Link to a table', 'BIGINT NOT NULL REFERENCES orders (id)'],
          ['Rule for a column', 'INT NOT NULL CHECK (amount_idr > 0)'],
          ['Time of creation', 'TIMESTAMPTZ NOT NULL DEFAULT now()'],
        ],
        sql: `CREATE TABLE refunds (
  id BIGINT GENERATED ALWAYS AS IDENTITY
    PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders (id),
  amount_idr INT NOT NULL CHECK (amount_idr > 0),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX refunds_order_id_idx
  ON refunds (order_id);`,
        note: 'Write `NOT NULL` unless a value may really be missing. Postgres doesn’t index a foreign key for you, so create that index yourself, as in the last statement.',
        instead: '`SERIAL`, `VARCHAR(255)`, `TIMESTAMP` without a zone, and `FLOAT` for money',
        ep: 'schema',
      },
      {
        id: 'uuid',
        title: 'Use ids that can go in a URL',
        words: 'public id slug',
        syntax: [['Id for a URL', 'UUID PRIMARY KEY DEFAULT uuidv7()']],
        sql: `CREATE TABLE share_links (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  order_id BIGINT NOT NULL UNIQUE
    REFERENCES orders (id) ON DELETE CASCADE
);`,
        note: '`uuidv7()` is new since Postgres 18. The id starts with the time, so new keys land together in the index, but it also reveals when the row was created.',
        instead: '`gen_random_uuid()`, which scatters new keys over the whole index',
        ep: 'schema',
      },
      {
        id: 'add-column',
        title: 'Add a column to a busy table',
        words: 'migration alter',
        syntax: [['New column', 'ALTER TABLE … ADD COLUMN gift_note TEXT']],
        sql: `SET lock_timeout = '2s';
ALTER TABLE orders ADD COLUMN gift_note TEXT;`,
        note: '`ALTER TABLE` needs the table to itself for a moment. If it can’t get that within two seconds, it fails and you run it again later. Without the limit, it keeps waiting, and every other request for the table queues behind it.',
        ep: 'migrations',
      },
      {
        id: 'drop-column',
        title: 'Remove a column or a table',
        words: 'drop delete',
        syntax: [
          ['Remove a column', 'ALTER TABLE … DROP COLUMN nickname'],
          ['Remove a table', 'DROP TABLE …'],
        ],
        sql: `SET lock_timeout = '2s';
ALTER TABLE customers DROP COLUMN nickname;`,
        note: 'First deploy code that no longer reads or writes the column, and then drop it. The data in it is gone.',
        ep: 'migrations',
      },
      {
        id: 'add-rule',
        title: 'Add a rule to a table that has data',
        words: 'migration alter check constraint',
        syntax: [
          [
            'New rule',
            `ALTER TABLE … ADD CONSTRAINT …
CHECK (…) NOT VALID`,
          ],
          ['Check old rows', 'ALTER TABLE … VALIDATE CONSTRAINT …'],
        ],
        sql: `ALTER TABLE customers
  ADD CONSTRAINT customers_email_has_at
  CHECK (email LIKE '%@%') NOT VALID;

ALTER TABLE customers
  VALIDATE CONSTRAINT customers_email_has_at;`,
        note: 'New rows have to follow the rule right away. The second statement checks the old rows while others keep working. Run the two in separate transactions.',
        instead: '`ADD CONSTRAINT` in one step, which blocks the table while it reads every row',
        ep: 'migrations',
      },
    ],
  },
  {
    id: 'speed',
    title: 'Indexes and speed',
    recipes: [
      {
        id: 'explain-analyze',
        title: 'See why a query is slow',
        words: 'query plan performance',
        syntax: [['Why it is slow', 'EXPLAIN ANALYZE SELECT …']],
        sql: `EXPLAIN ANALYZE
SELECT id FROM orders
WHERE roastery_id = 1
ORDER BY created_at DESC
LIMIT 20;`,
        note: 'Look for a large “Rows Removed by Filter”, and for lines where the estimated and the real number of rows are far apart. `ANALYZE` really runs the statement, so put a write between `BEGIN` and `ROLLBACK`.',
        ep: 'explain',
      },
      {
        id: 'index-filter-sort',
        title: 'Create an index to filter and sort',
        words: 'composite b-tree btree',
        syntax: [
          [
            'New index',
            `CREATE INDEX CONCURRENTLY …
ON orders (customer_id, …)`,
          ],
        ],
        sql: `CREATE INDEX CONCURRENTLY orders_by_customer_idx
  ON orders (customer_id, created_at DESC);`,
        note: 'Put the columns you compare with `=` first, and after them the one you use for a sort or a range. `CONCURRENTLY` can’t run inside a transaction. If it fails, drop the invalid index it leaves behind before you try again.',
        instead: '`CREATE INDEX` on a live table, which blocks every write until it’s done',
        ep: 'indexes',
      },
      {
        id: 'partial-index',
        title: 'Index only the rows you look for',
        words: 'small index',
        syntax: [['Partial index', 'CREATE INDEX … WHERE … IS NULL']],
        sql: `CREATE INDEX CONCURRENTLY events_waiting_idx
  ON webhook_events (received_at)
  WHERE processed_at IS NULL;`,
        note: 'Finished events aren’t in the index, so it stays small. It only helps a query that has the same condition.',
        ep: 'explain',
      },
      {
        id: 'trigram-index',
        title: 'Speed up a search inside a word',
        words: 'like autocomplete fuzzy',
        syntax: [['Index for ILIKE', 'USING gin (bean gin_trgm_ops)']],
        sql: `CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX CONCURRENTLY orders_bean_trgm_idx
  ON orders USING gin (bean gin_trgm_ops);`,
        note: "This makes `ILIKE '%bali%'` fast. The search needs at least three letters, and the index helps most when few rows match.",
        ep: 'indexes',
      },
    ],
  },
  {
    id: 'json',
    title: 'JSON',
    recipes: [
      {
        id: 'json-read',
        title: 'Read a value from JSON',
        words: 'jsonb arrow extract',
        syntax: [
          ['A value as text', `payload ->> 'order_id'`],
          ['A value further in', `payload #>> '{customer,email}'`],
          ['A value as a number', `(payload ->> 'gross_amount')::numeric`],
        ],
        sql: `SELECT
  payload ->> 'order_id' AS order_id,
  payload #>> '{customer,email}' AS email,
  (payload ->> 'gross_amount')::numeric AS rupiah
FROM webhook_events;`,
        note: '`->>` returns text, so cast it before you calculate with it. `->` returns JSON, which you use to go deeper.',
        ep: 'jsonb',
      },
      {
        id: 'json-contains',
        title: 'Find rows by what the JSON contains',
        words: 'jsonb gin',
        syntax: [['Contains a value', `payload @> '{"payment_type": …}'`]],
        sql: `SELECT id
FROM webhook_events
WHERE payload @> '{"payment_type": "qris"}';`,
        note: 'One GIN index on `payload` serves every `@>` query. The column has to be `JSONB`, because plain `JSON` can’t have this index.',
        instead: "`payload ->> 'payment_type' = …`, which can’t use that index",
        ep: 'jsonb',
      },
      {
        id: 'json-build',
        title: 'Return nested data in one query',
        words: 'n+1 api response jsonb',
        syntax: [['Rows as a JSON list', 'jsonb_agg(jsonb_build_object(…) …)']],
        sql: `SELECT c.id, c.email,
  coalesce(
    jsonb_agg(jsonb_build_object(
      'id', o.id, 'status', o.status
    ) ORDER BY o.id)
      FILTER (WHERE o.id IS NOT NULL),
    '[]') AS orders
FROM customers c
LEFT JOIN orders o
  ON o.customer_id = c.id
GROUP BY c.id;`,
        note: 'With `FILTER` and `coalesce`, a customer without orders gets `[]`. Send ids above 2^53 as text, because JavaScript would round them.',
        instead: 'one query per customer in a loop',
        ep: 'jsonb',
      },
    ],
  },
  {
    id: 'procedures',
    title: 'Functions, triggers and procedures',
    recipes: [
      {
        id: 'trigger-audit',
        title: 'Log every change of a value',
        words: 'audit log history trigger function plpgsql before after',
        syntax: [
          [
            'Function for a trigger',
            `CREATE FUNCTION … RETURNS trigger …
AS $$ BEGIN … RETURN NEW; END; $$`,
          ],
          [
            'Run it on a change',
            `CREATE TRIGGER … AFTER UPDATE ON …
FOR EACH ROW … EXECUTE FUNCTION …`,
          ],
        ],
        sql: `CREATE TABLE price_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY
    PRIMARY KEY,
  product_id BIGINT NOT NULL
    REFERENCES products (id),
  old_price INT NOT NULL,
  new_price INT NOT NULL
);

CREATE FUNCTION log_price_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO price_history
    (product_id, old_price, new_price)
  VALUES (OLD.id, OLD.price_idr, NEW.price_idr);
  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_log
AFTER UPDATE ON products
FOR EACH ROW
WHEN (OLD.price_idr
  IS DISTINCT FROM NEW.price_idr)
EXECUTE FUNCTION log_price_change();

UPDATE products SET price_idr = 95000
WHERE id = 1;

SELECT product_id, old_price, new_price
FROM price_history;`,
        note: 'The trigger runs for every program that changes a price, also for somebody who types an `UPDATE` by hand. To refuse a change, use `BEFORE UPDATE` and `RAISE EXCEPTION`.',
        instead: 'a second `INSERT` in the code of every program, which one of them forgets',
        ep: 'procedures',
      },
      {
        id: 'stored-procedure',
        title: 'Save several steps under one name',
        words: 'stored procedure call plpgsql batch script routine',
        syntax: [
          [
            'New procedure',
            `CREATE PROCEDURE … LANGUAGE plpgsql
AS $$ BEGIN … END; $$`,
          ],
          ['Run a procedure', `CALL ship_order(5020, 'JNE')`],
        ],
        sql: `CREATE PROCEDURE ship_order(
  p_order_id BIGINT, p_carrier TEXT
)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE orders SET status = 'shipped'
  WHERE id = p_order_id;
  INSERT INTO shipments (order_id, carrier)
  VALUES (p_order_id, p_carrier);
END;
$$;

CALL ship_order(5020, 'JNE');

SELECT o.id, o.status, s.carrier
FROM orders o
JOIN shipments s
  ON s.order_id = o.id
WHERE o.id = 5020;`,
        note: 'Without a `COMMIT` inside, both steps are saved or neither is. For work in batches, a procedure may also `COMMIT` in a loop, which a function can’t do. Then don’t `CALL` it inside a transaction.',
        ep: 'procedures',
      },
    ],
  },
  {
    id: 'access',
    title: 'Access rights',
    recipes: [
      {
        id: 'grant',
        title: 'Give a role only the rights it needs',
        words: 'role permission rights',
        syntax: [['Allow reading', 'GRANT SELECT ON orders TO analyst']],
        sql: `GRANT SELECT ON orders TO analyst;
GRANT SELECT (id, handle, plan)
  ON customers TO analyst;`,
        note: 'The analyst can read orders and count customers by plan, but can’t read their email addresses.',
        instead: 'connecting every program as `postgres`, which may do anything',
        ep: 'operations',
      },
      {
        id: 'row-security',
        title: 'Show each tenant only its own rows',
        words: 'rls tenant policy',
        syntax: [
          ['Turn on row rules', 'ALTER TABLE … ENABLE ROW LEVEL SECURITY'],
          ['Only their own rows', 'CREATE POLICY … USING (…)'],
        ],
        sql: `GRANT SELECT ON orders TO app_user;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_orders ON orders
  FOR SELECT TO app_user
  USING (roastery_id = nullif(current_setting(
    'app.roastery_id', true), '')::bigint);`,
        note: "Set the value in the transaction of each request, with `set_config('app.roastery_id', $1, true)`. If it is missing, no row is visible. The policy doesn’t apply to the owner of the table, so let your app connect as `app_user`.",
        instead: 'a `WHERE roastery_id = …` that somebody has to remember in every query',
        ep: 'operations',
      },
    ],
  },
]

export const recipes: Recipe[] = cheatsheet.flatMap((s) => s.recipes)
