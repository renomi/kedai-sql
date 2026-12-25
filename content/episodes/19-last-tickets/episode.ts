import { docs, drill, episode, idea, message, text } from '#content/blocks.ts'

export default episode({
  id: 'last-tickets',
  n: 19,
  title: 'The last three tickets',
  part: 'on-your-own',
  roast: 'espresso',
  question: 'Can I do this without the guide?',
  goals: ['Solve three tickets on your own', 'Find out what you still remember', 'Leave with a checklist'],
  blocks: [
    message(
      'maya',
      '#general · one year later',
      `You've looked after the database for a year today, so there will be cake! Three tickets are still open, and I'd love to have them closed before the new developers start. No walkthrough this time, but you know everything you need. After that there are ten questions, and then we cut the cake.`,
    ),
    text(`
## The tickets

When you learn to drive, there comes a first trip with nobody in the seat next to you. This is that trip. The tickets don't say which episodes you need, but the hints are still there if you get stuck.
`),
    drill({
      id: 'last-tickets-webhooks',
      title: 'Ticket 1 · Repair the lost checkouts',
      prompt: `Some payments were saved in \`webhook_events\` but never processed. For each event where \`transaction_status\` is \`settlement\` and \`processed_at\` is \`NULL\`:

- create the \`paid\` order. In the payload you find the customer's email, the slug of the roastery (\`roastery\`), the amount as text such as \`90000.00\` (\`gross_amount\`) and our checkout code (\`order_id\`). Save that code as the \`idempotency_key\`.
- create its \`order_items\` from the array \`items\` (\`sku\` and \`qty\`), at the current price of the product.
- mark the event as processed, but only if its order now exists.

Some events belong to an order that is already there. They must not cause an error or change the order. And if nobody in \`customers\` has the email, leave the event open, so that a person can look into it. Put it all into one transaction.`,
      starter: `SELECT id, jsonb_pretty(payload)\nFROM webhook_events\nWHERE processed_at IS NULL;`,
      solution: `BEGIN;

INSERT INTO orders
  (customer_id, roastery_id, status, total_idr, idempotency_key)
SELECT c.id, r.id, 'paid',
  (e.payload ->> 'gross_amount')::numeric, e.payload ->> 'order_id'
FROM webhook_events e
JOIN customers c
  ON c.email = e.payload #>> '{customer,email}'
JOIN roasteries r
  ON r.slug = e.payload ->> 'roastery'
WHERE e.processed_at IS NULL
  AND e.payload ->> 'transaction_status' = 'settlement'
ON CONFLICT (idempotency_key) DO NOTHING;

INSERT INTO order_items (order_id, product_id, qty, unit_idr)
SELECT o.id, p.id, (item ->> 'qty')::int, p.price_idr
FROM webhook_events e
JOIN orders o
  ON o.idempotency_key = e.payload ->> 'order_id'
CROSS JOIN jsonb_array_elements(e.payload -> 'items') AS item
JOIN products p
  ON p.sku = item ->> 'sku'
WHERE e.processed_at IS NULL
  AND e.payload ->> 'transaction_status' = 'settlement'
ON CONFLICT (order_id, product_id) DO NOTHING;

UPDATE webhook_events
SET processed_at = now()
WHERE processed_at IS NULL
  AND payload ->> 'transaction_status' = 'settlement'
  AND EXISTS (
    SELECT 1 FROM orders
    WHERE idempotency_key = payload ->> 'order_id'
  );

COMMIT;`,
      atomic: true,
      probe: `SELECT o.idempotency_key AS "order or event",
          concat_ws(', ', c.email, r.slug, o.status, o.total_idr) AS details,
          coalesce((SELECT string_agg(i.qty || ' × ' || p.sku || ' at ' || i.unit_idr, ', ' ORDER BY p.sku) FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id), 'no items') AS result
        FROM orders o JOIN customers c ON c.id = o.customer_id JOIN roasteries r ON r.id = o.roastery_id
        UNION ALL
        SELECT id, payload ->> 'transaction_status', CASE WHEN processed_at IS NULL THEN 'not processed' ELSE 'processed' END FROM webhook_events
        ORDER BY 1`,
      hidden: `INSERT INTO webhook_events (id, payload) VALUES
        ('evt_h1', '{"transaction_status": "settlement", "order_id": "BEAN-20", "roastery": "kintamani-labs", "customer": {"email": "nadia@dev.io"}, "items": [{"sku": "KIN-BALI", "qty": 1}, {"sku": "KIN-V60", "qty": 1}], "gross_amount": "145000.00"}'),
        ('evt_h2', '{"transaction_status": "refund", "order_id": "BEAN-12", "customer": {"email": "sinta@pixel.co"}, "gross_amount": "95000.00"}'),
        ('evt_h3', '{"transaction_status": "settlement", "order_id": "BEAN-97", "roastery": "kota-kembang", "customer": {"email": "krisna@ops.dev"}, "items": [{"sku": "KOT-BAJAWA", "qty": 1}, {"sku": "KOT-DECAF", "qty": 2}], "gross_amount": "355000.00"}'),
        ('evt_h4', '{"transaction_status": "settlement", "order_id": "BEAN-96", "roastery": "gayo-highlands", "customer": {"email": "nobody@nowhere.dev"}, "items": [{"sku": "GAY-ACEH", "qty": 1}], "gross_amount": "80000.00"}');`,
      hiddenNote:
        'Four more events wait there: a refund, one whose order already exists, a new checkout with two products, and one from an email that is not in `customers`.',
      hints: [
        'Three statements between `BEGIN` and `COMMIT`: first the orders, then their items, then the events.',
        "For the orders: `INSERT INTO orders (…) SELECT … FROM webhook_events e JOIN …`, and `ON CONFLICT (idempotency_key) DO NOTHING` at the end. `e.payload #>> '{customer,email}'` is the email as text. Cast the amount with `::numeric`, because `::int` fails on the `.00`.",
        "For the items: `CROSS JOIN jsonb_array_elements(e.payload -> 'items') AS item` gives you one row per item, and `item ->> 'sku'` finds the product.",
        'The `UPDATE` comes last, because the other two look for events with `processed_at IS NULL`.',
        "The inserts skip an event without a customer. So the `UPDATE` has to ask whether the order is there: `AND EXISTS (SELECT 1 FROM orders WHERE idempotency_key = payload ->> 'order_id')`.",
      ],
      debrief:
        'You used JSONB, joins, a cast, an idempotency key and a transaction. If the server dies halfway, nothing is saved and the events are still waiting. You can also run the script again at any time, because it skips every order that is already there. An event only counts as processed once its order exists, so a payment from an unknown email stays on the list and doesn’t get lost.',
      accept: [
        `WITH new_order AS (
          INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key)
          SELECT c.id, r.id, 'paid', (payload ->> 'gross_amount')::numeric, payload ->> 'order_id'
          FROM webhook_events JOIN customers c ON c.email = payload -> 'customer' ->> 'email' JOIN roasteries r ON r.slug = payload ->> 'roastery'
          WHERE processed_at IS NULL AND payload @> '{"transaction_status": "settlement"}'
          ON CONFLICT DO NOTHING RETURNING id, idempotency_key
        ), new_items AS (
          INSERT INTO order_items SELECT o.id, p.id, x.qty, p.price_idr FROM new_order o JOIN webhook_events e ON e.payload ->> 'order_id' = o.idempotency_key, jsonb_to_recordset(e.payload -> 'items') AS x (sku text, qty int) JOIN products p ON p.sku = x.sku
        )
        UPDATE webhook_events SET processed_at = now()
        WHERE processed_at IS NULL AND payload @> '{"transaction_status": "settlement"}'
          AND payload ->> 'order_id' IN (SELECT idempotency_key FROM orders UNION ALL SELECT idempotency_key FROM new_order)`,
      ],
      reject: [
        // Wrong, because this marks every event as processed, even the one that got no order.
        `BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) SELECT c.id, r.id, 'paid', (e.payload ->> 'gross_amount')::numeric, e.payload ->> 'order_id' FROM webhook_events e JOIN customers c ON c.email = e.payload #>> '{customer,email}' JOIN roasteries r ON r.slug = e.payload ->> 'roastery' WHERE e.processed_at IS NULL AND e.payload ->> 'transaction_status' = 'settlement' ON CONFLICT (idempotency_key) DO NOTHING; INSERT INTO order_items (order_id, product_id, qty, unit_idr) SELECT o.id, p.id, (item ->> 'qty')::int, p.price_idr FROM webhook_events e JOIN orders o ON o.idempotency_key = e.payload ->> 'order_id' CROSS JOIN jsonb_array_elements(e.payload -> 'items') AS item JOIN products p ON p.sku = item ->> 'sku' WHERE e.processed_at IS NULL AND e.payload ->> 'transaction_status' = 'settlement' ON CONFLICT (order_id, product_id) DO NOTHING; UPDATE webhook_events SET processed_at = now() WHERE processed_at IS NULL AND payload ->> 'transaction_status' = 'settlement'; COMMIT;`,
        // This does the right work, but in three separate steps.
        `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) SELECT c.id, r.id, 'paid', (e.payload ->> 'gross_amount')::numeric, e.payload ->> 'order_id' FROM webhook_events e JOIN customers c ON c.email = e.payload #>> '{customer,email}' JOIN roasteries r ON r.slug = e.payload ->> 'roastery' WHERE e.processed_at IS NULL AND e.payload ->> 'transaction_status' = 'settlement' ON CONFLICT (idempotency_key) DO NOTHING; INSERT INTO order_items (order_id, product_id, qty, unit_idr) SELECT o.id, p.id, (item ->> 'qty')::int, p.price_idr FROM webhook_events e JOIN orders o ON o.idempotency_key = e.payload ->> 'order_id' CROSS JOIN jsonb_array_elements(e.payload -> 'items') AS item JOIN products p ON p.sku = item ->> 'sku' WHERE e.processed_at IS NULL AND e.payload ->> 'transaction_status' = 'settlement' ON CONFLICT (order_id, product_id) DO NOTHING; UPDATE webhook_events SET processed_at = now() WHERE processed_at IS NULL AND payload ->> 'transaction_status' = 'settlement' AND EXISTS ( SELECT 1 FROM orders WHERE idempotency_key = payload ->> 'order_id' );`,
        `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) SELECT c.id, r.id, 'paid', (e.payload ->> 'gross_amount')::numeric, e.payload ->> 'order_id' FROM webhook_events e JOIN customers c ON c.email = e.payload #>> '{customer,email}' JOIN roasteries r ON r.slug = e.payload ->> 'roastery' WHERE e.processed_at IS NULL AND e.payload ->> 'transaction_status' = 'settlement' ON CONFLICT (idempotency_key) DO NOTHING`,
        `BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (104, 1, 'paid', 90000, 'BEAN-99'); INSERT INTO order_items SELECT id, 1, 1, 90000 FROM orders WHERE idempotency_key = 'BEAN-99'; UPDATE webhook_events SET processed_at = now() WHERE id = 'evt_c44a'; COMMIT`,
        `BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) SELECT c.id, r.id, 'paid', (e.payload ->> 'gross_amount')::numeric, e.payload ->> 'order_id' FROM webhook_events e JOIN customers c ON c.email = e.payload #>> '{customer,email}' JOIN roasteries r ON r.slug = e.payload ->> 'roastery' WHERE e.processed_at IS NULL ON CONFLICT DO NOTHING; INSERT INTO order_items SELECT o.id, p.id, (item ->> 'qty')::int, p.price_idr FROM webhook_events e JOIN orders o ON o.idempotency_key = e.payload ->> 'order_id' CROSS JOIN jsonb_array_elements(e.payload -> 'items') AS item JOIN products p ON p.sku = item ->> 'sku' WHERE e.processed_at IS NULL ON CONFLICT DO NOTHING; UPDATE webhook_events SET processed_at = now() WHERE processed_at IS NULL; COMMIT`,
      ],
    }),
    drill({
      id: 'last-tickets-refunds',
      title: 'Ticket 2 · Refund rate per roastery',
      prompt: `For **every** roastery, return \`name\`, the number of refunded orders, and the refund rate in percent with one decimal: refunded ÷ (\`paid\` + \`shipped\` + \`refunded\`). A roastery without such orders gets \`NULL\` as its rate. Highest rate first, unknown rates last, then by name.`,
      starter: `SELECT r.name\nFROM roasteries r\n`,
      solution: `SELECT r.name,\n  count(o.id) FILTER (WHERE o.status = 'refunded') AS refunded,\n  round(100.0\n    * count(o.id) FILTER (WHERE o.status = 'refunded')\n    / nullif(count(o.id) FILTER (WHERE o.status <> 'pending'), 0), 1) AS rate\nFROM roasteries r\nLEFT JOIN orders o\n  ON o.roastery_id = r.id\nGROUP BY r.id\nORDER BY rate DESC NULLS LAST, r.name;`,
      ordered: true,
      hidden: `INSERT INTO roasteries (slug, name, city) VALUES ('arutala', 'Arutala Coffee', 'Semarang'), ('zamrud', 'Zamrud Coffee', 'Medan'); INSERT INTO orders (customer_id, roastery_id, status, total_idr) SELECT 101, id, 'pending', 90000 FROM roasteries WHERE slug = 'zamrud';`,
      hiddenNote: 'Two new roasteries joined: one has no orders at all, one has only a pending order.',
      hints: [
        'Keep every roastery: `LEFT JOIN`.',
        'Count with `FILTER`, and protect the division with `nullif(…, 0)`.',
        '`ORDER BY rate DESC NULLS LAST, r.name`',
      ],
      debrief:
        'Without `nullif`, a single roastery without orders stops the whole query with "division by zero", so you would notice that one. If you forget the left join, a `FILTER`, the `100.0` or `NULLS LAST`, you still get a report, only a wrong one.',
      accept: [
        `SELECT name, coalesce(refunded, 0), rate FROM roasteries r LEFT JOIN LATERAL (SELECT sum((status = 'refunded')::int) AS refunded, round(avg((status = 'refunded')::int) FILTER (WHERE status <> 'pending') * 100, 1) AS rate FROM orders WHERE roastery_id = r.id) x ON true ORDER BY rate DESC NULLS LAST, name`,
      ],
      reject: [
        `SELECT r.name, count(o.id) FILTER (WHERE o.status = 'refunded') AS refunded, round(100.0 * count(o.id) FILTER (WHERE o.status = 'refunded') / nullif(count(o.id), 0), 1) AS rate FROM roasteries r LEFT JOIN orders o ON o.roastery_id = r.id GROUP BY r.id ORDER BY rate DESC NULLS LAST, r.name`,
        `SELECT r.name, count(o.id) FILTER (WHERE o.status = 'refunded') AS refunded, round(100.0 * count(o.id) FILTER (WHERE o.status = 'refunded') / nullif(count(o.id) FILTER (WHERE o.status <> 'pending'), 0), 1) AS rate FROM roasteries r JOIN orders o ON o.roastery_id = r.id GROUP BY r.id ORDER BY rate DESC NULLS LAST, r.name`,
      ],
    }),
    drill({
      id: 'last-tickets-retention',
      title: 'Ticket 3 · Who came back within two weeks?',
      prompt: `For each customer who has ordered (any status), return \`email\`, the \`id\` of their **first** order, and \`came_back\`: true when their **second** order was placed within 14 days of the first. Sort by email.`,
      starter: `WITH numbered AS (\n  SELECT customer_id, id, created_at\n  FROM orders\n)\nSELECT * FROM numbered;`,
      solution: `WITH ordered AS (\n  SELECT customer_id, id, created_at,\n    row_number() OVER w AS n,\n    lead(created_at) OVER w AS next_at\n  FROM orders\n  WINDOW w AS (PARTITION BY customer_id ORDER BY created_at, id)\n)\nSELECT c.email, f.id,\n  coalesce(f.next_at <= f.created_at + interval '14 days', false) AS came_back\nFROM ordered f\nJOIN customers c\n  ON c.id = f.customer_id\nWHERE f.n = 1\nORDER BY c.email;`,
      ordered: true,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, created_at) VALUES (104, 1, 'paid', 90000, '2026-11-05T00:00:00Z'); UPDATE orders SET created_at = '2026-10-01T00:00:00Z' WHERE id = 5013;`,
      hiddenNote:
        'One customer there has only a single order, and Nadia has an earlier first order than the ids suggest.',
      hints: [
        '`lead(created_at)` looks at the next order of the same customer.',
        'Keep only the first order with `row_number() = 1`, one level up.',
        'A missing second order gives `NULL`. `coalesce(…, false)` turns it into an answer.',
      ],
      debrief:
        'The window picks the first order of each customer, and `lead` puts the date of the second one next to it.',
      accept: [
        `SELECT c.email, f.id, EXISTS (SELECT 1 FROM orders x WHERE x.customer_id = c.id AND x.id <> f.id AND x.created_at <= f.created_at + interval '14 days') FROM customers c CROSS JOIN LATERAL (SELECT id, created_at FROM orders WHERE customer_id = c.id ORDER BY created_at, id LIMIT 1) f ORDER BY 1`,
      ],
      reject: [
        `SELECT c.email, min(o.id), count(*) > 1 FROM orders o JOIN customers c ON c.id = o.customer_id GROUP BY c.email ORDER BY 1`,
        `WITH ordered AS (SELECT customer_id, id, created_at, row_number() OVER w AS n, lead(created_at) OVER w AS next_at FROM orders WINDOW w AS (PARTITION BY customer_id ORDER BY id)) SELECT c.email, f.id, coalesce(f.next_at <= f.created_at + interval '14 days', false) FROM ordered f JOIN customers c ON c.id = f.customer_id WHERE f.n = 1 ORDER BY c.email`,
      ],
    }),
    text(`
## Ten questions

They come from all over the guide, in a different order on every visit. If you get one wrong, you get a hint and a link to the place where it was explained.
`),
    {
      t: 'questions',
      mix: true,
      perfect: 'A perfect score. Cake for everyone!',
      items: [
        {
          id: 'alias',
          read: 'grouping/which-clause-runs-first',
          q: '`SELECT total_idr / 1000 AS thousands FROM orders WHERE thousands > 100` fails. Why?',
          options: [
            { text: '`WHERE` runs before `SELECT` names `thousands`', ok: true },
            {
              text: 'Aliases must be written in double quotes',
              hint: 'Quotes are only needed for unusual names. At which step does the name `thousands` come into being?',
            },
            {
              text: 'An `INT` cannot be compared with a number',
              hint: 'It can. Does the name `thousands` exist yet at that point?',
            },
          ],
          why: '`thousands` gets its name in the `SELECT` step, and by then `WHERE` has already filtered the rows.',
          proof: {
            sql: `SELECT total_idr / 1000 AS thousands FROM orders WHERE thousands > 100`,
            is: 'error: column "thousands" does not exist',
          },
        },
        {
          id: 'three-times-two',
          read: 'fan-out/watch-one-row-become-four',
          q: 'An order has 3 items and 2 shipments. You join both to `orders` and take `sum(o.total_idr)`. The total is…',
          options: [
            {
              text: 'right, because the order is stored only once',
              hint: 'It is stored once. How often does it appear after the two joins?',
            },
            {
              text: 'five times too big, one per joined row',
              hint: 'That would be the two lists added together. With how many shipments is each item paired?',
            },
            { text: 'six times too big, one per combination', ok: true },
          ],
          why: 'The two lists are multiplied: 3 × 2 rows, and each one carries the full total.',
        },
        {
          id: 'not-in',
          read: 'nulls/top',
          q: '`WHERE id NOT IN (SELECT customer_id FROM opt_outs)` returns nothing at all. What is in the subquery?',
          options: [
            {
              text: 'Every single customer id',
              hint: 'That is possible, but unlikely. Which single value would be enough?',
            },
            { text: 'At least one `NULL`', ok: true },
            {
              text: 'Duplicate customer ids',
              hint: 'Duplicates change nothing for `IN` and `NOT IN`. Which value makes every comparison unknown?',
            },
          ],
          why: 'Comparing an id with an unknown value gives "unknown", so Postgres can’t say of any customer that they are not on the list.',
          proof: { sql: `SELECT id FROM customers WHERE id NOT IN (SELECT customer_id FROM opt_outs)`, is: '' },
        },
        {
          id: 'webhook-twice',
          read: 'transactions/make-a-retry-harmless',
          q: 'The same payment webhook arrives twice in one millisecond. What guarantees a single order?',
          options: [
            {
              text: 'A `SELECT` first, to see whether it exists',
              hint: 'What if both requests look before either of them writes?',
            },
            {
              text: 'Wrapping the handler in `BEGIN … COMMIT`',
              hint: 'Two transactions can run side by side. What would make these two collide?',
            },
            { text: 'A `UNIQUE` key together with `ON CONFLICT`', ok: true },
          ],
          why: 'The unique index lets one insert through. With `ON CONFLICT`, the other one does nothing instead of failing.',
        },
        {
          id: 'plain-index',
          read: 'indexes/write-conditions-the-index-can-use',
          q: 'Which condition can use a plain index on `created_at`?',
          options: [
            { text: "`created_at >= '2026-11-01'`", ok: true },
            {
              text: "`created_at::date = '2026-11-01'`",
              hint: 'The cast makes something new out of the column. Is the index sorted by that?',
            },
            {
              text: '`extract(month FROM created_at) = 11`',
              hint: 'Is the index sorted by the time, or by the number of the month?',
            },
          ],
          why: 'The column itself is compared with a value, so Postgres can search the sorted index. A cast or a function around the column prevents that.',
        },
        {
          id: 'wrong-estimate',
          read: 'explain/when-the-estimate-is-wrong',
          q: 'In `EXPLAIN ANALYZE` you read `rows=1` in the first bracket and `rows=400000` in the second. What do you do first?',
          options: [
            {
              text: 'Add an index on the filtered column',
              hint: 'Perhaps later. As long as the planner expects one row, will it choose a good plan?',
            },
            { text: 'Run `ANALYZE` on the table', ok: true },
            {
              text: 'Give the query more `work_mem`',
              hint: 'This helps sorts and hashes that spill to disk. Where does the planner get its estimate from?',
            },
          ],
          why: 'When an estimate is this far off, old statistics are the first suspect. Fresh ones often fix the plan by themselves.',
        },
        {
          id: 'frozen-shop',
          read: 'migrations/how-a-tiny-change-takes-the-site-down',
          q: 'A quick `ALTER TABLE … ADD COLUMN` freezes the shop. What is the most likely reason?',
          options: [
            {
              text: 'It rewrites all rows to add the column',
              hint: 'Not since Postgres 11, unless the default differs per row. What does the `ALTER` need before it can start?',
            },
            { text: 'It waits behind a long transaction', ok: true },
            {
              text: 'It has to rebuild every index of the table',
              hint: 'A new column doesn’t touch the existing indexes. Who might be using the table at that moment?',
            },
          ],
          why: 'The `ALTER` waits for the long transaction, and everybody else waits behind the `ALTER`. With a `lock_timeout` it gives up instead.',
        },
        {
          id: 'bigint-string',
          read: 'writes/extra-from-typescript',
          q: 'Why does `pg` return a `BIGINT` as a string?',
          options: [
            {
              text: 'Strings are faster to send over the network',
              hint: 'Speed has nothing to do with it. What happens to very large numbers in JavaScript?',
            },
            {
              text: 'Postgres stores a `BIGINT` as text internally',
              hint: 'It is stored as 8 bytes of binary. On which side is the problem, then?',
            },
            { text: 'A JavaScript number cannot hold them all', ok: true },
          ],
          why: 'Above 9,007,199,254,740,991, a JavaScript number can no longer tell neighbouring integers apart. A string keeps every digit.',
        },
        {
          id: 'last-bag',
          read: 'transactions/dont-sell-the-same-bag-twice',
          q: 'You must sell the last bag exactly once. Which statement is safe?',
          options: [
            { text: '`UPDATE … SET bags = bags - 1 WHERE bags > 0`', ok: true },
            {
              text: '`SELECT bags`, then `UPDATE … SET bags = $1`',
              hint: 'What if another buyer reads the same number between your two statements?',
            },
            {
              text: '`UPDATE … SET bags = greatest(bags - 1, 0)`',
              hint: 'The stock never goes below zero. But what are the two buyers told?',
            },
          ],
          why: 'The check and the change happen under one row lock. The second buyer’s `UPDATE` changes zero rows, so your code knows that the bag is gone.',
        },
        {
          id: 'real-backup',
          read: 'operations/test-your-backups',
          q: 'Which of these is a backup you can rely on?',
          options: [
            {
              text: 'A read replica in another data centre',
              hint: 'What does the replica do when somebody deletes the wrong rows?',
            },
            { text: 'A base backup and WAL archive that you restored last month', ok: true },
            { text: 'A nightly `pg_dump` that nobody has opened', hint: 'How do you know that it works?' },
          ],
          why: 'It can take you back to any second the archive covers, and you know that it works, because you have tried it.',
        },
      ],
    },
    text(`
## The checklist for Monday

Pilots go through a checklist before every flight, also after twenty years in the job. Keep this one at hand, and give the new developers the link.
`),
    {
      t: 'table',
      caption: 'Kedai’s house rules for Postgres',
      head: ['When you…', 'Always', 'Read again'],
      rows: [
        [
          'create a table',
          '`BIGINT` identity, `TIMESTAMPTZ`, money in whole rupiah, `NOT NULL`, an index on every foreign key',
          '{ep:schema}',
        ],
        ['put input into SQL', 'Bind parameters for values, an allowlist for names', '{ep:search}'],
        ['add up money after a join', 'Total first, join second', '{ep:fan-out}'],
        ['exclude a list', '`NOT EXISTS`', '{ep:nulls}'],
        ['group by day', 'Name the time zone', '{ep:reports}'],
        ['receive a webhook', 'Unique key and `ON CONFLICT`', '{ep:transactions}'],
        ['change a shared number', 'Check and change in one `UPDATE`', '{ep:locks}'],
        ['ship a new query', 'Read its `EXPLAIN ANALYZE` on real amounts of data', '{ep:explain}'],
        ['migrate', '`lock_timeout`, `CONCURRENTLY`, `NOT VALID`, small batches', '{ep:migrations}'],
        ['go live', 'Own role, timeouts, a restored backup', '{ep:operations}'],
      ],
    },
    idea(
      'What to do tomorrow',
      `Take one slow or strange query from your own project. Run \`EXPLAIN ANALYZE\` on it, find the line where the estimate and the real count are furthest apart, and explain it to a colleague. Then come back to the practice page in a few days and see which drills you can still solve.`,
    ),
    docs(
      ['The PostgreSQL documentation', 'https://www.postgresql.org/docs/current/index.html'],
      ['Use The Index, Luke', 'https://use-the-index-luke.com/'],
      ['The Postgres wiki: Don’t Do This', 'https://wiki.postgresql.org/wiki/Don%27t_Do_This'],
    ),
  ],
})
