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
  id: 'fan-out',
  n: 5,
  title: 'Fan-out: when a JOIN multiplies money',
  part: 'first-day',
  roast: 'medium',
  question: 'Why did my total become four times too big?',
  goals: ['Spot a multiplying join', 'Total first, join second', 'Get the latest N rows per group'],
  blocks: [
    message(
      'maya',
      '#general · Monday, 4:15 PM',
      `Wait. The export you just sent says that order **#5001 brought in Rp 580.000**. But Nadia paid Rp 145.000, and I have her receipt right here.
      Please tell me we didn't charge her four times!`,
    ),
    text(`
Nobody was overcharged. The amount in the table is correct, but the query adds it up more than once. Order 5001 has two items *and* left the warehouse in two parcels, and the export joins both.

## Watch one row become four

Two shirts and two pairs of trousers make four outfits, because every shirt goes with every pair. The export does the same with Nadia's items and parcels.
`),
    example({
      id: 'fan-out',
      title: 'Order 5001, step by step',
      presets: [
        {
          label: 'The order',
          sql: `SELECT o.id, o.total_idr\nFROM orders o\nWHERE o.id = 5001;`,
          note: 'One row, Rp 145.000.',
        },
        {
          label: '+ items',
          sql: `SELECT o.id, o.total_idr, i.product_id\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nWHERE o.id = 5001;`,
          note: 'Two items, so two rows, and the total already shows up twice.',
        },
        {
          label: '+ shipments',
          sql: `SELECT o.id, o.total_idr, i.product_id, s.carrier\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nJOIN shipments s\n  ON s.order_id = o.id\nWHERE o.id = 5001;`,
          ask: 'Two items and two shipments. How many rows?',
          note: 'Four, because every item is paired with every shipment. The only thing an item and a shipment have in common is the order they belong to, and that is all the join looks at.',
        },
        {
          label: 'sum()',
          sql: `SELECT o.id, sum(o.total_idr) AS revenue_idr\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nJOIN shipments s\n  ON s.order_id = o.id\nWHERE o.id = 5001\nGROUP BY o.id;`,
          note: 'This is where Maya’s Rp 580.000 comes from: 4 × 145000. The query is valid SQL, so Postgres has no reason to complain.',
        },
      ],
    }),
    idea(
      'One parent, two lists, N × M rows',
      `Joining a parent to **one** child list repeats the parent. Joining it to **two** child lists also multiplies the lists with each other, so don't trust a \`sum()\` or \`count()\` that comes after that.
      \`sum(DISTINCT o.total_idr)\` looks like a way out, and for a single order it even gives the right number. But when you add up several orders, it counts two orders with the same total only once.`,
    ),
    text(`
## The fix: total first, join second

On election night, every polling station counts its own ballots and sends in only the total. Do that with the two child lists as well: reduce each one to one row per order *before* you join it to the other one. Then there is nothing left to multiply.
`),
    walkthrough({
      id: 'total-first',
      title: 'Maya’s export, repaired',
      steps: [
        {
          label: 'The export',
          sql: `SELECT o.id, sum(o.total_idr) AS revenue_idr
FROM orders o
JOIN order_items i ON i.order_id = o.id
JOIN shipments s ON s.order_id = o.id
GROUP BY o.id
ORDER BY o.id;`,
          columns: ['revenue_idr'],
          note: 'Only the first line is wrong. The other three orders have one item and one parcel each, so nothing gets multiplied. A mistake like this is easy to overlook.',
        },
        {
          label: 'Total first',
          sql: `SELECT order_id, count(*) AS parcels
FROM shipments
GROUP BY order_id
ORDER BY order_id;`,
          note: 'Put the export aside and count the parcels on their own. Every order now has exactly one row, order 5001 too.',
        },
        {
          label: 'Join second',
          sql: `SELECT o.id, o.total_idr, s.parcels
FROM orders o
JOIN (
  SELECT order_id, count(*) AS parcels
  FROM shipments
  GROUP BY order_id
) s ON s.order_id = o.id
ORDER BY o.id;`,
          columns: ['total_idr'],
          note: 'In parentheses, that query works like a small table. An order meets one row in it, so it stays one row, and Nadia’s Rp 145.000 is back.',
        },
        {
          label: 'The other list',
          sql: `SELECT o.id, o.total_idr, s.parcels, i.units
FROM orders o
JOIN (
  SELECT order_id, count(*) AS parcels
  FROM shipments
  GROUP BY order_id
) s ON s.order_id = o.id
JOIN (
  SELECT order_id, sum(qty) AS units
  FROM order_items
  GROUP BY order_id
) i ON i.order_id = o.id
ORDER BY o.id;`,
          focus: [
            'i.units',
            `JOIN (
  SELECT order_id, sum(qty) AS units
  FROM order_items
  GROUP BY order_id
) i ON i.order_id = o.id`,
          ],
          columns: ['units'],
          note: 'The items get the same treatment. Two lists are joined now, and there are still four rows.',
        },
        {
          label: 'sum()',
          sql: `SELECT sum(o.total_idr) AS revenue_idr
FROM orders o
JOIN (
  SELECT order_id, count(*) AS parcels
  FROM shipments
  GROUP BY order_id
) s ON s.order_id = o.id
JOIN (
  SELECT order_id, sum(qty) AS units
  FROM order_items
  GROUP BY order_id
) i ON i.order_id = o.id;`,
          note: 'Every order is there once, so you can trust the sum again.',
        },
      ],
    }),
    text(`
If you only want to know **how many** orders there are, you don't need a subquery. \`count(DISTINCT o.id)\` counts every id once, however many rows the join has made of it.
`),
    comparison({
      id: 'aggregate-first',
      title: 'Items and parcels per order',
      weaker: {
        tag: 'Counts are multiplied',
        sql: `SELECT o.id, sum(i.qty) AS units, count(s.id) AS parcels\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nLEFT JOIN shipments s\n  ON s.order_id = o.id\nWHERE o.id IN (5001, 5009)\nGROUP BY o.id\nORDER BY o.id;`,
      },
      better: {
        tag: 'One row per order on each side',
        sql: `SELECT o.id, i.units, coalesce(s.parcels, 0) AS parcels\nFROM orders o\nJOIN (\n  SELECT order_id, sum(qty) AS units\n  FROM order_items\n  GROUP BY order_id\n) i ON i.order_id = o.id\nLEFT JOIN (\n  SELECT order_id, count(*) AS parcels\n  FROM shipments\n  GROUP BY order_id\n) s ON s.order_id = o.id\nWHERE o.id IN (5001, 5009)\nORDER BY o.id;`,
      },
      why: `The good query has two small subqueries with one row per order each, so the joins are one-to-one. In {ep:ctes} you will give steps like these a name, which makes them easier to read.`,
    }),
    text(`
## LATERAL: a subquery that can see the row beside it

Before a clinic opens, an assistant goes down the list of appointments and takes the two latest pages out of each patient's file. That only works because the assistant knows which patient is next.

A common request in SQL is "the latest two orders of each customer". A plain subquery runs once, on its own, so it can't know which customer you mean. A \`LATERAL\` subquery runs once **per row on the left** and can use that row's columns, the way a \`flatMap\` callback can.
`),
    example({
      id: 'lateral',
      title: 'Latest orders per customer',
      presets: [
        {
          label: 'LATERAL',
          sql: `SELECT c.handle, latest.id, latest.created_at::date AS ordered_on\nFROM customers c\nCROSS JOIN LATERAL (\n  SELECT o.id, o.created_at\n  FROM orders o\n  WHERE o.customer_id = c.id\n  ORDER BY o.created_at DESC\n  LIMIT 2\n) AS latest\nORDER BY c.id, latest.created_at DESC;`,
          note: 'For every customer, the inner query finds two orders. With an index on `(customer_id, created_at)` it reads two entries per customer and stops.',
        },
        {
          label: 'Keep Putri',
          sql: `SELECT c.handle, latest.id\nFROM customers c\nLEFT JOIN LATERAL (\n  SELECT o.id FROM orders o\n  WHERE o.customer_id = c.id\n  ORDER BY o.created_at DESC\n  LIMIT 1\n) AS latest ON true\nORDER BY c.id;`,
          note: 'This works like any other left join. You need the `ON true` because a join has to have a condition, and the real one is already inside the subquery.',
        },
        {
          label: 'Without LATERAL',
          sql: `SELECT c.handle, latest.id\nFROM customers c\nCROSS JOIN (\n  SELECT o.id FROM orders o\n  WHERE o.customer_id = c.id\n  LIMIT 1\n) AS latest;`,
          fails: true,
          note: 'Read the hint below the error: Postgres tells you which word is missing.',
        },
      ],
    }),
    {
      t: 'snippet',
      id: 'fan-out-ts',
      title: 'The same bug in TypeScript',
      md: `Nested \`flatMap\` calls produce the same four rows. Here you would notice that adding up \`total\` in the inner callback is wrong. In the SQL version, the same mistake is easy to miss.`,
    },
    checkYourself(
      {
        id: 'three-items',
        read: 'watch-one-row-become-four',
        q: 'An order costs Rp 150.000 and has three items. You join `orders` to `order_items` and take `sum(o.total_idr)`. What do you get for this order?',
        options: [
          { text: 'Rp 450.000', ok: true },
          {
            text: 'Rp 150.000',
            hint: 'How many rows does this order have after the join, and what is in the `total_idr` of each?',
          },
          {
            text: 'Rp 50.000',
            hint: 'The join doesn’t split the total between the rows. How much does each of the three rows show?',
          },
        ],
        why: 'The order is repeated once per item, and every copy shows the full total. It only takes one joined list to make a sum wrong.',
      },
      {
        id: 'harmless-join',
        read: 'watch-one-row-become-four',
        q: 'A query sums `o.total_idr`, and the result is right. Now you add `JOIN customers c ON c.id = o.customer_id`. Does the sum change?',
        options: [
          { text: 'No, because every order has one customer', ok: true },
          {
            text: 'Yes, because every join multiplies the rows',
            hint: 'Take a single order. How many customers can match it?',
          },
          {
            text: 'Yes, for customers with several orders',
            hint: 'You are adding up orders. How often does each order appear after this join?',
          },
        ],
        why: 'Only one customer matches each order, so no order is repeated. Rows multiply when you join towards the side that has many.',
        proof: {
          sql: `SELECT (SELECT sum(total_idr) FROM orders) - (SELECT sum(o.total_idr) FROM orders o JOIN customers c ON c.id = o.customer_id)`,
          is: '0',
        },
      },
      {
        id: 'sum-distinct',
        read: 'watch-one-row-become-four',
        q: 'For order 5001, `sum(DISTINCT o.total_idr)` gives the right number again. So a colleague uses it for the revenue of each **roastery**. What goes wrong?',
        options: [
          { text: 'Orders with the same total are counted once', ok: true },
          {
            text: '`DISTINCT` is too slow for a large table',
            hint: 'Slow would only be annoying. When does the number itself come out wrong?',
          },
          {
            text: 'Nothing, the repeated rows are gone',
            hint: '`DISTINCT` compares the amounts. What if two different orders of a roastery both cost Rp 145.000?',
          },
        ],
        why: '`DISTINCT` compares amounts and knows nothing about orders. Kintamani Labs has four orders of Rp 145.000, and only one of them would be counted. Within a single order that can’t happen, which is why the first test looked fine.',
        proof: { sql: `SELECT sum(DISTINCT total_idr) FROM orders WHERE id IN (5001, 5004, 5020)`, is: '145000' },
      },
      {
        id: 'order-of-work',
        read: 'the-fix-total-first-join-second',
        q: 'A report needs the number of items **and** the number of parcels for each order. What is the safe way?',
        options: [
          { text: 'Count each list per order first, then join the counts', ok: true },
          {
            text: 'Join both lists, then group by order',
            hint: 'At the moment you group, how often does each parcel appear?',
          },
          {
            text: 'Join both lists, then use `SELECT DISTINCT`',
            hint: '`DISTINCT` removes repeated rows from the result. Were the counts made before that, or after?',
          },
        ],
        why: 'Once you have counted, each list has one row per order, so the join has nothing left to multiply.',
      },
      {
        id: 'latest-parcel',
        read: 'lateral-a-subquery-that-can-see-the-row-beside-it',
        q: 'You want the latest parcel of every order. Orders without a parcel should stay in the list. What do you write after `FROM orders o`?',
        options: [
          { text: '`LEFT JOIN LATERAL (… LIMIT 1) p ON true`', ok: true },
          {
            text: '`CROSS JOIN LATERAL (… LIMIT 1) p`',
            hint: 'What happens to an order if the subquery finds no parcel for it?',
          },
          {
            text: '`LEFT JOIN (… LIMIT 1) p ON true`',
            hint: 'The subquery has to look for the parcels of *this* order. Can it see `o.id`?',
          },
        ],
        why: '`LATERAL` lets the subquery use the order next to it, and `LEFT JOIN` keeps the orders for which it finds nothing.',
        proof: {
          sql: `SELECT count(*) FROM orders o LEFT JOIN LATERAL (SELECT s.id FROM shipments s WHERE s.order_id = o.id ORDER BY s.shipped_at DESC LIMIT 1) p ON true`,
          is: '20',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'orders-and-units',
      title: 'Count the orders, not the rows',
      prompt: `For every customer who has ordered something, Ayu wants the \`handle\`, the number of **orders** and the number of **units** (the sum of \`qty\`). You need \`customers\`, \`orders\` and \`order_items\`, and you write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT c.handle, count(DISTINCT o.id) AS orders, sum(i.qty) AS units\nFROM customers c\nJOIN orders o\n  ON o.customer_id = c.id\nJOIN order_items i\n  ON i.order_id = o.id\nGROUP BY c.id;`,
      hidden: `INSERT INTO order_items (order_id, product_id, qty, unit_idr) VALUES (5009, 1, 2, 90000), (5009, 2, 1, 90000), (5012, 8, 4, 130000);`,
      hiddenNote: 'More orders have several items there.',
      hints: [
        'Go from customers to orders, and from orders to items. That is two joins.',
        'After the second join, an order with two items stands there twice. What does `count(o.id)` count now?',
        '`count(DISTINCT o.id)` counts each order once.',
      ],
      debrief:
        '`count(DISTINCT o.id)` is safe, because no two orders share an `id`. `sum(DISTINCT o.total_idr)` would not be, because two orders can cost the same.',
      accept: [
        `SELECT c.handle, count(*), sum(x.units) FROM customers c JOIN orders o ON o.customer_id = c.id JOIN (SELECT order_id, sum(qty) AS units FROM order_items GROUP BY order_id) x ON x.order_id = o.id GROUP BY c.handle`,
      ],
      reject: [
        `SELECT c.handle, count(o.id), sum(i.qty) FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id GROUP BY c.id`,
        `SELECT c.handle, count(DISTINCT o.id), count(i.qty) FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id GROUP BY c.id`,
        `SELECT c.handle, count(DISTINCT o.id), sum(i.qty) FROM customers c LEFT JOIN orders o ON o.customer_id = c.id LEFT JOIN order_items i ON i.order_id = o.id GROUP BY c.id`,
      ],
    }),
    drill({
      id: 'fan-out',
      title: 'Fix Maya’s export',
      prompt: `For every **shipped or paid** order, return \`id\`, \`total_idr\`, the number of **units** (sum of \`qty\`) and the number of **parcels** (0 when nothing has left yet). Every order has items.`,
      starter: `SELECT o.id, sum(o.total_idr), sum(i.qty) AS units, count(s.id) AS parcels\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nLEFT JOIN shipments s\n  ON s.order_id = o.id\nWHERE o.status IN ('paid', 'shipped')\nGROUP BY o.id;`,
      solution: `SELECT o.id, o.total_idr,\n  (SELECT sum(i.qty) FROM order_items i WHERE i.order_id = o.id) AS units,\n  (SELECT count(*) FROM shipments s WHERE s.order_id = o.id) AS parcels\nFROM orders o\nWHERE o.status IN ('paid', 'shipped');`,
      hidden: `INSERT INTO shipments (order_id, carrier) VALUES (5004, 'JNE'), (5004, 'JNE'), (5004, 'JNE'), (5016, 'J&T Express'), (5016, 'J&T Express');`,
      hiddenNote: 'Some orders there have several items and several parcels.',
      hints: [
        'Total each child table on its own, one row per order.',
        'A subquery in the `SELECT` list works too: `(SELECT count(*) FROM shipments s WHERE s.order_id = o.id)`.',
        '`coalesce(x, 0)` turns a missing count into 0.',
      ],
      debrief:
        'If you need one number, a subquery in the `SELECT` list is the shortest fix. If you need several numbers from the same table, join a grouped subquery instead, so that the table is read only once.',
      accept: [
        `SELECT o.id, o.total_idr, i.units, coalesce(s.parcels, 0) FROM orders o JOIN (SELECT order_id, sum(qty) units FROM order_items GROUP BY 1) i ON i.order_id = o.id LEFT JOIN (SELECT order_id, count(*) parcels FROM shipments GROUP BY 1) s ON s.order_id = o.id WHERE o.status IN ('paid','shipped')`,
        `SELECT o.id, o.total_idr, i.units, s.parcels FROM orders o CROSS JOIN LATERAL (SELECT sum(qty) units FROM order_items WHERE order_id = o.id) i CROSS JOIN LATERAL (SELECT count(*) parcels FROM shipments WHERE order_id = o.id) s WHERE o.status <> 'pending' AND o.status <> 'refunded'`,
      ],
      reject: [
        `SELECT o.id, o.total_idr, sum(i.qty), count(DISTINCT s.id) FROM orders o JOIN order_items i ON i.order_id = o.id LEFT JOIN shipments s ON s.order_id = o.id WHERE o.status IN ('paid','shipped') GROUP BY o.id`,
        `SELECT o.id, o.total_idr, i.units, s.parcels FROM orders o JOIN (SELECT order_id, sum(qty) units FROM order_items GROUP BY 1) i ON i.order_id = o.id LEFT JOIN (SELECT order_id, count(*) parcels FROM shipments GROUP BY 1) s ON s.order_id = o.id WHERE o.status IN ('paid','shipped')`,
      ],
    }),
    drill({
      id: 'latest-parcel',
      title: 'Where is my parcel?',
      prompt: `Support wants to see, for **every** order of roastery \`1\`, the \`id\` of the order and the \`carrier\` of its **latest** parcel (by \`shipped_at\`). An order without a parcel stays in the list, with an empty carrier. Each order appears once.`,
      starter: `SELECT o.id\nFROM orders o\nWHERE o.roastery_id = 1;`,
      solution: `SELECT o.id, latest.carrier\nFROM orders o\nLEFT JOIN LATERAL (\n  SELECT s.carrier\n  FROM shipments s\n  WHERE s.order_id = o.id\n  ORDER BY s.shipped_at DESC\n  LIMIT 1\n) AS latest ON true\nWHERE o.roastery_id = 1;`,
      hidden: `INSERT INTO shipments (order_id, carrier, shipped_at) VALUES (5017, 'JNE', '2026-11-29T01:00:00Z'), (5004, 'SiCepat', '2026-11-12T01:00:00Z'), (5004, 'JNE', '2026-11-11T01:00:00Z');`,
      hiddenNote: 'Parcels were not always entered in the order in which they left.',
      hints: [
        'Write the inner query for one order first: the parcels of order 5001, latest first, one row.',
        'Put it inside `LEFT JOIN LATERAL ( … ) AS latest ON true`, and replace 5001 with `o.id`.',
      ],
      debrief:
        '`LEFT` keeps the orders without a parcel, and `LATERAL` lets the subquery look at `o.id`. With one column you could also put the subquery into the `SELECT` list. As soon as you need the carrier **and** the date, you need `LATERAL`.',
      accept: [
        `SELECT o.id, (SELECT s.carrier FROM shipments s WHERE s.order_id = o.id ORDER BY s.shipped_at DESC LIMIT 1) FROM orders o WHERE o.roastery_id = 1`,
        `SELECT DISTINCT ON (o.id) o.id, s.carrier FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.roastery_id = 1 ORDER BY o.id, s.shipped_at DESC`,
      ],
      reject: [
        `SELECT o.id, s.carrier FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.roastery_id = 1`,
        `SELECT o.id, latest.carrier FROM orders o CROSS JOIN LATERAL (SELECT s.carrier FROM shipments s WHERE s.order_id = o.id ORDER BY s.shipped_at DESC LIMIT 1) AS latest WHERE o.roastery_id = 1`,
        `SELECT o.id, latest.carrier FROM orders o LEFT JOIN LATERAL (SELECT s.carrier FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) AS latest ON true WHERE o.roastery_id = 1`,
      ],
    }),
    docs(
      ['LATERAL subqueries', 'https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-LATERAL'],
      [
        'Scalar subqueries',
        'https://www.postgresql.org/docs/current/sql-expressions.html#SQL-SYNTAX-SCALAR-SUBQUERIES',
      ],
    ),
  ],
})
