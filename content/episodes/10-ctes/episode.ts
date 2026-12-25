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
  walkthrough,
  yourTurn,
} from '#content/blocks.ts'

export default episode({
  id: 'ctes',
  n: 10,
  title: 'Readable queries: CTEs, DISTINCT ON and recursion',
  part: 'first-month',
  roast: 'medium',
  question: 'How do I keep a long query readable?',
  goals: ['Name the steps of a query', 'Pick one row per group', 'Combine lists and walk a tree'],
  blocks: [
    message(
      'bima',
      'Code review · Wednesday, 3:20 PM',
      `Hi, I'm Bima, and I started here this morning. Your query for Maya gives the right numbers, but I had to read it from the inside out, because every step sits inside another one.
      Could you give each step a name? In SQL, that's a CTE. And for "the latest order of each customer", Postgres has \`DISTINCT ON\`.`,
    ),
    text(`
## Give every step a name

In the manual of a flat-pack desk, step 1 builds a drawer. Step 2 can then say "slide in the drawer", and you know what it means.

A query can work in steps, too. The result of a \`SELECT\` is a table, so another \`SELECT\` can read from it. A [[CTE]] gives the first one a name. The query then reads from top to bottom, like \`const\` lines in a function.
`),
    comparison({
      id: 'nested-vs-cte',
      title: 'The same query, inside-out and top-down',
      weaker: {
        tag: 'Read from the middle',
        sql: `SELECT r.name, t.rupiah\nFROM (\n  SELECT roastery_id, sum(total_idr) AS rupiah\n  FROM (\n    SELECT * FROM orders\n    WHERE status IN ('paid', 'shipped')\n  ) x\n  GROUP BY roastery_id\n) t\nJOIN roasteries r\n  ON r.id = t.roastery_id\nWHERE t.rupiah > 250000\nORDER BY t.rupiah DESC;`,
      },
      better: {
        tag: 'Read from the top',
        sql: `WITH collected AS (\n  SELECT * FROM orders\n  WHERE status IN ('paid', 'shipped')\n),\nper_roastery AS (\n  SELECT roastery_id, sum(total_idr) AS rupiah\n  FROM collected\n  GROUP BY roastery_id\n)\nSELECT r.name, p.rupiah\nFROM per_roastery p\nJOIN roasteries r\n  ON r.id = p.roastery_id\nWHERE p.rupiah > 250000\nORDER BY p.rupiah DESC;`,
      },
      why: `Both return the same rows, and Postgres plans both the same way. It folds a CTE that is used once into the main query, so the readable version isn't slower. A CTE that is used twice is computed once and kept, unless you write \`NOT MATERIALIZED\`.`,
    }),
    text(`
## DISTINCT ON: one row per group

From a stack of old magazines, you want to keep only the latest issue of each. So you sort them by title, with the newest issue first, and take the first one of every title.

In {ep:windows}, you needed a numbered window to get the latest order of each customer. When you want exactly one row per group, Postgres has a shorter way, and it works like the magazines: sort the rows, then keep the first of each group.
`),
    example({
      id: 'distinct-on',
      title: 'Latest order per customer',
      presets: [
        {
          label: 'DISTINCT ON',
          sql: `SELECT DISTINCT ON (customer_id)\n  customer_id, id, bean, created_at::date AS day\nFROM orders\nORDER BY customer_id, created_at DESC, id DESC;`,
          note: 'The sort decides which row is "first", so `created_at DESC` keeps the newest.',
        },
        {
          label: 'Wrong sort',
          sql: `SELECT DISTINCT ON (customer_id)\n  customer_id, id, bean\nFROM orders\nORDER BY created_at DESC;`,
          fails: true,
          note: 'The sort has to start with the `DISTINCT ON` columns. If you want the final list in a different order, wrap the query in a CTE and sort outside.',
        },
        {
          label: 'Sorted by date',
          sql: `WITH latest AS (\n  SELECT DISTINCT ON (customer_id) customer_id, id, created_at\n  FROM orders\n  ORDER BY customer_id, created_at DESC, id DESC\n)\nSELECT customer_id, id, created_at::date AS day\nFROM latest\nORDER BY created_at DESC;`,
          note: 'The CTE picks the rows, and the query below it sorts them.',
        },
      ],
    }),
    text(`
## Stack results on top of each other

You give a party with a friend, and each of you has a guest list. You can put the two together, look for the names on both, or see whom only you invited. Set operators answer questions like these about two results. A join puts tables side by side, and set operators put them on top of each other, so both queries need the same number of columns with matching types.
`),
    example({
      id: 'set-operators',
      title: 'Two lists of customers',
      presets: [
        {
          label: 'UNION ALL',
          sql: `SELECT customer_id FROM orders WHERE status = 'refunded'\nUNION ALL\nSELECT customer_id FROM opt_outs WHERE customer_id IS NOT NULL;`,
          note: 'Everything from both lists, duplicates included, so Dimas (102) shows up twice. In JavaScript you would write `[...a, ...b]`.',
        },
        {
          label: 'UNION',
          sql: `SELECT customer_id FROM orders WHERE status = 'refunded'\nUNION\nSELECT customer_id FROM opt_outs WHERE customer_id IS NOT NULL;`,
          note: "Removes duplicates, and for that Postgres has to sort or hash everything. If you don't need it, write `UNION ALL`.",
        },
        {
          label: 'INTERSECT',
          sql: `SELECT customer_id FROM orders WHERE status = 'refunded'\nINTERSECT\nSELECT customer_id FROM opt_outs;`,
          note: 'In both lists: a customer who got a refund *and* unsubscribed. Somebody should call Dimas.',
        },
        {
          label: 'EXCEPT',
          sql: `SELECT id FROM customers\nEXCEPT\nSELECT customer_id FROM orders;`,
          note: "Customers in the first list who are missing from the second. Set operators treat two `NULL`s as equal, so you don't run into the `NOT IN` problem here.",
        },
      ],
    }),
    text(`
## Walk a tree with WITH RECURSIVE

To draw a family tree, you write down one person, then their children, then the children of those, and you stop when a generation has none.

Who joined because of Nadia, directly or through a friend of a friend? That is a tree as well, and you can't know in advance how many joins it takes. A recursive CTE starts with one row and keeps adding the next level until a round finds nothing new.
`),
    walkthrough({
      id: 'round-by-round',
      title: 'Nadia’s friends, round by round',
      steps: [
        {
          label: 'Start',
          sql: `SELECT id, handle, 0 AS depth
FROM customers
WHERE id = 101;`,
          note: 'Nadia is where the tree begins.',
        },
        {
          label: 'One level down',
          sql: `WITH tree AS (
  SELECT id, handle, 0 AS depth
  FROM customers
  WHERE id = 101
)
SELECT c.id, c.handle, t.depth + 1 AS depth
FROM customers c
JOIN tree t ON c.referred_by = t.id;`,
          note: 'Give that row a name, so that the next query can look for everybody Nadia has referred. For their friends, you would have to write the same join again, and again for the friends of those.',
        },
        {
          label: 'RECURSIVE',
          sql: `WITH RECURSIVE tree AS (
  SELECT id, handle, 0 AS depth
  FROM customers
  WHERE id = 101
  UNION ALL
  SELECT c.id, c.handle, t.depth + 1
  FROM customers c
  JOIN tree t ON c.referred_by = t.id
  WHERE t.depth < 1
)
SELECT id, handle, depth
FROM tree
ORDER BY depth, id;`,
          focus: [
            'RECURSIVE',
            `UNION ALL
  SELECT c.id, c.handle, t.depth + 1
  FROM customers c
  JOIN tree t ON c.referred_by = t.id`,
          ],
          note: 'Move the join into the CTE, and `tree` reads from itself. Postgres repeats the part below `UNION ALL`, and every round starts from the rows that the round before has found. The last `WHERE` stops it after one round, so that you can watch.',
        },
        {
          label: 'Round 2',
          sql: `WITH RECURSIVE tree AS (
  SELECT id, handle, 0 AS depth
  FROM customers
  WHERE id = 101
  UNION ALL
  SELECT c.id, c.handle, t.depth + 1
  FROM customers c
  JOIN tree t ON c.referred_by = t.id
  WHERE t.depth < 2
)
SELECT id, handle, depth
FROM tree
ORDER BY depth, id;`,
          note: 'The second round looks for friends of 102 and 103. It finds two new customers, both referred by Dimas (102).',
        },
        {
          label: 'Let it run',
          sql: `WITH RECURSIVE tree AS (
  SELECT id, handle, 0 AS depth
  FROM customers
  WHERE id = 101
  UNION ALL
  SELECT c.id, c.handle, t.depth + 1
  FROM customers c
  JOIN tree t ON c.referred_by = t.id
)
SELECT id, handle, depth
FROM tree
ORDER BY depth, id;`,
          focus: ['JOIN tree t ON c.referred_by = t.id'],
          note: 'Without the limit, a third round finds Lukman (106). He hasn’t referred anybody, so the next round comes back empty, and that is the end.',
        },
      ],
    }),
    example({
      id: 'recursive',
      title: 'The referral tree',
      presets: [
        {
          label: 'Nadia’s tree',
          sql: `WITH RECURSIVE tree AS (\n  SELECT id, handle, 0 AS depth, handle AS path\n  FROM customers WHERE id = 101              -- where to start\n  UNION ALL\n  SELECT c.id, c.handle, t.depth + 1, t.path || ' > ' || c.handle\n  FROM customers c\n  JOIN tree t\n    ON c.referred_by = t.id        -- the next level\n)\nSELECT depth, path FROM tree ORDER BY path;`,
          note: 'Categories, comment threads and folders work the same way.',
        },
        {
          label: 'Guard against loops',
          sql: `UPDATE customers SET referred_by = 106 WHERE id = 101;  -- a loop!\n\nWITH RECURSIVE tree AS (\n  SELECT id, handle FROM customers WHERE id = 101\n  UNION ALL\n  SELECT c.id, c.handle FROM customers c\n  JOIN tree t\n    ON c.referred_by = t.id\n) CYCLE id SET is_loop USING seen\nSELECT id, handle, is_loop FROM tree;`,
          note: 'If bad data points back to the start, the query would never end. `CYCLE` marks the repeated row and stops there.',
        },
      ],
    }),
    idea(
      'How much goes into one CTE',
      `Try to describe the step in one short sentence. If you need an "and then", it is probably two steps. To see what a step returns, change the last line to \`SELECT * FROM that_step\`.`,
    ),
    {
      t: 'snippet',
      id: 'sets-in-ts',
      title: 'The same on a JavaScript Set',
      md: `\`Set\` now has the methods \`union\`, \`intersection\` and \`difference\`, which match \`UNION\`, \`INTERSECT\` and \`EXCEPT\`.`,
    },
    checkYourself(
      {
        id: 'cte-speed',
        read: 'give-every-step-a-name',
        q: 'In a code review, somebody says that your CTEs make the query slower. Each of them is used once. Are they right?',
        options: [
          { text: 'No, because Postgres folds them into the query', ok: true },
          {
            text: 'Yes, because each result is stored first',
            hint: 'When would it pay off to store a result: when it is read once, or more often?',
          },
          {
            text: 'No, because stored results make it faster',
            hint: 'A stored result only helps when it is read again. How often is each of these read?',
          },
        ],
        why: 'Postgres plans a CTE that is used once just like the nested version. If you use one twice, it computes the CTE once and keeps the result.',
      },
      {
        id: 'first-of-group',
        read: 'distinct-on-one-row-per-group',
        q: 'Which order does this return for each customer?',
        sql: `SELECT\n  DISTINCT ON (customer_id)\n  customer_id, id\nFROM orders\nORDER BY\n  customer_id, created_at;`,
        options: [
          { text: 'The oldest one', ok: true },
          {
            text: 'The latest one',
            hint: 'Postgres keeps the first row of each group. With this sort, which order comes first?',
          },
          {
            text: 'Any one of them',
            hint: 'That is what you get without an `ORDER BY`. What does the second sort column decide here?',
          },
        ],
        why: 'The dates go up, so the oldest order comes first in each group, and that is the one Postgres keeps. Add `DESC` after `created_at` to get the latest.',
        proof: {
          sql: `SELECT id FROM (SELECT DISTINCT ON (customer_id) customer_id, id FROM orders ORDER BY customer_id, created_at) x WHERE customer_id = 101`,
          is: '5001',
        },
      },
      {
        id: 'two-lists',
        read: 'stack-results-on-top-of-each-other',
        q: 'One list has 3 customers, the other has 4, and 2 customers are on both. How many rows do `UNION ALL` and `UNION` return?',
        options: [
          { text: '7 and 5', ok: true },
          { text: '5 and 7', hint: 'Which of the two does extra work to find duplicates?' },
          {
            text: '7 and 2',
            hint: 'The customers on both lists are what `INTERSECT` returns. What does `UNION` leave out?',
          },
        ],
        why: '`UNION ALL` puts one list below the other, so 3 + 4 = 7. `UNION` keeps the two shared customers only once, which leaves 5.',
        proof: {
          sql: `SELECT (SELECT count(*) FROM (VALUES (1), (2), (3) UNION ALL VALUES (2), (3), (4), (5)) a), (SELECT count(*) FROM (VALUES (1), (2), (3) UNION VALUES (2), (3), (4), (5)) b)`,
          is: '7, 5',
        },
      },
      {
        id: 'guest-left-over',
        read: 'stack-results-on-top-of-each-other',
        q: 'The opt-out list has three entries: Dimas, Lukman and a guest whose `customer_id` is `NULL`. Dimas and Lukman have both ordered. What comes back?',
        sql: `SELECT customer_id\nFROM opt_outs\nEXCEPT\nSELECT customer_id\nFROM orders;`,
        options: [
          { text: 'One row, the guest', ok: true },
          {
            text: 'No rows, because of the `NULL`',
            hint: '`NOT IN` would do that. How do set operators compare a `NULL` with the other list?',
          },
          { text: 'Three rows, the whole list', hint: 'What does `EXCEPT` do with a customer who is on both lists?' },
        ],
        why: '`EXCEPT` removes the two who have ordered. There is no `NULL` in `orders`, so the guest stays. With `NOT IN`, that `NULL` would have made trouble.',
        proof: { is: 'NULL' },
      },
      {
        id: 'when-it-stops',
        read: 'walk-a-tree-with-with-recursive',
        q: 'What makes the recursive query for the referral tree stop?',
        options: [
          { text: 'A round that finds no new rows', ok: true },
          {
            text: 'The `depth` column, when it reaches the last level',
            hint: '`depth` is only a number that the query counts up. Does anything compare it with a limit?',
          },
          {
            text: 'Postgres, after a fixed number of rounds',
            hint: 'There is no such limit. So what could happen if the data points back to the start?',
          },
        ],
        why: 'Each round looks for people who were invited by the ones from the round before. When it finds nobody, the query is done. If the data goes round in a circle, it always finds somebody, and you need `CYCLE` to stop it.',
      },
    ),
    yourTurn,
    drill({
      id: 'distinct-on',
      title: 'Latest sale per roastery',
      prompt: `For each roastery, return its \`name\`, the \`id\` of its latest collected order (\`paid\` or \`shipped\`) and that order's \`total_idr\`. Newest sale first. On equal times, the higher id is newer.`,
      starter: `SELECT DISTINCT ON (roastery_id) roastery_id, id, total_idr\nFROM orders;`,
      solution: `WITH latest AS (\n  SELECT DISTINCT ON (roastery_id) roastery_id, id, total_idr, created_at\n  FROM orders\n  WHERE status IN ('paid', 'shipped')\n  ORDER BY roastery_id, created_at DESC, id DESC\n)\nSELECT r.name, l.id, l.total_idr\nFROM latest l\nJOIN roasteries r\n  ON r.id = l.roastery_id\nORDER BY l.created_at DESC;`,
      ordered: true,
      hidden: `UPDATE orders SET created_at = '2026-11-10T00:00:00Z' WHERE id = 5020; UPDATE orders SET created_at = '2026-11-12T00:00:00Z', total_idr = 95000 WHERE id = 5006;`,
      hiddenNote: 'The order ids there no longer follow the dates.',
      hints: [
        'First pick the row per roastery in a CTE, then join and sort.',
        'Inside the CTE: `ORDER BY roastery_id, created_at DESC, id DESC`.',
      ],
      debrief:
        'You needed one sort to choose the row and another one for the final list. That is the usual reason to put `DISTINCT ON` in its own step.',
      accept: [
        `SELECT r.name, o.id, o.total_idr FROM roasteries r CROSS JOIN LATERAL (SELECT * FROM orders WHERE roastery_id = r.id AND status IN ('paid','shipped') ORDER BY created_at DESC, id DESC LIMIT 1) o ORDER BY o.created_at DESC`,
      ],
      reject: [
        `SELECT r.name, max(o.id), max(o.total_idr) FROM orders o JOIN roasteries r ON r.id = o.roastery_id WHERE status IN ('paid','shipped') GROUP BY r.name ORDER BY 2 DESC`,
        `WITH latest AS (SELECT DISTINCT ON (roastery_id) roastery_id, id, total_idr, created_at FROM orders WHERE status IN ('paid','shipped') ORDER BY roastery_id, id DESC) SELECT r.name, l.id, l.total_idr FROM latest l JOIN roasteries r ON r.id = l.roastery_id ORDER BY l.created_at DESC`,
      ],
    }),
    drill({
      id: 'recursive',
      title: 'Who invited Lukman?',
      prompt: `Go the other way: start from Lukman (\`106\`) and walk **up** to the first person in the chain. Return \`handle\` and \`steps\` (Lukman is step 0).`,
      starter: `WITH RECURSIVE chain AS (\n  SELECT id, handle, referred_by, 0 AS steps\n  FROM customers\n  WHERE id = 106\n  -- UNION ALL the next person up\n)\nSELECT handle, steps FROM chain;`,
      solution: `WITH RECURSIVE chain AS (\n  SELECT id, handle, referred_by, 0 AS steps\n  FROM customers\n  WHERE id = 106\n  UNION ALL\n  SELECT c.id, c.handle, c.referred_by, ch.steps + 1\n  FROM customers c\n  JOIN chain ch\n    ON c.id = ch.referred_by\n)\nSELECT handle, steps FROM chain;`,
      hidden: `UPDATE customers SET referred_by = 107 WHERE id = 101;`,
      hiddenNote: 'The chain is one person longer there.',
      hints: [
        'Each step up joins `customers.id` to the `referred_by` of the previous row.',
        'Carry `referred_by` along in the CTE, so that the next round can use it.',
      ],
      debrief:
        'Going down the tree, you join on `c.referred_by = tree.id`. Going up, you swap the two sides, and the rest of the query stays the same.',
      accept: [
        `WITH RECURSIVE up(id, n) AS (VALUES (106::bigint, 0) UNION ALL SELECT c.referred_by, n + 1 FROM up JOIN customers c ON c.id = up.id WHERE c.referred_by IS NOT NULL) SELECT handle, n FROM up JOIN customers USING (id)`,
      ],
      reject: [
        `SELECT a.handle, 0 AS steps FROM customers a WHERE id = 106 UNION ALL SELECT b.handle, 1 FROM customers a JOIN customers b ON b.id = a.referred_by WHERE a.id = 106 UNION ALL SELECT c.handle, 2 FROM customers a JOIN customers b ON b.id = a.referred_by JOIN customers c ON c.id = b.referred_by WHERE a.id = 106 UNION ALL SELECT d.handle, 3 FROM customers a JOIN customers b ON b.id = a.referred_by JOIN customers c ON c.id = b.referred_by JOIN customers d ON d.id = c.referred_by WHERE a.id = 106`,
      ],
    }),
    docs(
      ['WITH queries (CTEs)', 'https://www.postgresql.org/docs/current/queries-with.html'],
      ['DISTINCT ON', 'https://www.postgresql.org/docs/current/sql-select.html#SQL-DISTINCT'],
      ['UNION, INTERSECT, EXCEPT', 'https://www.postgresql.org/docs/current/queries-union.html'],
    ),
  ],
})
