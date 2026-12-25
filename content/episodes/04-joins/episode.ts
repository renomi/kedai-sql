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
  id: 'joins',
  n: 4,
  title: 'JOINs from zero',
  part: 'first-day',
  roast: 'light',
  question: 'How do I put rows from two tables side by side?',
  goals: ['Follow a foreign key', 'Keep rows that have no match', 'Ask “does one exist?” without a join'],
  blocks: [
    message(
      'ayu',
      '#customers · Monday, 3:40 PM',
      `I'm writing thank-you emails to our customers, but my list of orders only says \`customer_id = 101\`. Can I have **names and emails** next to each order?
      I'd also like a list of people who signed up but never ordered, so I can send them a coupon.`,
    ),
    text(`
A cloakroom ticket says 101 and nothing about your coat. It doesn't have to, because the number leads to the right hook. Kedai's orders do the same with customers. Nadia's email is stored once, in \`customers\`, and her five orders only store the number 101. When her address changes, you update one row instead of five.

In return, you have to look her up whenever an order needs a name next to it. That lookup is called a [[join]].

## INNER JOIN: keep the matches
`),
    example({
      id: 'inner-join',
      title: 'Orders with a name on them',
      presets: [
        {
          label: 'Two tables',
          sql: `SELECT o.id, c.email, o.bean\nFROM orders o\nJOIN customers c\n  ON c.id = o.customer_id\nORDER BY o.id\nLIMIT 6;`,
          note: '`o` and `c` are short names for the tables, and `ON` says which rows belong together.',
        },
        {
          label: 'Three tables',
          sql: `SELECT o.id, c.email, r.name AS roastery\nFROM orders o\nJOIN customers c\n  ON c.id = o.customer_id\nJOIN roasteries r\n  ON r.id = o.roastery_id\nORDER BY o.id\nLIMIT 6;`,
          note: 'Each `JOIN` adds columns on the right, a bit like doing one `Map` lookup after another.',
        },
        {
          label: 'Forgot the ON',
          sql: `SELECT count(*) AS n_rows\nFROM orders o, customers c;`,
          ask: '20 orders and 8 customers. How many rows come back?',
          note: '160, because every order is paired with every customer. With the old comma syntax you can forget the condition. With `JOIN`, Postgres insists on one.',
        },
      ],
    }),
    text(`
## LEFT JOIN: keep everybody

A teacher who collects permission slips works from the class list. Children without a slip stay on it, with an empty space next to their name.

An inner join only looks at the slips and drops rows without a partner. Putri signed up but hasn't ordered anything, so she disappears from the result, and she is exactly the person Ayu wants to reach. A \`LEFT JOIN\` starts from the class list. It keeps every row of the left table and fills the right side with \`NULL\`.
`),
    example({
      id: 'left-join',
      title: 'Where is Putri?',
      presets: [
        {
          label: 'INNER',
          sql: `SELECT c.email, count(o.id) AS orders\nFROM customers c\nJOIN orders o\n  ON o.customer_id = c.id\nGROUP BY c.email\nORDER BY orders, c.email;`,
          note: 'Seven customers, and there should be eight.',
        },
        {
          label: 'LEFT',
          sql: `SELECT c.email, count(o.id) AS orders\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nGROUP BY c.email\nORDER BY orders, c.email;`,
          note: 'Putri is back, with 0 orders. You could also write `GROUP BY c.id` here and still select `c.email`. That is the exception to the grouping rule: the primary key stands for one customer, so Postgres knows there is only one email per group.',
        },
        {
          label: 'count(*) instead',
          sql: `SELECT c.email, count(*) AS orders\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nGROUP BY c.email\nORDER BY orders, c.email\nLIMIT 3;`,
          ask: 'Same query with `count(*)`. What does it say for Putri?',
          note: 'It says 1. `count(*)` counts rows, and Putri does have a row, only it is full of `NULL`. `count(o.id)` skips `NULL`, so it counts real orders.',
        },
      ],
    }),
    comparison({
      id: 'left-join-where',
      title: 'A WHERE that cancels your LEFT JOIN',
      weaker: {
        tag: 'Putri is gone again',
        sql: `SELECT c.email, o.id AS pending_order\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nWHERE o.status = 'pending'\nORDER BY c.email;`,
      },
      better: {
        tag: 'Everybody stays',
        sql: `SELECT c.email, o.id AS pending_order\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\n  AND o.status = 'pending'\nORDER BY c.email;`,
      },
      why: `\`WHERE\` runs after the join. For a customer without a match, \`o.status\` is \`NULL\`, and \`NULL = 'pending'\` is not true, so the row is dropped. That is why a condition on the **right** table of a left join belongs in \`ON\`.`,
    }),
    text(`
## Ask "is there one?" with EXISTS

To find out whether there is milk at home, you open the fridge and stop looking at the first carton. The coupon list is a yes-or-no question of that kind. Ayu doesn't need any order data, only whether an order *exists*. \`EXISTS\` stops at the first match and never adds or repeats rows.
`),
    example({
      id: 'exists',
      title: 'Signed up, never ordered',
      presets: [
        {
          label: 'NOT EXISTS',
          sql: `SELECT c.id, c.email\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM orders o WHERE o.customer_id = c.id\n);`,
          note: 'You can almost read this one aloud. In TypeScript it would be `!orders.some(o => o.customerId === c.id)`.',
        },
        {
          label: 'The same with a join',
          sql: `SELECT c.id, c.email\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nWHERE o.id IS NULL;`,
          note: 'You will see this older pattern in many codebases. Postgres plans both versions the same way, as an *anti join*.',
        },
        {
          label: 'EXISTS vs JOIN',
          sql: `SELECT count(*) AS with_join\nFROM customers c\nJOIN orders o\n  ON o.customer_id = c.id\nWHERE o.status = 'paid';\n\nSELECT count(*) AS with_exists\nFROM customers c\nWHERE EXISTS (\n  SELECT 1 FROM orders o\n  WHERE o.customer_id = c.id AND o.status = 'paid'\n);`,
          ask: 'Both count customers with a paid order. Do they agree?',
          note: "They don't. The join counts a customer once for every paid order. {ep:fan-out} is all about this kind of multiplication.",
        },
      ],
    }),
    text(`
## A table joined to itself, and a FULL JOIN

There are two more joins worth knowing. On a staff list, your manager is one more name on the same list, so to write down who reports to whom, you go through that list twice. That is a **self join**: it uses one table twice, under two names.

A **FULL JOIN** keeps the unmatched rows of *both* sides. You would use it to compare a delivery with its delivery note, because something can be missing from either of them.
`),
    example({
      id: 'self-full',
      title: 'Referrals and a stock check',
      presets: [
        {
          label: 'Self join',
          sql: `SELECT c.handle, r.handle AS invited_by\nFROM customers c\nLEFT JOIN customers r\n  ON r.id = c.referred_by\nORDER BY c.id;`,
          note: '`c` is the customer and `r` is the person who referred them. Both come from the same table.',
        },
        {
          label: 'FULL JOIN',
          sql: `SELECT p.sku AS ours, i.bags AS our_bags,\n  csv.sku AS warehouse, csv.bags AS their_bags\nFROM products p\nJOIN inventory i\n  ON i.product_id = p.id\nFULL JOIN (VALUES ('KIN-BALI', 12), ('KOT-BAJAWA', 4), ('OLD-LUWAK', 9))\n  AS csv (sku, bags) ON csv.sku = p.sku\nWHERE csv.bags IS DISTINCT FROM i.bags\nORDER BY 1;`,
          note: 'The warehouse sent a list of three items. One count differs, one item is unknown to us, and six of our items are missing from their list. `IS DISTINCT FROM` works like `!==`, and it can handle `NULL`.',
        },
      ],
    }),
    idea(
      'Predict the row count before you run it',
      `For every join, ask yourself how many rows on the right can match one row on the left. If the answer is "many", the left row will be repeated. And if the result has more or fewer rows than you expected, look at the join before you look at anything else.`,
    ),
    {
      t: 'snippet',
      id: 'left-join-types',
      title: 'LEFT JOIN means `| null`',
      md: `Every column from the right side can be missing, so its type gains \`| null\`. Query builders such as Kysely and Drizzle work this out for you. With raw \`pg\`, you must write it yourself.`,
    },
    checkYourself(
      {
        id: 'row-per-match',
        read: 'inner-join-keep-the-matches',
        q: 'Nadia has five orders. How many times does her email address appear in this result?',
        sql: `SELECT c.email\nFROM customers c\nJOIN orders o\n  ON o.customer_id = c.id;`,
        options: [
          { text: 'Five times', ok: true },
          { text: 'Once', hint: 'The result has one row per match. How many matches does Nadia have?' },
          {
            text: 'Twenty times',
            hint: 'That would pair her with every order in the table. What does the condition after `ON` do?',
          },
        ],
        why: 'A join gives you one row for every pair that matches. Nadia matches five orders, so her email appears five times.',
        proof: {
          sql: `SELECT count(*) FROM customers c JOIN orders o ON o.customer_id = c.id WHERE c.id = 101`,
          is: '5',
        },
      },
      {
        id: 'new-tea',
        read: 'left-join-keep-everybody',
        q: 'A sales report uses `products JOIN order_items`. A tea that was added this morning is missing from it. Why?',
        options: [
          { text: 'Nobody has bought the tea yet', ok: true },
          {
            text: 'New rows only show up after a while',
            hint: 'A row is there as soon as it is saved. What does a product need on the other side to stay in this join?',
          },
          {
            text: 'A join only shows as many products as orders',
            hint: 'There is no such limit. For the tea, which row in `order_items` could match?',
          },
        ],
        why: 'An inner join drops rows without a partner, and the tea has no line in `order_items`. To show it with 0 sales, start from `products` and use a `LEFT JOIN`.',
      },
      {
        id: 'on-or-where',
        read: 'left-join-keep-everybody',
        q: "You want **every** roastery with its refunded orders next to it, including the ones without refunds. Where does `o.status = 'refunded'` go?",
        options: [
          { text: 'Into the `ON` of the `LEFT JOIN`', ok: true },
          {
            text: 'Into the `WHERE`',
            hint: 'Take a roastery without refunds. What is in its `o.status` when `WHERE` looks at the row?',
          },
          {
            text: 'Either way, the result is the same',
            hint: 'With an inner join, it would be. What does a left join add for a roastery without a match, and what does `WHERE` do with that row?',
          },
        ],
        why: 'In `ON`, the condition only decides which orders match, and every roastery stays. In `WHERE`, it throws out the rows that the left join has filled with `NULL`.',
        proof: {
          sql: `SELECT count(DISTINCT r.id) FROM roasteries r LEFT JOIN orders o ON o.roastery_id = r.id AND o.status = 'refunded'`,
          is: '4',
        },
      },
      {
        id: 'count-parcels',
        read: 'left-join-keep-everybody',
        q: 'You count the parcels of each order with `LEFT JOIN shipments s` and `count(*)`. Orders that never left the warehouse show 1. What do you change?',
        options: [
          { text: '`count(*)` becomes `count(s.id)`', ok: true },
          { text: '`LEFT JOIN` becomes `JOIN`', hint: 'The 1 would be gone. Would the order still be in the list?' },
          { text: 'You add `WHERE s.id IS NOT NULL`', hint: 'Which orders does that condition remove?' },
        ],
        why: '`count(*)` counts rows, and an order without a parcel still has one row, with an empty right side. `count(s.id)` skips `NULL`, so it says 0.',
        proof: {
          sql: `SELECT count(*), count(s.id) FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.id = 5002`,
          is: '1, 0',
        },
      },
      {
        id: 'each-once',
        read: 'ask-is-there-one-with-exists',
        q: 'Ayu wants to thank everybody who has ever ordered, with **one** email each. Which query fits best?',
        options: [
          { text: '`customers` with `WHERE EXISTS (…orders…)`', ok: true },
          { text: '`customers JOIN orders`', hint: 'Nadia has five orders. How many emails does she get?' },
          {
            text: '`customers LEFT JOIN orders`, without the `NULL` rows',
            hint: 'You get the right people. How many times is Nadia among them?',
          },
        ],
        why: '`EXISTS` only asks whether there is an order, so each customer appears once. A join gives you one row per order.',
        proof: {
          sql: `SELECT count(*) FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.id)`,
          is: '7',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'first-join',
      title: 'Where does it come from?',
      prompt: `For the labels, Tari needs every product with its origin: the \`name\` of the product, the \`name\` of its roastery and the \`city\`. The tables are \`products\` and \`roasteries\`. You write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT p.name, r.name AS roastery, r.city\nFROM products p\nJOIN roasteries r\n  ON r.id = p.roastery_id;`,
      hidden: `INSERT INTO roasteries (id, slug, name, city) OVERRIDING SYSTEM VALUE VALUES (5, 'arjuno', 'Arjuno Roast', 'Malang'); INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (3, 'MER-2', 'Lereng', 85000), (2, 'KOT-3', 'Papua Wamena', 105000);`,
      hiddenNote: 'It has more products, and one roastery that doesn’t sell anything yet.',
      hints: [
        'Start with `FROM products p`, because you want one row per product.',
        'Which column of `products` points to a roastery? That column belongs in the `ON`.',
        'Both tables have a column `name`, so say which one you mean: `p.name` and `r.name`.',
      ],
      debrief:
        'The foreign key told you how to join: `products.roastery_id` holds the `id` of a roastery. Most joins you will ever write follow a foreign key like this.',
      accept: [
        `SELECT products.name, roasteries.name, city FROM roasteries INNER JOIN products ON products.roastery_id = roasteries.id`,
        `SELECT p.name, r.name, r.city FROM products p, roasteries r WHERE r.id = p.roastery_id`,
      ],
      reject: [
        `SELECT p.name, r.name, r.city FROM products p JOIN roasteries r ON r.id = p.id`,
        `SELECT p.name, r.name, r.city FROM roasteries r LEFT JOIN products p ON p.roastery_id = r.id`,
        `SELECT p.name, r.name, r.city FROM products p CROSS JOIN roasteries r`,
      ],
    }),
    drill({
      id: 'joins',
      title: 'Rescue the quiet customers',
      prompt: `Ayu wants **every** customer with the number of orders that are still \`pending\`. Customers without one should show \`0\`. Return \`email\` and the count. This draft loses people. Fix it.`,
      starter: `SELECT c.email, count(*) AS pending\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nWHERE o.status = 'pending'\nGROUP BY c.email;`,
      solution: `SELECT c.email, count(o.id) AS pending\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\n  AND o.status = 'pending'\nGROUP BY c.email;`,
      hidden: `UPDATE orders SET status = 'pending' WHERE customer_id = 101; INSERT INTO customers (email, handle) VALUES ('new@user.dev', 'newbie');`,
      hiddenNote: 'It has another customer with no orders, and one with several pending orders.',
      hints: [
        'Move the status test from `WHERE` to `ON`.',
        'Count `o.id`, not `*`, so that a row full of `NULL` counts as 0.',
      ],
      debrief:
        'The draft had two bugs. The filter in `WHERE` dropped people, and once you had fixed that, `count(*)` would have turned every 0 into a 1.',
      accept: [
        `SELECT c.email, (SELECT count(*) FROM orders o WHERE o.customer_id = c.id AND o.status = 'pending') FROM customers c`,
        `SELECT c.email, count(o.id) FILTER (WHERE o.status = 'pending') FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id`,
      ],
      reject: [
        `SELECT c.email, count(*) FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'pending' GROUP BY c.email`,
        `SELECT c.email, count(o.id) FROM customers c JOIN orders o ON o.customer_id = c.id AND o.status = 'pending' GROUP BY c.email`,
      ],
    }),
    drill({
      id: 'to-pack',
      title: 'What is still on the shelf?',
      prompt: `Tari wants to pack everything that is paid and hasn't left yet. Return the \`id\` and \`bean\` of every \`paid\` order that has **no** row in \`shipments\`. You write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT o.id, o.bean\nFROM orders o\nWHERE o.status = 'paid'\n  AND NOT EXISTS (\n    SELECT 1 FROM shipments s\n    WHERE s.order_id = o.id\n  );`,
      hidden: `INSERT INTO shipments (order_id, carrier) VALUES (5002, 'JNE'), (5010, 'JNE'), (5010, 'J&T Express'); UPDATE orders SET status = 'paid' WHERE id = 5014;`,
      hiddenNote: 'Other orders there are paid, and other orders have left.',
      hints: [
        'Write the first half on its own: the `id` and `bean` of all paid orders. Then take away those that have a parcel.',
        '“There is no such row” is `NOT EXISTS (SELECT 1 FROM … WHERE …)`.',
        'The inner `WHERE` has to compare with the order outside: `s.order_id = o.id`.',
      ],
      debrief:
        'Order 5001 is not on the list, because its two parcels have already left. Nobody has changed its status to `shipped` yet, so with the status alone, Tari would have packed it again. A `LEFT JOIN` with `WHERE s.id IS NULL` finds the same orders. `NOT EXISTS` says more clearly what you are looking for.',
      accept: [
        `SELECT o.id, o.bean FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE o.status = 'paid' AND s.id IS NULL`,
        `SELECT id, bean FROM orders WHERE status = 'paid' AND id NOT IN (SELECT order_id FROM shipments)`,
      ],
      reject: [
        `SELECT id, bean FROM orders WHERE status = 'paid'`,
        `SELECT o.id, o.bean FROM orders o LEFT JOIN shipments s ON s.order_id = o.id WHERE s.id IS NULL`,
        `SELECT o.id, o.bean FROM orders o JOIN shipments s ON s.order_id <> o.id WHERE o.status = 'paid'`,
      ],
    }),
    drill({
      id: 'invites',
      title: 'Who brings in friends?',
      prompt: `Maya wants to thank the customers who invited others. Return the \`handle\` of each person who invited somebody, and how many customers they invited. \`customers.referred_by\` holds the \`id\` of the person who sent the invitation. You write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT r.handle, count(*) AS invited\nFROM customers c\nJOIN customers r\n  ON r.id = c.referred_by\nGROUP BY r.id;`,
      hidden: `INSERT INTO customers (email, handle, referred_by) VALUES ('a@x.dev', 'aaa', 104), ('b@x.dev', 'bbb', 104), ('c@x.dev', 'ccc', 101), ('d@x.dev', 'ddd', NULL);`,
      hiddenNote: 'More people were invited there, by other people as well.',
      hints: [
        'You need `customers` twice, once for the people who were invited and once for the people who invited them. Give each copy its own alias.',
        'With `c` for the invited customer and `r` for the inviter, the condition is `r.id = c.referred_by`.',
        'Then it is one row per inviter: `GROUP BY r.id`, and count the rows. You can still select `r.handle`, because `id` is the primary key.',
      ],
      debrief:
        'An inner join was right this time. Customers whom nobody invited have `referred_by = NULL`, match nobody and drop out, and nobody asked for them.',
      accept: [
        `SELECT r.handle, (SELECT count(*) FROM customers c WHERE c.referred_by = r.id) FROM customers r WHERE EXISTS (SELECT 1 FROM customers c WHERE c.referred_by = r.id)`,
        `SELECT inviter.handle, count(guest.id) FROM customers inviter JOIN customers guest ON guest.referred_by = inviter.id GROUP BY inviter.handle`,
      ],
      reject: [
        `SELECT c.handle, count(*) FROM customers c JOIN customers r ON r.id = c.referred_by GROUP BY c.id`,
        `SELECT r.handle, count(c.id) FROM customers r LEFT JOIN customers c ON c.referred_by = r.id GROUP BY r.id`,
        `SELECT referred_by, count(*) FROM customers WHERE referred_by IS NOT NULL GROUP BY referred_by`,
      ],
    }),
    docs(
      ['Joined tables', 'https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-JOIN'],
      ['EXISTS and other subquery expressions', 'https://www.postgresql.org/docs/current/functions-subquery.html'],
    ),
  ],
})
