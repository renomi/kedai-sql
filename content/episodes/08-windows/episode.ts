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
  id: 'windows',
  n: 8,
  title: 'Window functions: totals that keep every row',
  part: 'first-month',
  roast: 'medium',
  question: 'How can a row look at the rows around it?',
  goals: ['Compare a row with the previous one', 'Build running totals', 'Rank rows, with ties'],
  blocks: [
    message(
      'ayu',
      '#customers · one month in',
      `I'd like to remind people shortly before their coffee runs out. How many days pass **between** a customer's orders, and how much have they spent so far?
      I need that next to every order. Please don't squash the rows this time.`,
    ),
    text(`
A bank statement lists every payment, and next to each one it prints the balance so far. You see the sum and you still see all the payments.

\`GROUP BY\` can't do that, because it gives you one row per group. A [[window function]] also computes over a group of rows, but it writes the answer next to **each** row and keeps them all.

You may know this from \`array.map((row, i, all) => …)\`, where the callback returns one value per row but can look at the whole array.

## OVER opens the window

Five orders of two customers are enough to see how it works. After a plain \`GROUP BY\` for comparison, each step puts one more thing between the parentheses of \`OVER\`.
`),
    walkthrough({
      id: 'window-grows',
      title: 'What goes into the parentheses',
      steps: [
        {
          label: 'The rows',
          sql: `SELECT id, customer_id, total_idr
FROM orders
WHERE customer_id IN (105, 107)
ORDER BY customer_id, id;`,
          note: 'Three orders from Anisa (105) and two from Sinta (107).',
        },
        {
          label: 'GROUP BY',
          sql: `SELECT customer_id, sum(total_idr) AS spent
FROM orders
WHERE customer_id IN (105, 107)
GROUP BY customer_id
ORDER BY customer_id;`,
          note: 'The sums are right, but the orders are gone. This is what Ayu means by squashing the rows.',
        },
        {
          label: 'OVER ()',
          sql: `SELECT id, customer_id, total_idr,
  sum(total_idr) OVER () AS spent
FROM orders
WHERE customer_id IN (105, 107)
ORDER BY customer_id, id;`,
          focus: ['sum(total_idr) OVER () AS spent'],
          columns: ['spent'],
          note: 'With `OVER`, all five rows are back. The parentheses are empty, so the window holds every row, and each of them gets the same sum.',
        },
        {
          label: 'PARTITION BY',
          sql: `SELECT id, customer_id, total_idr,
  sum(total_idr) OVER (
    PARTITION BY customer_id
  ) AS spent
FROM orders
WHERE customer_id IN (105, 107)
ORDER BY customer_id, id;`,
          focus: ['PARTITION BY customer_id'],
          columns: ['customer_id', 'spent'],
          note: 'Now there is one window per customer. Anisa’s orders only see each other, and so do Sinta’s.',
        },
        {
          label: 'ORDER BY',
          sql: `SELECT id, customer_id, total_idr,
  sum(total_idr) OVER (
    PARTITION BY customer_id
    ORDER BY created_at, id
  ) AS spent
FROM orders
WHERE customer_id IN (105, 107)
ORDER BY customer_id, id;`,
          focus: ['ORDER BY created_at, id'],
          columns: ['total_idr', 'spent'],
          note: 'Put the window in order, and each row only adds up what came before it, plus itself. That is the balance on the bank statement, and half of what Ayu asked for.',
        },
      ],
    }),
    example({
      id: 'over',
      title: 'Spending per customer, row by row',
      presets: [
        {
          label: 'Total beside each row',
          sql: `SELECT id, customer_id, total_idr,\n  sum(total_idr) OVER (\n    PARTITION BY customer_id\n  ) AS customer_total\nFROM orders\nWHERE customer_id IN (101, 102)\nORDER BY customer_id, id;`,
          note: '`PARTITION BY` splits the rows by customer, so Nadia’s total never mixes with Dimas’s. Open and refunded orders are in these totals too.',
        },
        {
          label: 'Running total',
          sql: `SELECT id, customer_id, total_idr,\n  sum(total_idr) OVER (\n    PARTITION BY customer_id\n    ORDER BY created_at, id\n  ) AS running\nFROM orders\nWHERE customer_id IN (101, 102)\nORDER BY customer_id, created_at;`,
          ask: 'Only `ORDER BY` was added inside the parentheses. What changes?',
          note: 'With an order, the window runs from the first row up to this one, so the sum grows line by line.',
        },
        {
          label: 'Previous row',
          sql: `SELECT id, customer_id,\n  created_at::date AS ordered_on,\n  created_at::date\n    - lag(created_at::date) OVER w AS days_since_last\nFROM orders\nWHERE customer_id IN (101, 102)\nWINDOW w AS (\n  PARTITION BY customer_id\n  ORDER BY created_at, id\n)\nORDER BY customer_id, created_at;`,
          note: "`lag()` reads the row before and `lead()` the row after. The first order has nothing before it, so it gets `NULL`. With `WINDOW w AS …` you name the window, so you don't have to repeat it for every column.",
        },
      ],
    }),
    text(`
## Rank rows

\`row_number()\`, \`rank()\` and \`dense_rank()\` all number your rows, and they only differ when two rows tie. Picture two runners who finish side by side, right behind the winner. \`row_number()\` puts one of them second and the other third. \`rank()\` makes both of them second and the next runner fourth. \`dense_rank()\` also makes both second, but calls the next runner third.

Both queries start with \`WITH name AS (…)\`. That runs the query in the parentheses first and gives its result a name, so that the query below can read from it like from a table. {ep:ctes} has more about it.
`),
    example({
      id: 'ranking',
      title: 'Three ways to be second',
      presets: [
        {
          label: 'Side by side',
          sql: `WITH sales (roastery, bags) AS (\n  VALUES ('Kintamani', 11), ('Gayo', 6),\n    ('Bandung', 6), ('Merapi', 4)\n)\nSELECT roastery, bags,\n  row_number() OVER w AS row_number,\n  rank()       OVER w AS rank,\n  dense_rank() OVER w AS dense_rank\nFROM sales\nWINDOW w AS (ORDER BY bags DESC);`,
          note: 'Gayo and Bandung both sold 6 bags. `rank` skips third place after them, like a sports table, and `dense_rank` doesn’t. Only `row_number` tells the two apart, and nothing in this query says which of them comes first. If that matters, add a second column to the sort.',
        },
        {
          label: 'Best order per roastery',
          sql: `WITH ranked AS (\n  SELECT id, roastery_id, total_idr,\n    row_number() OVER (\n      PARTITION BY roastery_id\n      ORDER BY total_idr DESC, id\n    ) AS place\n  FROM orders\n)\nSELECT roastery_id, id, total_idr\nFROM ranked\nWHERE place = 1\nORDER BY roastery_id;`,
          note: 'You will use this pattern a lot: number the rows inside each group, then keep the first N. Because `id` is part of the sort, you get the same row every time, even when two totals are equal.',
        },
      ],
    }),
    comparison({
      id: 'window-in-where',
      title: 'WHERE cannot see a window',
      weaker: {
        tag: 'Not allowed in WHERE',
        sql: `SELECT id, customer_id\nFROM orders\nWHERE row_number() OVER (\n  PARTITION BY customer_id\n  ORDER BY created_at DESC\n) = 1;`,
        fails: true,
      },
      better: {
        tag: 'Compute first, filter outside',
        sql: `WITH numbered AS (\n  SELECT id, customer_id,\n    row_number() OVER (\n      PARTITION BY customer_id\n      ORDER BY created_at DESC,\n        id DESC\n    ) AS rn\n  FROM orders\n)\nSELECT id, customer_id\nFROM numbered\nWHERE rn = 1\nORDER BY customer_id;`,
      },
      why: `Windows are computed in the \`SELECT\` step, and by then \`WHERE\` has already run. Give the query a name with \`WITH\`, and filter its result one level up.`,
    }),
    text(`
## The frame: how far the window reaches

The balance on a bank statement covers every line from the top down to the current one, and nothing below it. The rows that a window covers are called its **frame**. In a sorted window, they go just as far by default: from the start of the partition up to the current row. That has two odd effects: \`last_value()\` returns the current row, and rows that tie in the sort are added together.
`),
    example({
      id: 'frames',
      title: 'Move the frame',
      presets: [
        {
          label: 'Moving average',
          sql: `SELECT id, total_idr,\n  round(avg(total_idr) OVER (\n    ORDER BY id\n    ROWS BETWEEN 2 PRECEDING\n      AND CURRENT ROW\n  )) AS avg_of_3\nFROM orders\nORDER BY id\nLIMIT 6;`,
          note: 'The average of this row and the two before it. The first two rows have fewer rows before them, so their average covers whatever is there.',
        },
        {
          label: 'last_value surprise',
          sql: `SELECT id, customer_id,\n  last_value(id) OVER (\n    PARTITION BY customer_id\n    ORDER BY id\n  ) AS default_frame,\n  last_value(id) OVER (\n    PARTITION BY customer_id\n    ORDER BY id\n    ROWS BETWEEN UNBOUNDED PRECEDING\n      AND UNBOUNDED FOLLOWING\n  ) AS whole_partition\nFROM orders\nWHERE customer_id IN (101, 102)\nORDER BY customer_id, id;`,
          ask: 'Nadia’s last order is 5020. What does the default frame say on her first row?',
          note: 'It says 5001, because the default frame ends at the current row, and then the "last" row is always the row itself. Widen the frame, or use `first_value()` with the sort reversed.',
        },
        {
          label: 'Ties in the sort',
          sql: `WITH sales (day, cups) AS (\n  VALUES (1, 100), (2, 100),\n    (2, 100), (3, 100)\n)\nSELECT day, cups,\n  sum(cups) OVER (\n    ORDER BY day\n  ) AS default_range,\n  sum(cups) OVER (\n    ORDER BY day\n    ROWS UNBOUNDED PRECEDING\n  ) AS by_rows\nFROM sales;`,
          note: 'The default frame is `RANGE`: both rows of day 2 count as "current" and show 300. Write `ROWS`, or sort by something unique.',
        },
      ],
    }),
    idea(
      'How to write a window',
      `Start with the rows that belong together, and put that in \`PARTITION BY\`. Then decide on their order, which goes in \`ORDER BY\`. You only need a frame if the default, everything up to the current row, is not what you want.`,
    ),
    {
      t: 'snippet',
      id: 'lag-in-ts',
      title: 'lag() and a running total in TypeScript',
      md: `The same logic with arrays. Most of this code is grouping and sorting, which the window clause does in one line.`,
    },
    checkYourself(
      {
        id: 'keeps-rows',
        read: 'over-opens-the-window',
        q: '`orders` has 20 rows with four different statuses. How many rows does this return?',
        sql: `SELECT id, count(*) OVER (\n  PARTITION BY status\n)\nFROM orders;`,
        options: [
          { text: '20', ok: true },
          {
            text: '4',
            hint: '`GROUP BY status` would give you four. What does a window do with the rows it has counted?',
          },
          { text: '1', hint: 'That is `count(*)` on its own. What changes when `OVER` follows it?' },
        ],
        why: 'A window function writes its answer next to every row and keeps all the rows. `PARTITION BY` only decides which ones are counted together.',
        proof: { sql: `SELECT count(*) FROM (SELECT id, count(*) OVER (PARTITION BY status) FROM orders) x`, is: '20' },
      },
      {
        id: 'whose-order',
        read: 'over-opens-the-window',
        q: 'You want to see how long each customer waited between two orders. What does `previous` show for Dimas’s first order?',
        sql: `SELECT id, customer_id,\n  created_at,\n  lag(created_at) OVER (\n    ORDER BY created_at\n  ) AS previous\nFROM orders;`,
        options: [
          { text: 'The time of somebody else’s order', ok: true },
          {
            text: '`NULL`',
            hint: 'Dimas has no earlier order, but look at the window. Whose orders are in it when nothing splits it up?',
          },
          {
            text: 'The time of his own second order',
            hint: '`lag` looks backwards. If the window holds everybody’s orders, which row comes just before Dimas’s?',
          },
        ],
        why: 'Without `PARTITION BY customer_id`, all orders are in one window. The row before Dimas’s first order belongs to Nadia.',
        proof: {
          sql: `SELECT id, customer_id, previous FROM (SELECT id, customer_id, lag(customer_id) OVER (ORDER BY created_at) AS previous FROM orders) x WHERE id = 5003`,
          is: '5003, 102, 101',
        },
      },
      {
        id: 'second-place',
        read: 'rank-rows',
        q: 'Four roasteries sold 9, 9, 7 and 5 bags. Which function gives the one with 7 bags the number **2**?',
        options: [
          { text: '`dense_rank()`', ok: true },
          { text: '`rank()`', hint: 'Two roasteries share first place. Does `rank()` leave a gap after that?' },
          {
            text: '`row_number()`',
            hint: 'It never gives the same number twice. Which numbers do the two with 9 bags get?',
          },
        ],
        why: '`dense_rank()` lets the first two share place 1 and carries on with 2. The other two functions both give the third roastery a 3.',
        proof: {
          sql: `SELECT dense_rank() OVER w, rank() OVER w, row_number() OVER w FROM (VALUES (9), (9), (7), (5)) v (bags) WINDOW w AS (ORDER BY bags DESC) OFFSET 2 LIMIT 1`,
          is: '2, 3, 3',
        },
      },
      {
        id: 'top-product',
        read: 'rank-rows',
        q: 'You want the most expensive product of each roastery, with its name. What works?',
        options: [
          { text: 'Number the products per roastery, then filter one level up', ok: true },
          {
            text: 'Put `row_number() OVER (…) = 1` into the `WHERE`',
            hint: 'When `WHERE` runs, have the windows been computed yet?',
          },
          {
            text: '`GROUP BY roastery_id`, then select `max(price_idr)` and `name`',
            hint: 'The price would be right. Which `name` should Postgres show for the whole group?',
          },
        ],
        why: 'The numbers have to exist before you can filter by them. So number the rows in an inner query, and write `WHERE place = 1` in the query around it.',
      },
      {
        id: 'short-window',
        read: 'the-frame-how-far-the-window-reaches',
        q: 'You wanted the customer’s newest order next to every order, but each row shows its own id. Why?',
        sql: `SELECT id,\n  last_value(id) OVER (\n    PARTITION BY customer_id\n    ORDER BY id\n  ) AS newest\nFROM orders;`,
        options: [
          { text: 'The window ends at the current row', ok: true },
          {
            text: 'The partition holds only one order',
            hint: 'Nadia’s partition has five orders. How many of them can `last_value` see on her first row?',
          },
          {
            text: 'The ids should be sorted with `DESC`',
            hint: 'Then the "last" one would be the oldest. Where does the window stop if you don’t set that yourself?',
          },
        ],
        why: 'With an `ORDER BY`, the default frame runs from the start to the current row, so the last row it sees is the current one. Widen the frame, or use `first_value()` with the sort reversed.',
        proof: {
          sql: `SELECT count(*) FROM (SELECT id, last_value(id) OVER (PARTITION BY customer_id ORDER BY id) AS newest FROM orders) x WHERE id = newest`,
          is: '20',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'windows',
      title: 'The two latest orders',
      prompt: `For each customer, return their **two most recent** orders: \`customer_id\`, \`id\` and \`total_idr\`. When two orders have the same time, the higher \`id\` is newer.`,
      starter: `WITH numbered AS (\n  SELECT customer_id, id, total_idr\n    -- number the orders of each customer here\n  FROM orders\n)\nSELECT customer_id, id, total_idr\nFROM numbered;`,
      solution: `WITH numbered AS (\n  SELECT customer_id, id, total_idr,\n    row_number() OVER (\n      PARTITION BY customer_id\n      ORDER BY created_at DESC,\n        id DESC\n    ) AS rn\n  FROM orders\n)\nSELECT customer_id, id, total_idr\nFROM numbered\nWHERE rn <= 2;`,
      hidden: `UPDATE orders SET created_at = '2026-12-05T00:00:00Z' WHERE id IN (5001, 5002, 5005);`,
      hiddenNote: 'Three of Nadia’s orders have the same timestamp there.',
      hints: [
        '`row_number() OVER (PARTITION BY … ORDER BY … DESC)` numbers each customer’s orders from newest to oldest.',
        'Filter `rn <= 2` in the outer query.',
        'Add `id DESC` to the sort to settle ties.',
      ],
      debrief:
        'With `rank()`, three tied orders would all be "first", and you would return three rows. If you need an exact number of rows, use `row_number()` and add a unique column to the sort.',
      accept: [
        `SELECT c.id, o.id, o.total_idr FROM customers c CROSS JOIN LATERAL (SELECT id, total_idr FROM orders WHERE customer_id = c.id ORDER BY created_at DESC, id DESC LIMIT 2) o`,
      ],
      reject: [
        `WITH n AS (SELECT customer_id, id, total_idr, rank() OVER (PARTITION BY customer_id ORDER BY created_at DESC) rn FROM orders) SELECT customer_id, id, total_idr FROM n WHERE rn <= 2`,
        `WITH n AS (SELECT customer_id, id, total_idr, row_number() OVER (PARTITION BY customer_id ORDER BY created_at) rn FROM orders) SELECT customer_id, id, total_idr FROM n WHERE rn <= 2`,
      ],
    }),
    drill({
      id: 'bestseller',
      title: 'The bestseller of each roastery',
      prompt: `Return the best-selling product of each roastery, by units: \`roastery_id\`, \`name\` and \`units\`. If two products share first place, show **both**. The draft already counts the units of every product.`,
      starter: `WITH sold AS (\n  SELECT p.roastery_id, p.name, sum(i.qty) AS units\n  FROM products p\n  JOIN order_items i\n    ON i.product_id = p.id\n  GROUP BY p.id\n)\nSELECT roastery_id, name, units\nFROM sold;`,
      solution: `WITH sold AS (\n  SELECT p.roastery_id, p.name, sum(i.qty) AS units,\n    rank() OVER (\n      PARTITION BY p.roastery_id\n      ORDER BY sum(i.qty) DESC\n    ) AS place\n  FROM products p\n  JOIN order_items i\n    ON i.product_id = p.id\n  GROUP BY p.id\n)\nSELECT roastery_id, name, units\nFROM sold\nWHERE place = 1;`,
      hidden: `INSERT INTO order_items (order_id, product_id, qty, unit_idr) VALUES (5002, 6, 4, 55000), (5007, 7, 5, 110000);`,
      hiddenNote: 'Other products share first place there.',
      hints: [
        'Give every product a place within its roastery, and then keep the first places.',
        'Which of `row_number()`, `rank()` and `dense_rank()` gives two equal products the same place?',
        'You can’t use a window function in `WHERE`. Calculate the place inside `sold`, and filter in the query below it.',
      ],
      debrief:
        'Two products of Gayo Highlands sold three units each. `row_number()` would have kept one of them, and which one is a matter of luck. A window function may contain an aggregate, because it runs after `GROUP BY`.',
      accept: [
        `WITH sold AS (SELECT p.roastery_id, p.name, sum(i.qty) AS units FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id) SELECT roastery_id, name, units FROM (SELECT *, dense_rank() OVER (PARTITION BY roastery_id ORDER BY units DESC) AS n FROM sold) x WHERE n = 1`,
        `WITH sold AS (SELECT p.roastery_id, p.name, sum(i.qty) AS units FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id) SELECT * FROM sold s WHERE units = (SELECT max(units) FROM sold x WHERE x.roastery_id = s.roastery_id)`,
      ],
      reject: [
        `WITH sold AS (SELECT p.roastery_id, p.name, sum(i.qty) AS units, row_number() OVER (PARTITION BY p.roastery_id ORDER BY sum(i.qty) DESC, p.id) AS n FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id) SELECT roastery_id, name, units FROM sold WHERE n = 1`,
        `WITH sold AS (SELECT p.roastery_id, p.name, count(*) AS units, rank() OVER (PARTITION BY p.roastery_id ORDER BY count(*) DESC) AS n FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id) SELECT roastery_id, name, units FROM sold WHERE n = 1`,
        `WITH sold AS (SELECT p.roastery_id, p.name, sum(i.qty) AS units, rank() OVER (ORDER BY sum(i.qty) DESC) AS n FROM products p JOIN order_items i ON i.product_id = p.id GROUP BY p.id) SELECT roastery_id, name, units FROM sold WHERE n = 1`,
      ],
    }),
    docs(
      ['Tutorial: window functions', 'https://www.postgresql.org/docs/current/tutorial-window.html'],
      ['Window function reference', 'https://www.postgresql.org/docs/current/functions-window.html'],
      ['Frame clauses', 'https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS'],
    ),
  ],
})
