import {
  checkYourself,
  comparison,
  docs,
  drill,
  episode,
  example,
  idea,
  message,
  text,
  yourTurn,
} from '#content/blocks.ts'

export default episode({
  id: 'explain',
  n: 16,
  title: 'The 2 AM alarm: EXPLAIN and MVCC',
  part: 'ten-million-orders',
  roast: 'espresso',
  question: 'The shop is suddenly slow. Where do I look?',
  goals: ['Read a plan from the inside out', 'Spot the three classic problems', 'Understand dead rows and VACUUM'],
  blocks: [
    message(
      'pager',
      'Text message · 2:14 AM',
      `**The shop is very slow.** The database has been at 98% CPU for 5 minutes.
      Busiest query: \`SELECT … FROM orders WHERE roastery_id = $1 AND status = 'pending' ORDER BY created_at LIMIT 50\``,
    ),
    message(
      'bima',
      'Text message · 2:16 AM',
      `It woke me up too. Don't restart anything yet. Ask Postgres for the plan with \`EXPLAIN ANALYZE\`, so we can look before we guess.`,
    ),
    text(`
## Find the query first

\`pg_stat_statements\` keeps a total for every query shape: how often it ran and how long that took altogether. Sort by **total** time instead of by the slowest single run, because a 150 ms query that runs 40 times a second hurts far more than a 10-second report at night.
`),
    {
      t: 'code',
      title: 'The five queries that cost the most',
      lang: 'sql',
      code: `SELECT calls,
  round(total_exec_time) AS total_ms,
  round(mean_exec_time::numeric, 2) AS mean_ms,
  query
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 5;`,
      md: 'It is an extension. Add it to `shared_preload_libraries` before you need it. Most hosted databases have it switched on.',
    },
    text(`
## Read the plan

Before you leave, a navigation app picks a route and says "35 minutes". How long it really takes, you know when you arrive.

The [[planner]] picks its route, too, from what it knows about your data. \`EXPLAIN\` prints that plan with its estimates, before the trip. \`EXPLAIN ANALYZE\` also **runs** the query and prints what really happened. Start at the most indented line, where the rows come from, and read outwards.

These plans were recorded on 10 million orders. In your terminal, a step and all its numbers stand on one long line. Here the two brackets have lines of their own, the estimate above and the measurement below it. The numbers in the circles match the notes under each plan.
`),
    {
      t: 'plan',
      id: 'plan-incident',
      title: 'The query that woke you up',
      key: 'incident',
      sql: `SELECT id, customer_id, total_idr, created_at\nFROM orders\nWHERE roastery_id = 3 AND status = 'pending'\nORDER BY created_at\nLIMIT 50;`,
      notes: [
        {
          match: 'Parallel Seq Scan',
          md: 'Start here. Three processes together read the whole table, because no index fits this query.',
        },
        {
          match: 'Rows Removed by Filter: 3',
          md: 'This is the problem. Each process read 3.3 million rows and threw them away to keep about 4,250. A large number here nearly always means a missing index.',
        },
        {
          match: 'Sort Method: top-N',
          md: 'The rows that are left get sorted, only to find the first 50. With an index in the right order, Postgres could skip this step.',
        },
        {
          match: 'Buffers: shared hit=107101',
          md: 'For 50 rows, Postgres touches 107,101 pages of 8 KB, which is 837 MB of memory traffic. And that happens for every dashboard that is open.',
        },
        {
          match: 'Execution Time',
          md: "151 ms doesn't sound like much. But at 40 calls per second it adds up to six seconds of work every second, and each call uses three processes.",
        },
      ],
    },
    text(`
The dashboard only ever asks for pending orders, and only 0.5% of all orders are pending. A [[partial index]] holds just those, already sorted by time within each roastery.
`),
    {
      t: 'code',
      title: 'The fix, at 2:31 AM',
      lang: 'sql',
      code: `CREATE INDEX CONCURRENTLY orders_pending_idx
ON orders (roastery_id, created_at)
WHERE status = 'pending';`,
    },
    {
      t: 'plan',
      id: 'plan-fixed',
      title: 'The same query, one minute later',
      key: 'incident-fixed',
      sql: `SELECT id, customer_id, total_idr, created_at\nFROM orders\nWHERE roastery_id = 3 AND status = 'pending'\nORDER BY created_at\nLIMIT 50;`,
      notes: [
        {
          match: 'Index Scan using',
          md: 'The sort and the filter line are gone. The index is already in the right order, so Postgres reads 50 entries and stops.',
        },
        { match: 'Buffers: shared hit=50', md: '50 pages instead of 107,101.' },
        { match: 'Execution Time', md: 'From 151 ms to 0.016 ms, with an index of 1.5 MB. Go back to sleep.' },
      ],
    },
    idea(
      'Compare the estimate with the real count',
      `Each step has two row counts, the estimate in the first bracket and the real count in the second. If they differ by ten times or more, the planner chose its strategy for a very different table from the one you have. Fix the *estimate* before you add an index.`,
    ),
    text(`
## When the estimate is wrong

The planner estimates from statistics that Postgres collects about each table, and those can be out of date. Here, a script moved 400,000 orders to a new status, \`on_hold\`, and the statistics still say that status does not exist.
`),
    {
      t: 'plan',
      id: 'plan-stale',
      title: 'Planned for 1 row, got 400,000',
      key: 'stats-stale',
      sql: `SELECT o.id, c.email\nFROM orders o\nJOIN customers c\n  ON c.id = o.customer_id\nWHERE o.status = 'on_hold';`,
      notes: [
        {
          match: 'Nested Loop',
          md: 'Postgres expected `rows=1` and got `rows=400000`. A loop is the best plan for one row, but a bad one for 400,000.',
        },
        {
          match: 'loops=400000',
          md: 'The lookup ran once per order. The times and row counts on a line are *per loop*, so multiply them by `loops`.',
        },
        {
          match: 'Execution Time',
          md: "578 ms. After `ANALYZE orders;` the planner expects 381,077 rows, switches to a *hash join*, and needs 247 ms. That join reads the customers once into a hash map and then looks up every order in it. You don't have to add an index or change any code for that.",
        },
      ],
      md: 'Autovacuum refreshes statistics by itself, but not in the second after a bulk change. End every large import or backfill with `ANALYZE table_name;`.',
    },
    text(`
## EXPLAIN ANALYZE runs the statement

The real times have to come from somewhere, so \`ANALYZE\` executes whatever you put behind it. For a \`SELECT\` that is harmless.
`),
    comparison({
      id: 'explain-delete',
      title: 'Measuring a DELETE',
      weaker: {
        tag: 'You just deleted them',
        sql: `EXPLAIN (ANALYZE, COSTS off, TIMING off, SUMMARY off, BUFFERS off)\nDELETE FROM orders WHERE status = 'refunded';\n\nSELECT count(*) AS refunded_left FROM orders WHERE status = 'refunded';`,
      },
      better: {
        tag: 'Measure, then undo',
        sql: `BEGIN;\nEXPLAIN (ANALYZE, COSTS off, TIMING off, SUMMARY off, BUFFERS off)\nDELETE FROM orders WHERE status = 'refunded';\nROLLBACK;\n\nSELECT count(*) AS refunded_left FROM orders WHERE status = 'refunded';`,
      },
      why: `Plain \`EXPLAIN\` only plans. \`ANALYZE\` executes, also for \`DELETE\` and \`UPDATE\`. A rollback undoes the changes, but while the statement runs, it still holds its locks.`,
    }),
    text(`
## What an UPDATE really does

In a paper cash book, you don't erase a mistake. You cross out the line and write a new one below it. Everybody can still read the old line, and the book fills up faster.

An \`UPDATE\` works like that. Postgres never overwrites a row. It writes a **new version** and marks the old one as dead, so that readers who started earlier can still see it. That is [[MVCC]], and it is the reason why readers never have to wait.

You can see this happen. \`ctid\` is the physical place of a row: page number and position.
`),
    example({
      id: 'mvcc',
      title: 'Watch a row move',
      presets: [
        {
          label: 'UPDATE moves it',
          sql: `SELECT ctid, id, status FROM orders WHERE id = 5005;\n\nUPDATE orders SET status = 'paid' WHERE id = 5005;\n\nSELECT ctid, id, status FROM orders WHERE id = 5005;`,
          note: 'Same `id`, new place. The old version is still in the file, as a [[dead tuple]].',
        },
        {
          label: 'DELETE frees nothing',
          sql: `CREATE TABLE logs AS\nSELECT n, repeat('x', 200) AS line\nFROM generate_series(1, 5000) AS n;\nVACUUM logs;\nSELECT pg_relation_size('logs') / 8192 AS pages;\n\nDELETE FROM logs WHERE n > 100;\nSELECT pg_relation_size('logs') / 8192 AS pages_after_delete;`,
          ask: '98% of the rows are deleted. How much smaller is the table?',
          note: "It isn't. The table has as many pages as before, because the rows are only marked as dead.",
        },
        {
          label: 'VACUUM reuses it',
          sql: `CREATE TABLE logs AS\nSELECT n, repeat('x', 200) AS line\nFROM generate_series(1, 5000) AS n;\nDELETE FROM logs WHERE n % 50 <> 0;\nVACUUM logs;\nSELECT pg_relation_size('logs') / 8192 AS pages_after_vacuum;\n\nINSERT INTO logs SELECT n, repeat('y', 200) FROM generate_series(1, 4000) AS n;\nSELECT pg_relation_size('logs') / 8192 AS pages_after_insert;`,
          note: '`VACUUM` keeps the file size, but marks the space as free, and the 4,000 new rows fit into it. To give space back to the disk, Postgres 19 has `REPACK (CONCURRENTLY)`. `VACUUM FULL` does it too, but locks the table.',
        },
      ],
    }),
    {
      t: 'plan',
      id: 'plan-heap-fetches',
      title: 'A covering index before VACUUM',
      key: 'index-only-stale',
      sql: `SELECT sum(total_idr) FROM orders\nWHERE roastery_id = 3\n  AND created_at >= '2026-06-01' AND created_at < '2026-06-08';`,
      notes: [
        {
          match: 'Index Only Scan',
          md: 'The index contains every column the query needs, so the table should not be opened at all.',
        },
        {
          match: 'Heap Fetches',
          md: "It was opened anyway, 30,470 times. After many updates, the index can't know which versions are visible, so Postgres checks the table. `VACUUM` records which pages are clean, and this number returns to 0.",
        },
        { match: 'Buffers: shared hit=32197', md: 'The same query read 292 pages on a freshly vacuumed table.' },
      ],
      md: 'Autovacuum does this in the background. **Never switch it off.** What stops it from working is a transaction that stays open for hours: old versions cannot be removed while somebody might still need them.',
    },
    {
      t: 'snippet',
      id: 'slow-query-log',
      title: 'Find slow queries before they wake you up',
      md: `Name your queries and time them in one place. On the server, \`log_min_duration_statement\` and \`auto_explain\` do the same without any code.`,
    },
    checkYourself(
      {
        id: 'which-first',
        read: 'find-the-query-first',
        q: 'Query A takes 8 seconds and runs once a night. Query B takes 90 ms and runs 30 times a second. Which one do you look at first?',
        options: [
          { text: 'B, because its time adds up to more', ok: true },
          {
            text: 'A, because it is the slowest',
            hint: 'Add it up for one hour. How many seconds of work does each of them cause?',
          },
          {
            text: 'Neither, both are fast enough',
            hint: '90 ms is fine for one visitor. What do 30 of them add up to in a second?',
          },
        ],
        why: 'B causes 2.7 seconds of work every second, all day long. A causes 8 seconds a night. This is why you sort by total time.',
      },
      {
        id: 'thrown-away',
        read: 'read-the-plan',
        q: 'A query returns 12 rows, and its plan says `Rows Removed by Filter: 2400000`. What does that tell you?',
        options: [
          { text: 'It reads millions of rows to find 12', ok: true },
          {
            text: 'It deletes millions of rows',
            hint: 'A `SELECT` deletes nothing. What did Postgres have to do with these rows before it could leave them out?',
          },
          {
            text: 'The table is full of dead rows',
            hint: 'Dead rows don’t get as far as the filter. Which part of your query is the filter?',
          },
        ],
        why: 'Postgres read every one of them, checked your `WHERE`, and dropped them. When so many rows are read for so few results, an index is usually missing.',
      },
      {
        id: 'times-loops',
        read: 'when-the-estimate-is-wrong',
        q: 'A line in a plan says `actual time=0.001..0.002 rows=1 loops=500000`. How long did this step take in total?',
        options: [
          { text: 'About one second', ok: true },
          { text: '0.002 ms', hint: 'The times on a line are for one loop. How many loops were there?' },
          {
            text: 'You can’t tell from this line',
            hint: 'Everything you need is there. Which two numbers do you multiply?',
          },
        ],
        why: '0.002 ms × 500,000 loops makes 1000 ms. A step that looks tiny can still be the most expensive one in the plan.',
      },
      {
        id: 'measure-delete',
        read: 'explain-analyze-runs-the-statement',
        q: 'You want to know how long a large `DELETE` will take, so you put `EXPLAIN ANALYZE` in front of it and run it in production. What happens?',
        options: [
          { text: 'The rows are deleted', ok: true },
          {
            text: 'You see the plan, and the data stays as it is',
            hint: 'That is what `EXPLAIN` does without `ANALYZE`. Where would the real times come from?',
          },
          {
            text: 'Postgres refuses, because it isn’t a `SELECT`',
            hint: 'It accepts an `UPDATE` or a `DELETE` just as well. What does `ANALYZE` do that `EXPLAIN` doesn’t?',
          },
        ],
        why: '`ANALYZE` gets its times by really running the statement. Put it between `BEGIN` and `ROLLBACK`, and remember that it still takes its locks while it runs.',
        proof: {
          sql: `EXPLAIN (ANALYZE, COSTS off, TIMING off, SUMMARY off, BUFFERS off) DELETE FROM opt_outs; SELECT count(*) FROM opt_outs`,
          is: '0',
        },
      },
      {
        id: 'still-full',
        read: 'what-an-update-really-does',
        q: 'The disk is nearly full, so you delete 90% of the log table. The free space doesn’t change. Why?',
        options: [
          { text: 'The rows are only marked as dead', ok: true },
          {
            text: 'The `DELETE` hasn’t been committed yet',
            hint: 'Suppose you did commit it. What does Postgres leave in the file for readers who started earlier?',
          },
          {
            text: 'The indexes still hold a copy of the rows',
            hint: 'Look at the table itself, which hasn’t become smaller either. What happened to the old rows in it?',
          },
        ],
        why: '`VACUUM` later frees that space for new rows in the same table, but the file keeps its size. To give the space back to the disk, you need `REPACK` or `VACUUM FULL`.',
        proof: {
          sql: `CREATE TABLE logs AS SELECT n, repeat('x', 200) AS line FROM generate_series(1, 2000) AS n; CREATE TABLE sizes AS SELECT pg_relation_size('logs') AS before; DELETE FROM logs WHERE n > 200; SELECT pg_relation_size('logs') - before FROM sizes`,
          is: '0',
        },
      },
      {
        id: 'vacuum-stuck',
        read: 'what-an-update-really-does',
        q: 'Autovacuum is on, but the number of dead rows keeps growing. What do you look for?',
        options: [
          { text: 'A transaction that has been open for hours', ok: true },
          {
            text: 'A query without an index',
            hint: 'That makes reading slow. Who might still need the old versions of these rows?',
          },
          {
            text: 'Statistics that are out of date',
            hint: 'Those lead to bad plans. What stops Postgres from throwing old versions away?',
          },
        ],
        why: 'As long as an old transaction might still look at a row version, `VACUUM` has to keep it. End that transaction, and the next run can clean up.',
      },
    ),
    yourTurn,
    drill({
      id: 'explain',
      title: 'Write the 2:31 AM fix',
      prompt: `The table has about 8,000 orders and no useful index. Create **one** index that lets this query run **without a sequential scan and without a sort**, and that contains **only pending orders**: \`SELECT id FROM orders WHERE roastery_id = 3 AND status = 'pending' ORDER BY created_at LIMIT 50\`.`,
      setup: `INSERT INTO orders
  (customer_id, roastery_id, bean, status, total_idr, created_at)
SELECT 101 + n % 8, 1 + n % 4, 'Bali Kintamani',
  CASE WHEN n % 19 = 0 THEN 'pending' ELSE 'paid' END,
  90000, timestamptz '2025-01-01' + n * interval '1 hour'
FROM generate_series(1, 8000) AS n;
DROP INDEX orders_roastery_id_idx;`,
      starter: `CREATE INDEX orders_status_idx\nON orders (status);`,
      solution: `CREATE INDEX orders_pending_idx\nON orders (roastery_id, created_at)\nWHERE status = 'pending';`,
      probe: `
        ANALYZE orders;
        SET enable_seqscan = off; SET enable_bitmapscan = off; SET enable_sort = off;
        CREATE FUNCTION pg_temp.plan_lines() RETURNS SETOF TEXT LANGUAGE plpgsql AS $$
        BEGIN
          RETURN QUERY EXECUTE 'EXPLAIN (COSTS off) SELECT id FROM orders WHERE roastery_id = 3 AND status = ''pending'' ORDER BY created_at LIMIT 50';
        END $$;
        SELECT 'reads every row' AS "check", CASE WHEN bool_or(l LIKE '%Seq Scan%') THEN 'yes' ELSE 'no' END AS result FROM pg_temp.plan_lines() l
        UNION ALL SELECT 'needs a sort', CASE WHEN bool_or(l LIKE '%Sort%') THEN 'yes' ELSE 'no' END FROM pg_temp.plan_lines() l
        UNION ALL SELECT 'filters after the index', CASE WHEN bool_or(l LIKE '%Filter:%') THEN 'yes' ELSE 'no' END FROM pg_temp.plan_lines() l
        UNION ALL SELECT 'holds only pending orders', CASE WHEN count(*) > 0 THEN 'yes' ELSE 'no' END FROM pg_index WHERE indrelid = 'orders'::regclass AND pg_get_expr(indpred, indrelid) LIKE '%pending%';`,
      hidden: `DELETE FROM orders WHERE id > 5020 AND id % 3 = 0;`,
      hiddenNote: 'It has fewer rows.',
      hints: [
        'Equality first, then the sort column: `(roastery_id, created_at)`.',
        "A partial index ends with its own `WHERE status = 'pending'`.",
      ],
      debrief:
        "The grader checked the plan, so it doesn't matter how you wrote the index. With only 8,000 rows a scan and a sort can still be cheapest, so it switched those off to see what your index *can* do. You can leave `status` out of the column list, because every entry has the same status.",
      accept: [
        `create index on orders using btree (roastery_id, created_at, id) where status = 'pending'`,
        `CREATE INDEX p ON orders (roastery_id, created_at) INCLUDE (id) WHERE (status = 'pending')`,
      ],
      reject: [
        `CREATE INDEX i ON orders (roastery_id, status, created_at)`,
        `CREATE INDEX i ON orders (created_at) WHERE status = 'pending'`,
        `CREATE INDEX i ON orders (roastery_id) WHERE status = 'pending'`,
      ],
    }),
    docs(
      ['Using EXPLAIN', 'https://www.postgresql.org/docs/current/using-explain.html'],
      ['pg_stat_statements', 'https://www.postgresql.org/docs/current/pgstatstatements.html'],
      ['Routine vacuuming', 'https://www.postgresql.org/docs/current/routine-vacuuming.html'],
      ['Partial indexes', 'https://www.postgresql.org/docs/current/indexes-partial.html'],
    ),
  ],
})
