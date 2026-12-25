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
  id: 'reports',
  n: 7,
  title: 'Sales reports and the midnight problem',
  part: 'first-month',
  roast: 'medium',
  question: 'How do I build a whole report in one query, and which day is it?',
  goals: ['Several totals in one pass', 'Add a grand total', 'Group by the right calendar day'],
  blocks: [
    message(
      'maya',
      '#general · Friday, 2:00 PM',
      `I'm doing our books this weekend. Can I get one table with a line per roastery: money collected, refunds, open orders, **and a grand total**?
      Oh, and our accountant in Jakarta says that orders placed after midnight show up on *yesterday's* report. Can you look?`,
    ),
    text(`
## Several totals from one read

To see what is in a jar of mixed coins, you go through it once and keep a tally for each kind. Three queries with three different \`WHERE\` clauses would empty the same jar three times. With \`FILTER\`, one query is enough: Postgres reads the table once, and every aggregate picks its own rows.
`),
    example({
      id: 'filter',
      title: 'One line per roastery',
      presets: [
        {
          label: 'FILTER',
          sql: `SELECT r.name,\n  sum(o.total_idr)\n    FILTER (WHERE o.status IN ('paid', 'shipped')) AS collected,\n  sum(o.total_idr)\n    FILTER (WHERE o.status = 'refunded') AS refunded,\n  count(*)\n    FILTER (WHERE o.status = 'pending') AS open_orders\nFROM orders o\nJOIN roasteries r\n  ON r.id = o.roastery_id\nGROUP BY r.name\nORDER BY r.name;`,
          note: 'Two roasteries have no refunds, and their cell is empty, because `sum()` of zero rows is `NULL`. A `count()` of zero rows would be 0.',
        },
        {
          label: 'No empty cells',
          sql: `SELECT r.name,\n  coalesce(sum(o.total_idr)\n    FILTER (WHERE o.status IN ('paid', 'shipped')), 0) AS collected,\n  coalesce(sum(o.total_idr)\n    FILTER (WHERE o.status = 'refunded'), 0) AS refunded,\n  count(*)\n    FILTER (WHERE o.status = 'pending') AS open_orders\nFROM orders o\nJOIN roasteries r\n  ON r.id = o.roastery_id\nGROUP BY r.name\nORDER BY r.name;`,
          note: '`coalesce(x, 0)` does the same as `x ?? 0`.',
        },
        {
          label: '+ grand total',
          sql: `SELECT\n  CASE WHEN grouping(r.name) = 1 THEN 'All roasteries'\n    ELSE r.name END AS roastery,\n  sum(o.total_idr)\n    FILTER (WHERE o.status IN ('paid', 'shipped')) AS collected,\n  count(*)\n    FILTER (WHERE o.status = 'pending') AS open_orders\nFROM orders o\nJOIN roasteries r\n  ON r.id = o.roastery_id\nGROUP BY ROLLUP (r.name)\nORDER BY grouping(r.name), r.name;`,
          note: '`ROLLUP` adds a summary row whose name is `NULL`. `grouping()` returns 1 on that row, so you can give it a label and sort it last. The label comes from `CASE WHEN … THEN … ELSE … END`, which is how you write an if/else in SQL.',
        },
        {
          label: 'Share of total',
          sql: `SELECT r.name,\n  round(100.0 * sum(o.total_idr)\n    / sum(sum(o.total_idr)) OVER (), 1) AS percent\nFROM orders o\nJOIN roasteries r\n  ON r.id = o.roastery_id\nWHERE o.status IN ('paid', 'shipped')\nGROUP BY r.name\nORDER BY percent DESC;`,
          note: 'The inner `sum` is per roastery. The outer one adds those sums up without removing rows. {ep:windows} explains `OVER`.',
        },
      ],
    }),
    text(`
## Which day is it?

When a friend in Jakarta sends you "Happy new year!" at midnight, it is five in the afternoon in London, and still 31 December. Both clocks are right, and both show the same instant.

\`TIMESTAMPTZ\` stores that instant, always in UTC. Which day it is depends on where you are. Order 5002 arrived at 17:30 UTC on 6 November, which is half past midnight on the 7th in Jakarta.
`),
    example({
      id: 'time-zones',
      title: 'One instant, two calendar days',
      presets: [
        {
          label: 'Compare the days',
          sql: `SELECT id, created_at,\n  created_at::date AS utc_day,\n  (created_at AT TIME ZONE 'Asia/Jakarta')::date AS jakarta_day\nFROM orders\nWHERE roastery_id = 1\nORDER BY id;`,
          note: 'Half of these eight orders move to the next day. `::date` uses the time zone of the *connection*, so `utc_day` can change when a server setting changes.',
        },
        {
          label: 'Revenue per day',
          sql: `SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS jakarta_day,\n  sum(total_idr) AS rupiah\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY 1\nORDER BY 1\nLIMIT 5;`,
          note: "Always write the zone in the query, and use a name such as `Asia/Jakarta`. With `AT TIME ZONE '+07'` you would go the wrong way, because in that notation a plus means *west* of London. A name also knows when a place switches to daylight saving time.",
        },
        {
          label: 'Fill the empty days',
          sql: `SELECT d::date AS day, coalesce(sum(o.total_idr), 0) AS rupiah\nFROM generate_series('2026-11-01'::timestamp, '2026-11-08', '1 day') AS d\nLEFT JOIN orders o\n  ON (o.created_at AT TIME ZONE 'Asia/Jakarta')::date = d::date\n  AND o.status IN ('paid', 'shipped')\nGROUP BY d\nORDER BY d;`,
          note: 'On a chart, a day without sales should show a zero. `generate_series` makes one row per day, and the left join adds the orders to it.',
        },
      ],
    }),
    comparison({
      id: 'between-dates',
      title: 'BETWEEN loses the last day',
      weaker: {
        tag: 'Misses 30 November',
        sql: `SELECT count(*) AS november_orders\nFROM orders\nWHERE created_at\n  BETWEEN '2026-11-01 Asia/Jakarta'\n  AND '2026-11-30 Asia/Jakarta';`,
      },
      better: {
        tag: 'Start included, end excluded',
        sql: `SELECT count(*) AS november_orders\nFROM orders\nWHERE created_at >= '2026-11-01 Asia/Jakarta'\n  AND created_at <  '2026-12-01 Asia/Jakarta';`,
      },
      why: `\`'2026-11-30 Asia/Jakarta'\` means midnight at the **start** of that day, so everything later on the 30th is lost. A half-open range doesn't have that problem. It also works for months of any length, and it can use an index. If you leave the zone out, Postgres takes midnight in the zone of the connection, and here that would add order 5020, which arrived on 1 December in Jakarta.`,
    }),
    idea(
      'Store UTC, choose the zone when you read',
      `Save instants as \`TIMESTAMPTZ\`. Convert to a local day only in the query, or in the browser with \`Intl.DateTimeFormat\`, and always name the zone. If you don't, "today" means whatever zone the server happens to be in.`,
    ),
    {
      t: 'snippet',
      id: 'report-types',
      title: 'One pass in SQL instead of a loop in Node',
      md: `If you fetch every order and total them in JavaScript, you move megabytes over the network to get one small row per day. Let Postgres do the sum, and parse the few numbers that come back. The "Rp" and the dots are only for the screen, so they are added at the very end.`,
    },
    checkYourself(
      {
        id: 'empty-cell',
        read: 'several-totals-from-one-read',
        q: 'In the report, the refund total of Kintamani Labs is empty. A colleague says the query is broken. What do you tell them?',
        options: [
          { text: 'The roastery has no refunds, so `sum()` had nothing to add', ok: true },
          {
            text: '`FILTER` removed the roastery from the report',
            hint: 'Its row is still there, with other numbers in it. What does `FILTER` limit?',
          },
          {
            text: 'The refunds add up to Rp 0',
            hint: 'Then the cell would say 0. What does `sum()` return when not a single row reaches it?',
          },
        ],
        why: '`sum()` of zero rows is `NULL`. If you want to see a 0 there, wrap it: `coalesce(sum(…), 0)`.',
        proof: {
          sql: `SELECT sum(total_idr) FILTER (WHERE status = 'refunded') FROM orders WHERE roastery_id = 1`,
          is: 'NULL',
        },
      },
      {
        id: 'filter-or-where',
        read: 'several-totals-from-one-read',
        q: 'One row should show the money collected, the money refunded and the number of all orders. Why isn’t a `WHERE` enough for this?',
        options: [
          { text: 'It removes rows that the other totals need', ok: true },
          {
            text: '`WHERE` can’t be used together with `sum()`',
            hint: "You did exactly that in episode 2. How many of the three totals would a `WHERE status = 'refunded'` affect?",
          },
          {
            text: 'It would read the table three times',
            hint: 'A query with a `WHERE` reads the table once. Which rows are left for the second and the third total?',
          },
        ],
        why: '`WHERE` applies to the whole query. `FILTER` belongs to one aggregate, so each total can pick its own rows from the same read.',
      },
      {
        id: 'which-month',
        read: 'which-day-is-it',
        q: 'An order arrives on 30 November at 18:20 UTC. In which month does a report for Jakarta (UTC+7) count it?',
        options: [
          { text: 'December', ok: true },
          { text: 'November', hint: 'Add seven hours to 18:20. What does the calendar in Jakarta say?' },
          {
            text: 'It depends on when you run the report',
            hint: 'The order happened at one instant, and that doesn’t change. What did the clocks in Jakarta show then?',
          },
        ],
        why: 'In Jakarta it was already 01:20 on 1 December. The instant is the same everywhere, but the time zone decides which day it belongs to.',
        proof: {
          sql: `SELECT to_char(created_at AT TIME ZONE 'Asia/Jakarta', 'DD Mon HH24:MI') FROM orders WHERE id = 5020`,
          is: '01 Dec 01:20',
        },
      },
      {
        id: 'one-week',
        read: 'which-day-is-it',
        q: 'The connection is set to `Asia/Jakarta`. You need the orders from Monday 2 November to the end of Sunday 8 November, Jakarta time. Which condition is right?',
        options: [
          { text: "`created_at >= '2026-11-02' AND created_at < '2026-11-09'`", ok: true },
          {
            text: "`created_at BETWEEN '2026-11-02' AND '2026-11-08'`",
            hint: 'At what time on 8 November does this range end?',
          },
          {
            text: "`created_at BETWEEN '2026-11-02' AND '2026-11-09'`",
            hint: 'Now Sunday is in. What about an order at exactly midnight, when the 9th begins?',
          },
        ],
        why: 'A date without a time means midnight, the very start of that day. So start at the first day, and stop just before the day after the last one.',
        proof: {
          sql: `SET timezone = 'Asia/Jakarta'; SELECT id FROM orders WHERE created_at >= '2026-11-02' AND created_at < '2026-11-09' ORDER BY id`,
          is: '5002 / 5003',
        },
      },
      {
        id: 'missing-days',
        read: 'which-day-is-it',
        q: 'Your chart of orders per day jumps from the 1st to the 7th, because nothing was sold in between. How do you get a zero for those days?',
        options: [
          { text: 'Make a list of days, then `LEFT JOIN` the orders', ok: true },
          {
            text: 'Write `coalesce(count(*), 0)`',
            hint: '`coalesce` replaces a `NULL` in a row. Is there a row for the 3rd at all?',
          },
          {
            text: 'Add the day to `GROUP BY`',
            hint: '`GROUP BY` makes groups out of rows. Which rows could make a group for the 3rd?',
          },
        ],
        why: 'A day without orders has no rows, so it can’t form a group. `generate_series` supplies the days, and the left join keeps the empty ones.',
      },
    ),
    yourTurn,
    drill({
      id: 'reports',
      title: 'The Jakarta daily report',
      prompt: `For each **Jakarta calendar day** that had orders, return the \`day\` as a date, the money \`collected\` (paid or shipped, \`0\` when there was none) and the number of \`refunds\`. Oldest day first.`,
      starter: `SELECT created_at::date AS day,\n  sum(total_idr) AS collected\nFROM orders\nGROUP BY 1\nORDER BY 1;`,
      solution: `SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS day,\n  coalesce(sum(total_idr)\n    FILTER (WHERE status IN ('paid', 'shipped')), 0) AS collected,\n  count(*) FILTER (WHERE status = 'refunded') AS refunds\nFROM orders\nGROUP BY 1\nORDER BY 1;`,
      ordered: true,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, created_at) VALUES (101, 1, 'paid', 55000, '2026-12-31T16:59:59Z'), (101, 1, 'paid', 80000, '2026-12-31T17:00:00Z'), (102, 2, 'refunded', 95000, '2026-12-31T18:00:00Z');`,
      hiddenNote: 'It has orders one second apart around midnight in Jakarta.',
      hints: [
        "`(created_at AT TIME ZONE 'Asia/Jakarta')::date` is the local day.",
        'Do not filter the statuses in `WHERE`, or days with only a refund disappear. Use `FILTER`.',
        'Wrap the filtered `sum` in `coalesce(…, 0)`.',
      ],
      debrief:
        'The named zone puts the orders around midnight on the right day. `FILTER` keeps the days that only have a refund, and `coalesce` turns their missing sum into a 0.',
      accept: [
        `SELECT (date_trunc('day', created_at, 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')::date AS d, sum(CASE WHEN status IN ('paid','shipped') THEN total_idr ELSE 0 END), sum((status = 'refunded')::int) FROM orders GROUP BY 1 ORDER BY 1`,
      ],
      reject: [
        `SELECT created_at::date, coalesce(sum(total_idr) FILTER (WHERE status IN ('paid','shipped')), 0), count(*) FILTER (WHERE status = 'refunded') FROM orders GROUP BY 1 ORDER BY 1`,
        `SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date, sum(total_idr) FILTER (WHERE status IN ('paid','shipped')), count(*) FILTER (WHERE status = 'refunded') FROM orders GROUP BY 1 ORDER BY 1`,
        `SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date, sum(total_idr), 0 FROM orders WHERE status IN ('paid','shipped') GROUP BY 1 ORDER BY 1`,
      ],
    }),
    drill({
      id: 'no-gaps',
      title: 'A chart without gaps',
      prompt: `Maya's chart shows **14 to 20 November**, in Jakarta days. Return one row per day with the \`day\` and the number of orders, whatever their status. A day without orders shows \`0\`. Oldest day first. The seven days are already there.`,
      starter: `SELECT d::date AS day\nFROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d\nORDER BY d;`,
      solution: `SELECT d::date AS day, count(o.id) AS orders\nFROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d\nLEFT JOIN orders o\n  ON (o.created_at AT TIME ZONE 'Asia/Jakarta')::date = d::date\nGROUP BY d\nORDER BY d;`,
      ordered: true,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, created_at) VALUES (101, 1, 'paid', 55000, '2026-11-16T16:59:59Z'), (101, 1, 'pending', 80000, '2026-11-16T17:00:00Z'), (102, 2, 'paid', 95000, '2026-11-20T17:00:00Z');`,
      hiddenNote: 'It has orders right before and after midnight in Jakarta.',
      hints: [
        'Join the orders to the days, and keep the days that have none.',
        "The local day of an order is `(o.created_at AT TIME ZONE 'Asia/Jakarta')::date`. Compare it with `d::date` in the `ON`.",
        'On an empty day, `count(*)` says 1, because the day itself is a row. Which column should you count?',
      ],
      debrief:
        'The days come from `generate_series`, and the orders are only added to them. A query that starts from `orders` can never show a day on which nothing happened.',
      accept: [
        `SELECT d::date, (SELECT count(*) FROM orders o WHERE (o.created_at AT TIME ZONE 'Asia/Jakarta')::date = d::date) FROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d ORDER BY 1`,
      ],
      reject: [
        `SELECT d::date, count(*) FROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d LEFT JOIN orders o ON (o.created_at AT TIME ZONE 'Asia/Jakarta')::date = d::date GROUP BY d ORDER BY d`,
        `SELECT d::date, count(o.id) FROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d LEFT JOIN orders o ON o.created_at::date = d::date GROUP BY d ORDER BY d`,
        `SELECT d::date, count(o.id) FROM generate_series('2026-11-14'::timestamp, '2026-11-20', '1 day') AS d JOIN orders o ON (o.created_at AT TIME ZONE 'Asia/Jakarta')::date = d::date GROUP BY d ORDER BY d`,
      ],
    }),
    docs(
      ['Date and time functions', 'https://www.postgresql.org/docs/current/functions-datetime.html'],
      [
        'Grouping sets and ROLLUP',
        'https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUPING-SETS',
      ],
      ['generate_series', 'https://www.postgresql.org/docs/current/functions-srf.html'],
    ),
  ],
})
