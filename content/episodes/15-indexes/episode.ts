import {
  checkYourself,
  comparison,
  debt,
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
  id: 'indexes',
  n: 15,
  title: 'Indexes, and paging through ten million rows',
  part: 'ten-million-orders',
  roast: 'espresso',
  question: 'Why is this query slow, and which index makes it fast?',
  goals: ['Know what an index is', 'Write conditions an index can use', 'Page without OFFSET'],
  blocks: [
    message(
      'tari',
      '#packing · month 9',
      `We've passed **10 million orders**! But page 500 of my order list takes forever, and when I type "bali" in the search bar, the whole page freezes.`,
    ),
    text(`
All timings in this episode were measured on Postgres 19 with 10 million orders (871 MB) on a laptop, with all data already in memory. Your numbers will be different, so look at the *ratios*.

## What an index is

Postgres stores rows in 8 KB blocks called [[page|pages]], in no useful order. To find one order without help, it must read all of them. A [[B-tree]] index is a sorted copy of one or more columns, with a pointer to each row. Postgres can find a value in it the way you find a word in a dictionary.
`),
    { t: 'widget', name: 'pages' },
    text(`
You pay for an index, too. A new word can't just go at the end of a dictionary, it has to go in its place between the others. In the same way, every \`INSERT\`, and many \`UPDATE\`s, must also write to the index, and it takes memory that your data could use. So add one when a real query needs it.

## The order of columns

An index on \`(roastery_id, created_at)\` is sorted by roastery first, and by time *inside* each roastery. Like a phone book sorted by last name, then first name, it is perfect for "Tan, Nadia" and poor for "everyone called Nadia".
`),
    {
      t: 'table',
      caption: 'What an index on (roastery_id, created_at) can do',
      head: ['Query', 'Uses the index?'],
      rows: [
        ['`WHERE roastery_id = 3`', 'Yes'],
        ['`WHERE roastery_id = 3 AND created_at > …`', 'Yes, with both columns'],
        ['`WHERE roastery_id = 3 ORDER BY created_at`', 'Yes, and no sort is needed'],
        [
          '`WHERE created_at > …`',
          'Sometimes. Since Postgres 18, a *skip scan* can jump from roastery to roastery. With 4 roasteries that took 0.11 ms. With a million, it would not pay.',
        ],
      ],
    },
    idea(
      'Equality first, then range or sort',
      `Put the columns you compare with \`=\` first, and after them the one you use for a range or a sort. If you get the order right, one index can often replace three.`,
    ),
    text(`
## Write conditions the index can use

A phone book is no help if you want everybody whose last name has five letters. They are all in there, but the book isn't sorted by length.

An index on \`created_at\` is sorted by the plain value of \`created_at\`. If you write \`date_trunc('month', created_at)\`, you ask for something the index isn't sorted by, so Postgres can't search it.
`),
    example({
      id: 'sargable',
      title: 'Read the plan',
      setup: `INSERT INTO orders
  (customer_id, roastery_id, bean, status, total_idr, created_at)
SELECT 101 + n % 8, 1 + n % 4, 'Bali Kintamani', 'paid',
  90000, timestamptz '2025-01-01' + n * interval '1 hour'
FROM generate_series(1, 8000) AS n;
CREATE INDEX orders_created_at_idx ON orders (created_at);
ANALYZE orders;`,
      presets: [
        {
          label: 'Function on the column',
          sql: `EXPLAIN (COSTS off)\nSELECT count(*) FROM orders\nWHERE date_trunc('month', created_at) = '2025-03-01';`,
          note: '`Seq Scan` means that Postgres reads every row. At 10 million rows, the same kind of query took 674 ms. (This example first adds 8,000 orders and an index on `created_at`.)',
        },
        {
          label: 'Range on the column',
          sql: `EXPLAIN (COSTS off)\nSELECT count(*) FROM orders\nWHERE created_at >= '2025-03-01'\n  AND created_at <  '2025-04-01';`,
          note: 'With an `Index Only Scan`, Postgres jumps to the first match and reads until the last. At 10 million rows that took 2 ms instead of 674.',
        },
        {
          label: 'Index the function',
          sql: `CREATE INDEX customers_email_lower_idx ON customers (lower(email));\nSET enable_seqscan = off;  -- 8 rows: force the index, to show that it fits\n\nEXPLAIN (COSTS off)\nSELECT id FROM customers WHERE lower(email) = 'nadia@dev.io';`,
          note: "If you can't avoid the function, index its result. The query and the index must then use exactly the same expression.",
        },
      ],
    }),
    {
      t: 'table',
      caption: 'Pick the right index',
      head: ['You have', 'You want', 'Because'],
      rows: [
        [
          "Queries that always say `status = 'pending'`",
          "**Partial**: `… WHERE status = 'pending'`",
          '1.5 MB instead of hundreds. Only the rows you look for are in it.',
        ],
        [
          'A query that reads one extra column',
          '**Covering**: `(…) INCLUDE (total_idr)`',
          'The answer is in the index, so the table is not opened.',
        ],
        [
          "`LIKE 'bali%'`",
          '**B-tree** with `text_pattern_ops`',
          'In most languages, sort order is not byte order, so a plain index cannot serve a prefix.',
        ],
        ["`ILIKE '%bali%'`", '**GIN** with `gin_trgm_ops`', 'Indexes every group of three letters.'],
        ['JSON and arrays', '**GIN**', 'Indexes what is inside the value.'],
        ['Huge logs in time order', '**BRIN**', 'Stores only the lowest and highest value per range of pages. Tiny.'],
        ['Rooms, shifts, bookings', '**GiST**', 'Finds overlapping ranges, and can forbid them.'],
      ],
    },
    debt(
      'paid',
      `In {ep:search} we shipped \`ILIKE '%bali%'\`. At 10 million rows it takes **737 ms** per keystroke. With a trigram index, the search for a rare word such as "balinese" (200 matches) drops from 709 ms to **4.9 ms**. But "bali" matches 1.4 million orders, and there the index hardly helps: the search still takes 638 ms. Returning a seventh of a table is slow with any index. So ask for at least three letters, wait until the user stops typing, and add \`LIMIT 20\`.`,
    ),
    example({
      id: 'trigram',
      title: 'Search inside a word, with an index',
      setup: `INSERT INTO orders (customer_id, roastery_id, bean, status, total_idr)
SELECT 101 + n % 8, 1 + n % 4,
  CASE WHEN n = 4242 THEN 'Balinese Peaberry' ELSE 'Batch ' || md5(n::text) END,
  'paid', 90000
FROM generate_series(1, 8000) AS n;
CREATE INDEX orders_bean_trgm_idx ON orders USING gin (bean gin_trgm_ops);
ANALYZE orders;`,
      presets: [
        {
          label: 'Rare word',
          sql: `EXPLAIN (COSTS off)\nSELECT id FROM orders WHERE bean ILIKE '%balinese%';`,
          note: 'The index finds candidates that contain `bal`, `ali`, `lin` and so on. Then Postgres checks the real text of each.',
        },
        {
          label: 'Two letters',
          sql: `EXPLAIN (COSTS off)\nSELECT id FROM orders WHERE bean ILIKE '%ba%';`,
          ask: 'The pattern has only two letters. Can an index of three-letter groups help?',
          note: "It can't, so Postgres reads the whole table. That is one reason why search boxes wait for the third letter.",
        },
      ],
    }),
    text(`
## Page 500 without OFFSET

\`OFFSET 24950\` doesn't jump to row 24,951. Postgres produces 25,000 rows, throws 24,950 of them away, and gives you 50. Tari's page was slow for two reasons, so let's fix them one at a time.
`),
    {
      t: 'table',
      caption: '50 orders, newest first, from 10 million',
      head: ['Query', 'Time', 'Pages read'],
      rows: [
        ['Page 500, no index on the sort', '820 ms', '107,115, plus a sort on disk'],
        ['Page 500, index on `(created_at DESC, id DESC)`', '2.2 ms', '367'],
        ['Page 100,000, same index', '470 ms', '72,675'],
        ['Any page, [[keyset pagination|keyset]]', '0.012 ms', '4'],
      ],
    },
    text(`
On page 500, the missing index was the real problem. \`OFFSET\` only starts to hurt on much deeper pages. Keyset pagination puts a bookmark in the book instead of counting. It remembers the **last row you showed** and continues after it, so every page is equally fast. It also never skips or repeats a row when new orders arrive while somebody is reading.
`),
    example({
      id: 'keyset',
      title: 'Continue after the last row',
      presets: [
        {
          label: 'First page',
          sql: `SELECT id, created_at, total_idr\nFROM orders\nORDER BY created_at DESC, id DESC\nLIMIT 4;`,
          note: 'Remember the `created_at` and the `id` of the last row. That pair is your cursor.',
        },
        {
          label: 'Next page',
          sql: `SELECT id, created_at, total_idr\nFROM orders\nWHERE (created_at, id) < ('2026-11-28 17:10:00+00', 5017)\nORDER BY created_at DESC, id DESC\nLIMIT 4;`,
          note: 'Comparing two pairs works like sorting. Postgres looks at the time first, and at the id when the time is equal. An index on `(created_at DESC, id DESC)` serves it directly.',
        },
        {
          label: 'Without the id',
          sql: `UPDATE orders SET created_at = '2026-11-28 17:10:00+00'\nWHERE id IN (5016, 5017, 5018);\n\nSELECT id, created_at FROM orders\nWHERE created_at < '2026-11-28 17:10:00+00'\nORDER BY created_at DESC LIMIT 4;`,
          ask: 'Three orders now share one timestamp, and page 1 ended with the first of them. What happens to the other two?',
          note: 'They are skipped, and nobody will ever see them in the list. This happens after a bulk import, for example, when thousands of rows have the same time. Always add a unique column to the cursor.',
        },
      ],
    }),
    {
      t: 'snippet',
      id: 'keyset-cursor',
      title: 'A cursor that keeps its microseconds',
      md: `Postgres stores microseconds and a JavaScript \`Date\` stores milliseconds. If you send a \`Date\` back as the cursor, it points slightly *before* the row, so the next page can skip orders from the same millisecond. Ask Postgres for the timestamp as text and return it unchanged.`,
    },
    comparison({
      id: 'concurrently',
      title: 'Create an index while people are shopping',
      weaker: {
        tag: 'Blocks every write until it is done',
        sql: `CREATE INDEX orders_status_idx ON orders (status);`,
      },
      better: {
        tag: 'Slower to build, nobody waits',
        sql: `CREATE INDEX CONCURRENTLY orders_status_idx ON orders (status);`,
      },
      why: `With 20 rows you won't notice a difference, but with 10 million the plain version is an outage. \`CONCURRENTLY\` cannot run inside a transaction, so tell your migration tool. If it fails, it leaves an *invalid* index behind that you must drop.`,
    }),
    checkYourself(
      {
        id: 'index-everything',
        read: 'what-an-index-is',
        q: 'Indexes make queries fast. Why not just put one on every column?',
        options: [
          { text: 'Every new row has to go into all of them', ok: true },
          {
            text: 'Too many indexes confuse the planner',
            hint: 'The planner compares their costs and picks one. What do the other indexes cost while nobody uses them?',
          },
          {
            text: 'An index only works on a primary key',
            hint: 'You can index any column. What has to happen to each index when an order comes in?',
          },
        ],
        why: 'Each `INSERT` writes to every index of the table, and all of them take up memory that your data could use. Add an index when you have a query that needs it.',
      },
      {
        id: 'last-week',
        read: 'the-order-of-columns',
        q: 'A dashboard asks for the orders of **one roastery** from the **last seven days**. Which index fits best?',
        options: [
          { text: '`(roastery_id, created_at)`', ok: true },
          {
            text: '`(created_at, roastery_id)`',
            hint: 'Think of a phone book sorted like this. Are the orders of one roastery next to each other in it?',
          },
          {
            text: 'One index on each of the two columns',
            hint: 'Each of them finds half of the answer. Which single index has the rows you need in one place?',
          },
        ],
        why: 'Put the column you compare with `=` first, then the range. The week you want is then one unbroken stretch of the index.',
      },
      {
        id: 'cast-on-column',
        read: 'write-conditions-the-index-can-use',
        q: 'There is an index on `created_at`, but this query reads the whole table. What do you change?',
        sql: `SELECT count(*)\nFROM orders\nWHERE created_at::date\n  = '2026-11-20';`,
        options: [
          { text: 'Compare `created_at` with the start and the end of the day', ok: true },
          {
            text: "Write `'2026-11-20'::date`, so that both sides match",
            hint: 'The value on the right was never the problem. What is on the left, and is the index sorted by that?',
          },
          {
            text: 'Build the index again',
            hint: 'A new one would be sorted the same way. What is it sorted by, and what does the query ask for?',
          },
        ],
        why: 'The index is sorted by `created_at`, and the cast turns that into something else. With `created_at >= … AND created_at < …`, you compare the column itself, and Postgres can search the index again.',
      },
      {
        id: 'deep-offset',
        read: 'page-500-without-offset',
        q: 'You run `ORDER BY id LIMIT 50 OFFSET 100000`, and `id` has an index. What does Postgres do?',
        options: [
          { text: 'It reads 100,050 entries and throws 100,000 away', ok: true },
          { text: 'It jumps to entry 100,001 and reads 50', hint: 'The entries are sorted, but are they numbered?' },
          {
            text: 'It sorts the table and reads the last 50',
            hint: 'The index is sorted already. How does Postgres know where entry 100,001 is?',
          },
        ],
        why: 'The index is sorted by id, but it doesn’t know which entry is number 100,001, so Postgres has to count its way there. With `WHERE id > …` you give it a value, and it can go straight to that.',
      },
      {
        id: 'same-price',
        read: 'page-500-without-offset',
        q: 'A shop shows products by price, 20 per page. For the next page it asks for `price_idr > $1`, with the last price on the screen. Thirty products cost exactly Rp 90.000. What goes wrong?',
        options: [
          { text: 'Some of the thirty are never shown', ok: true },
          {
            text: 'Some of the thirty are shown twice',
            hint: 'With `>`, can a price come back that was already on the screen?',
          },
          {
            text: 'Nothing, they just fill more than one page',
            hint: 'The first page ends in the middle of the thirty. Which prices does the next page ask for?',
          },
        ],
        why: 'The next page starts above Rp 90.000, so it skips the rest of the thirty. Add a unique column to the cursor: `(price_idr, id) > ($1, $2)`.',
      },
    ),
    yourTurn,
    drill({
      id: 'sargable',
      title: 'Let the index work',
      prompt: `This report asks for November's orders (UTC), but it wraps \`created_at\` in a function, so the index on \`created_at\` is useless. Return the same \`id\` and \`total_idr\`, in a way that **can use the index**.`,
      setup: `CREATE INDEX orders_created_at_idx ON orders (created_at);`,
      starter: `SELECT id, total_idr\nFROM orders\nWHERE date_trunc('month', created_at) = '2026-11-01';`,
      solution: `SELECT id, total_idr\nFROM orders\nWHERE created_at >= '2026-11-01'\n  AND created_at <  '2026-12-01';`,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, created_at) VALUES (101, 1, 'paid', 1, '2026-12-01T00:00:00Z'), (101, 1, 'paid', 2, '2026-11-30T23:59:59.9Z'), (101, 1, 'paid', 3, '2026-10-31T23:59:59Z');`,
      hiddenNote: 'It has orders right at the edges of the month.',
      plan: {
        uses: 'Index Cond',
        message:
          "The rows are right, but Postgres still reads the whole table, because it can't search the index. Leave `created_at` alone on one side of the comparison.",
      },
      hints: [
        'Compare the bare column with two dates.',
        'From the first of November, up to but **not including** the first of December.',
      ],
      debrief:
        'The grader ran `EXPLAIN` on your query and looked for an index condition. You can do the same for any query, and {ep:explain} shows how to read the answer.',
      accept: [
        `SELECT id, total_idr FROM orders WHERE created_at >= timestamptz '2026-11-01 00:00+00' AND created_at < timestamptz '2026-11-01 00:00+00' + interval '1 month'`,
      ],
      reject: [
        `SELECT id, total_idr FROM orders WHERE extract(month FROM created_at) = 11 AND extract(year FROM created_at) = 2026`,
        `SELECT id, total_idr FROM orders WHERE created_at BETWEEN '2026-11-01' AND '2026-11-30'`,
        `SELECT id, total_idr FROM orders WHERE created_at BETWEEN '2026-11-01' AND '2026-12-01'`,
      ],
    }),
    drill({
      id: 'keyset',
      title: 'Cheapest first, the next five',
      prompt: `The shop lists orders by \`total_idr\` **ascending**, then \`id\` ascending. The last order on the screen is **5015** at **Rp 85.000**. Return \`id\` and \`total_idr\` of the next five, without \`OFFSET\`.`,
      starter: `SELECT id, total_idr\nFROM orders\nORDER BY total_idr, id\nLIMIT 5;`,
      solution: `SELECT id, total_idr\nFROM orders\nWHERE (total_idr, id) > (85000, 5015)\nORDER BY total_idr, id\nLIMIT 5;`,
      ordered: true,
      hidden: `UPDATE orders SET total_idr = 85000 WHERE id IN (5017, 5018, 5020);`,
      hiddenNote: 'More orders cost exactly Rp 85.000 there.',
      text: [
        {
          mustNot: '\\boffset\\b',
          message: 'No `OFFSET` this time. Use the last row on the screen as the starting point.',
        },
      ],
      hints: ['Going up means "greater than the last row".', 'Compare pairs: `(total_idr, id) > (…, …)`.'],
      debrief:
        '`total_idr > 85000` alone would skip the other orders at that price, and `>=` would show 5015 twice. Comparing the pair avoids both.',
      accept: [
        `SELECT id, total_idr FROM orders WHERE total_idr > 85000 OR (total_idr = 85000 AND id > 5015) ORDER BY 2, 1 FETCH FIRST 5 ROWS ONLY`,
      ],
      reject: [
        `SELECT id, total_idr FROM orders WHERE total_idr > 85000 ORDER BY total_idr, id LIMIT 5`,
        `SELECT id, total_idr FROM orders WHERE total_idr >= 85000 ORDER BY total_idr, id LIMIT 5`,
      ],
    }),
    docs(
      ['Indexes', 'https://www.postgresql.org/docs/current/indexes.html'],
      ['pg_trgm', 'https://www.postgresql.org/docs/current/pgtrgm.html'],
      ['Use The Index, Luke: no offset', 'https://use-the-index-luke.com/no-offset'],
      [
        'CREATE INDEX CONCURRENTLY',
        'https://www.postgresql.org/docs/current/sql-createindex.html#SQL-CREATEINDEX-CONCURRENTLY',
      ],
    ),
  ],
})
