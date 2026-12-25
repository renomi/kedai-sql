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
  id: 'transactions',
  n: 11,
  title: 'UPSERT and transactions: surviving retries and crashes',
  part: 'busy-days',
  roast: 'dark',
  question: 'What happens when the same request arrives twice, or dies halfway?',
  goals: ['Make a retry harmless', 'Group writes that belong together', 'Lose no work when the server crashes'],
  blocks: [
    message(
      'tari',
      '#packing · Thursday, 11:40 AM',
      `Midtrans reported the same payment **three times** in a quarter of an hour, and our printer made three shipping labels for one order.
      And Putri writes that she has paid, but we have no order from her at all.`,
    ),
    text(`
You text "Can you pick up the kids at four?" and hear nothing back. Maybe your message got lost, maybe the answer did, so you send it again.

Midtrans, which handles Kedai's payments, has the same problem. It reports every payment to your server in a message called a webhook. If no answer comes back, Midtrans can't tell whether the message arrived, so it sends the same message again. Your handler can also crash between two writes. You can't prevent either, so your code has to cope with both.

## Make a retry harmless

An operation is [[idempotency|idempotent]] when running it twice leaves the same result as running it once. To get there, give each request a unique key and put a \`UNIQUE\` constraint on it. Postgres then refuses the second one.

Our checkout gives every payment its own code, such as \`BEAN-99\`. Midtrans sends that code back in the webhook as \`order_id\`, and we store it as \`idempotency_key\`.
`),
    example({
      id: 'on-conflict',
      title: 'The same webhook, twice',
      presets: [
        {
          label: 'Plain INSERT',
          sql: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (104, 1, 'paid', 90000, 'BEAN-99');\n\n-- Midtrans did not get an answer in time, so it tries again\nINSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (104, 1, 'paid', 90000, 'BEAN-99');`,
          fails: true,
          note: 'The constraint prevented a second order. But now your handler throws and answers with a 500. Midtrans takes that as a failed message and sends it once more.',
        },
        {
          label: 'DO NOTHING',
          sql: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (101, 1, 'paid', 145000, 'BEAN-01')\nON CONFLICT (idempotency_key) DO NOTHING\nRETURNING id;`,
          note: 'There is no error, and you get no row back either, because nothing was inserted. When your code sees that empty result, it knows that the order exists already.',
        },
        {
          label: 'DO UPDATE',
          sql: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (101, 1, 'paid', 145000, 'BEAN-01')\nON CONFLICT (idempotency_key) DO UPDATE\n  SET attempts = orders.attempts + 1\nRETURNING id, attempts;`,
          note: 'This inserts the row, or changes the one that is already there. It is called an [[upsert]]. Inside `DO UPDATE`, `EXCLUDED` is the row you tried to insert.',
        },
        {
          label: 'DO SELECT (19)',
          sql: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (101, 1, 'paid', 145000, 'BEAN-01')\nON CONFLICT (idempotency_key) DO SELECT\nRETURNING id, status, attempts;`,
          note: 'New in Postgres 19: you get the existing row back without changing it. Before that, people wrote a pointless `DO UPDATE` just to get the id back.',
        },
      ],
    }),
    comparison({
      id: 'check-then-insert',
      title: 'Looking first does not help',
      weaker: {
        tag: 'A race in three lines',
        still: true,
        sql: `-- request A                          -- request B, 1 ms later\nSELECT id FROM orders                 SELECT id FROM orders\n  WHERE idempotency_key = 'BEAN-99';    WHERE idempotency_key = 'BEAN-99';\n-- nothing found                      -- nothing found either\nINSERT INTO orders …                  INSERT INTO orders …`,
      },
      better: {
        tag: 'The index decides',
        sql: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (104, 1, 'paid', 90000, 'BEAN-99')\nON CONFLICT (idempotency_key) DO NOTHING\nRETURNING id;`,
      },
      why: `In a browser tab, your code is the only one touching its data. On a server, a second request can arrive between your \`SELECT\` and your \`INSERT\`, and then both requests find nothing and both insert. A unique index lets exactly one insert through, however many arrive at once.`,
    }),
    text(`
## All or nothing

Accepting Putri's payment takes three writes: create the order, add its items, mark the event as processed. If the server dies after the first, you have an order that nobody will pack. A [[transaction]] ties the three together: after \`COMMIT\` all of them exist, and until then none of them do.
`),
    example({
      id: 'transaction',
      title: 'Find Putri’s order',
      presets: [
        {
          label: 'What got lost',
          sql: `SELECT e.id, e.payload ->> 'order_id' AS order_id,\n  e.payload #>> '{customer,email}' AS email\nFROM webhook_events e\nWHERE e.processed_at IS NULL;`,
          note: 'So Midtrans did report Putri’s payment. The handler saved the event and crashed before it created the order. Nothing is lost, because the raw event is stored first.',
        },
        {
          label: 'Repair it',
          sql: `BEGIN;\n\nWITH new_order AS (\n  INSERT INTO orders\n    (customer_id, roastery_id, bean, status, total_idr, idempotency_key)\n  VALUES (104, 1, 'Bali Kintamani', 'paid', 90000, 'BEAN-99')\n  ON CONFLICT (idempotency_key) DO NOTHING\n  RETURNING id\n)\nINSERT INTO order_items (order_id, product_id, qty, unit_idr)\nSELECT id, 1, 1, 90000 FROM new_order;\n\nUPDATE webhook_events SET processed_at = now()\nWHERE id = 'evt_c44a' AND processed_at IS NULL;\n\nCOMMIT;\n\nSELECT o.status, i.product_id, i.qty\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nWHERE o.idempotency_key = 'BEAN-99';`,
          note: 'You can run this again without harm. The second time, the key is taken, so it inserts no items and updates no event.',
        },
        {
          label: 'Fails halfway',
          sql: `BEGIN;\nUPDATE inventory SET bags = bags - 1 WHERE product_id = 1;\nINSERT INTO order_items (order_id, product_id, qty, unit_idr)\nVALUES (5001, 999, 1, 90000);          -- no such product\nUPDATE inventory SET bags = 0;         -- refused: the transaction is broken\nCOMMIT;                                -- becomes a ROLLBACK\n\nSELECT bags FROM inventory WHERE product_id = 1;`,
          fails: true,
          ask: 'The first `UPDATE` worked. Is one bag gone at the end?',
          note: 'No, there are still 12 bags. After an error, Postgres refuses everything until the transaction ends, and even a `COMMIT` rolls it back.',
        },
      ],
    }),
    text(`
## What a rollback can't undo

\`ROLLBACK\` takes back rows. It can't take back a label that was printed or an email that was sent. So when should the handler print?

- **Before the commit**: if the transaction then fails, you have a label for an order that doesn't exist.
- **After the commit**: if the server dies in between, you have an order without a label. A second webhook doesn't help, because your handler finds the order already there.

The way out is to save the work as a row, in the same transaction as the order. A separate worker reads that table, prints the label and marks the row as done. If the worker crashes, the row is still there. This is called an [[outbox]], and {ep:locks} builds the worker.
`),
    example({
      id: 'outbox',
      title: 'The order and its label, saved together',
      setup: `CREATE TABLE label_jobs (
  order_id   BIGINT PRIMARY KEY REFERENCES orders (id),
  printed_at TIMESTAMPTZ
);`,
      presets: [
        {
          label: 'First webhook',
          sql: `WITH new_order AS (\n  INSERT INTO orders (customer_id, roastery_id,\n    status, total_idr, idempotency_key)\n  VALUES (104, 1, 'paid', 90000, 'BEAN-99')\n  ON CONFLICT (idempotency_key) DO NOTHING\n  RETURNING id\n)\nINSERT INTO label_jobs (order_id)\nSELECT id FROM new_order;\n\nSELECT order_id, printed_at FROM label_jobs;`,
          note: 'The order and its job are written by one statement, so you always get both or neither. `printed_at` is still empty, which tells the worker that there is something to print. (This example first creates the table `label_jobs`.)',
        },
        {
          label: 'The same one again',
          sql: `INSERT INTO orders (customer_id, roastery_id,\n  status, total_idr, idempotency_key)\nVALUES (104, 1, 'paid', 90000, 'BEAN-99');\nINSERT INTO label_jobs (order_id)\nSELECT id FROM orders WHERE idempotency_key = 'BEAN-99';\n\n-- Midtrans tries again\nWITH new_order AS (\n  INSERT INTO orders (customer_id, roastery_id,\n    status, total_idr, idempotency_key)\n  VALUES (104, 1, 'paid', 90000, 'BEAN-99')\n  ON CONFLICT (idempotency_key) DO NOTHING\n  RETURNING id\n)\nINSERT INTO label_jobs (order_id)\nSELECT id FROM new_order;\n\nSELECT count(*) AS labels_to_print FROM label_jobs;`,
          ask: 'The first webhook has saved the order and the job. How many jobs are there after the second one?',
          note: 'Still one. No order was inserted, so `new_order` is empty, and no job is added either.',
        },
      ],
    }),
    text(`
## Don't sell the same bag twice

There is one bag left, and two people press "Buy" at the same moment. If your code reads the number, subtracts one and writes it back, two buyers can both read the same number. {ep:locks} shows step by step how that goes wrong. The way around it is to check and change the number in one statement.
`),
    example({
      id: 'guarded-update',
      title: 'The last bag of Toraja Sapan',
      presets: [
        {
          label: 'Guard in WHERE',
          sql: `UPDATE inventory\nSET bags = bags - 1\nWHERE product_id = 7 AND bags > 0\nRETURNING bags;\n\nUPDATE inventory\nSET bags = bags - 1\nWHERE product_id = 7 AND bags > 0\nRETURNING bags;`,
          note: 'The first buyer gets the bag. The second one gets zero rows back, and your code can answer "sold out".',
        },
        {
          label: 'Safety net',
          sql: `UPDATE inventory SET bags = bags - 5\nWHERE product_id = 7;`,
          fails: true,
          note: 'If somebody forgets the guard, `CHECK (bags >= 0)` still refuses. You want both, because the guard gives the customer a friendly answer and the constraint covers the code that forgot it.',
        },
        {
          label: 'Old and new',
          sql: `UPDATE products\nSET price_idr = price_idr + 10000\nWHERE roastery_id = 4\nRETURNING name, old.price_idr AS was, new.price_idr AS is_now;`,
          note: 'Since Postgres 18, `RETURNING` can show the row before and after the change, which is handy for an audit log.',
        },
      ],
    }),
    idea(
      'What if the customer has paid and the stock is gone?',
      `Don't roll back the order. You did receive the money, so there has to be a record of it. Save the order as \`paid\`, and let a person or a job refund it or restock. A transaction should only hold things that must be true *together*, and "we received money" is true whether or not there is a bag left.`,
    ),
    {
      t: 'snippet',
      id: 'with-transaction',
      title: 'A small transaction helper',
      md: `Every statement of a transaction must use the **same connection**. \`pool.query()\` may pick a different one each time, so check out a client. Don't wait for another service, such as Midtrans or your email provider, while a transaction is open, because the transaction holds its locks the whole time.`,
    },
    checkYourself(
      {
        id: 'second-label',
        read: 'make-a-retry-harmless',
        q: 'Your handler runs `INSERT … ON CONFLICT DO NOTHING RETURNING id`. The same webhook arrives twice. How does the handler notice that the second one is a repeat?',
        options: [
          { text: 'It gets no row back', ok: true },
          {
            text: 'It gets an error',
            hint: 'A plain `INSERT` would fail. With `DO NOTHING`, the statement succeeds. What is different about its result?',
          },
          {
            text: 'It gets the id of the old order',
            hint: '`RETURNING` reports the rows that this statement wrote. Did it write one?',
          },
        ],
        why: 'Nothing was inserted, so `RETURNING` has nothing to report. An empty result tells your code that the order was there already.',
        proof: {
          sql: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-01') ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
          is: '',
        },
      },
      {
        id: 'lost-label',
        read: 'what-a-rollback-cant-undo',
        q: 'Your handler saves the order, commits, and then prints the shipping label. This time the server dies right after the commit. Midtrans sends the webhook again. What happens to the label?',
        options: [
          { text: 'It is never printed', ok: true },
          {
            text: 'It is printed on the second try',
            hint: 'The second try inserts the order again. What does it get back, and what does the handler make of that?',
          },
          { text: 'It is printed twice', hint: 'How often did the handler get as far as the printer?' },
        ],
        why: 'The second try finds the order already there, so the handler thinks that all the work is done. If you save a label job in the same transaction as the order, the job survives the crash, and a worker prints it later.',
      },
      {
        id: 'look-first',
        read: 'make-a-retry-harmless',
        q: 'A handler looks for the order first and only inserts it if it isn’t there. This works in every test. Why can it still create two orders in production?',
        options: [
          { text: 'Two requests can both look before either of them inserts', ok: true },
          {
            text: 'With many orders, the `SELECT` becomes too slow',
            hint: 'Even if it takes a tenth of a millisecond, what can happen in that time?',
          },
          {
            text: 'The `SELECT` may read an old copy of the table',
            hint: 'It sees everything that was saved before it started. What hasn’t been saved yet at that moment?',
          },
        ],
        why: 'There is a gap between the look and the insert, and a second request can slip into it. A unique index leaves no gap: it lets one insert through and stops the other.',
      },
      {
        id: 'ignored-error',
        read: 'all-or-nothing',
        q: 'A transaction has three statements, and the second one fails. Your code ignores the error, runs the third and sends `COMMIT`. What is saved?',
        options: [
          { text: 'Nothing', ok: true },
          { text: 'The first statement', hint: 'What does `COMMIT` do in a transaction that has already failed?' },
          {
            text: 'The first and the third statement',
            hint: 'After an error, does Postgres still carry out the next statement?',
          },
        ],
        why: 'After the error, Postgres refuses every statement until the transaction ends, and the `COMMIT` turns into a `ROLLBACK`. So the first statement is undone as well.',
        proof: {
          sql: `BEGIN; UPDATE inventory SET bags = 0 WHERE product_id = 1; SELECT 1 / 0; UPDATE inventory SET bags = 5 WHERE product_id = 1; COMMIT; SELECT bags FROM inventory WHERE product_id = 1`,
          is: '12',
        },
      },
      {
        id: 'coupon-limit',
        read: 'dont-sell-the-same-bag-twice',
        q: 'A coupon may be used 100 times. Which statement counts a use and keeps to the limit, even with many checkouts at once?',
        options: [
          { text: '`UPDATE … SET used = used + 1 WHERE id = 1 AND used < 100`', ok: true },
          {
            text: '`UPDATE … SET used = used + 1 WHERE id = 1`',
            hint: 'It counts every use correctly. What stops number 101?',
          },
          {
            text: '`SELECT used …`, then `UPDATE … SET used = $1`',
            hint: 'Two checkouts read 99 at the same moment. What does each of them write?',
          },
        ],
        why: 'It checks and changes the number in one statement. For checkout number 101 it changes zero rows, and your code can say that the coupon is used up.',
      },
      {
        id: 'slow-email',
        read: 'what-a-rollback-cant-undo',
        q: 'A handler opens a transaction, takes a bag out of the stock, waits for the email provider to send the receipt, and commits. What is the danger?',
        options: [
          { text: 'It holds its locks while it waits', ok: true },
          {
            text: 'An open transaction can’t reach other services',
            hint: 'Your code can call whatever it likes. But what does Postgres keep for you until you commit?',
          },
          {
            text: 'The bag could be taken out twice',
            hint: 'One transaction changes the stock once. But if the provider takes 30 seconds, who else might want the same row?',
          },
        ],
        why: 'As long as the transaction is open, everybody else who buys the same product waits for the email provider too. Save an email job in the transaction, commit, and let a worker send it.',
      },
    ),
    yourTurn,
    drill({
      id: 'transactions',
      title: 'A delivery arrives',
      prompt: `The truck brings **10 bags of product 7** and **24 bags of product 9**. Product 9 is new and has no row in \`inventory\` yet. Write **one** statement that adds to the stock where a row exists and creates it where it does not.`,
      setup: `INSERT INTO products (id, roastery_id, sku, name, price_idr)
OVERRIDING SYSTEM VALUE
VALUES (9, 2, 'KOT-WAMENA', 'Papua Wamena', 105000);`,
      starter: `INSERT INTO inventory (product_id, bags)\nVALUES (7, 10), (9, 24);`,
      solution: `INSERT INTO inventory (product_id, bags)\nVALUES (7, 10), (9, 24)\nON CONFLICT (product_id) DO UPDATE\nSET bags = inventory.bags + EXCLUDED.bags;`,
      probe: `SELECT product_id, bags FROM inventory ORDER BY product_id`,
      hidden: `UPDATE inventory SET bags = 3 WHERE product_id = 7; INSERT INTO inventory VALUES (9, 1);`,
      hiddenNote: 'The stock there starts from different numbers, and product 9 already has a row.',
      hints: [
        'Add `ON CONFLICT (product_id) DO UPDATE SET …`.',
        'The old value is `inventory.bags`. The value you tried to insert is `EXCLUDED.bags`.',
      ],
      debrief:
        'This is safe under load but it is **not** idempotent: running it twice adds the bags twice. A real warehouse stores each delivery with its own unique number and adds the stock in the same transaction.',
      accept: [
        `MERGE INTO inventory i USING (VALUES (7, 10), (9, 24)) AS d (product_id, bags) ON d.product_id = i.product_id WHEN MATCHED THEN UPDATE SET bags = i.bags + d.bags WHEN NOT MATCHED THEN INSERT (product_id, bags) VALUES (d.product_id, d.bags)`,
      ],
      reject: [
        `INSERT INTO inventory (product_id, bags) VALUES (7, 10), (9, 24) ON CONFLICT (product_id) DO UPDATE SET bags = EXCLUDED.bags`,
        `INSERT INTO inventory (product_id, bags) VALUES (7, 10), (9, 24) ON CONFLICT DO NOTHING`,
      ],
    }),
    drill({
      id: 'order-and-receipt',
      title: 'One order, one receipt',
      prompt: `Midtrans reports a payment for \`BEAN-21\`: Nadia (customer \`101\`) has bought again, for **Rp 145.000** from roastery \`1\`. Save the order as \`paid\`, and put a \`receipt\` job for her into \`email_jobs\`. The receipt for her last order is already in that table.

Midtrans may send the same webhook again. When it does, there must still be only one order \`BEAN-21\` with one receipt, and no error. If the server stops halfway, there must never be an order without its receipt job.`,
      starter: `INSERT INTO orders\n  (customer_id, roastery_id, status, total_idr, idempotency_key)\nVALUES (101, 1, 'paid', 145000, 'BEAN-21');\n\nINSERT INTO email_jobs (customer_id, template)\nVALUES (101, 'receipt');`,
      solution: `WITH new_order AS (\n  INSERT INTO orders\n    (customer_id, roastery_id, status, total_idr, idempotency_key)\n  VALUES (101, 1, 'paid', 145000, 'BEAN-21')\n  ON CONFLICT (idempotency_key) DO NOTHING\n  RETURNING customer_id\n)\nINSERT INTO email_jobs (customer_id, template)\nSELECT customer_id, 'receipt' FROM new_order;`,
      probe: `SELECT\n  (SELECT concat_ws(', ', customer_id, roastery_id, status, total_idr) FROM orders WHERE idempotency_key = 'BEAN-21') AS "order BEAN-21",\n  (SELECT count(*) FROM email_jobs WHERE customer_id = 101 AND template = 'receipt') AS "receipts for Nadia"`,
      atomic: true,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21'); INSERT INTO email_jobs (customer_id, template, status) VALUES (101, 'receipt', 'sent');`,
      hiddenNote: 'The webhook has already been there once, and the receipt has been sent.',
      hints: [
        '`ON CONFLICT (idempotency_key) DO NOTHING` takes care of the order.',
        'The job should only be created if the order is new. What does `RETURNING` give you when nothing was inserted?',
        'Put the first `INSERT` into a `WITH new_order AS (…)`, and write `INSERT INTO email_jobs … SELECT … FROM new_order`.',
      ],
      debrief:
        'Both rows are saved in one statement, so there is never an order without its receipt job. The second webhook inserts nothing, `new_order` is empty, and so nobody gets a second email.',
      accept: [
        `BEGIN; WITH n AS (INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT DO NOTHING RETURNING id) INSERT INTO email_jobs (customer_id, template) SELECT 101, 'receipt' FROM n; COMMIT;`,
        `DO $$ BEGIN INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT DO NOTHING; IF FOUND THEN INSERT INTO email_jobs (customer_id, template) VALUES (101, 'receipt'); END IF; END $$`,
        `BEGIN; INSERT INTO email_jobs (customer_id, template) SELECT 101, 'receipt' WHERE NOT EXISTS (SELECT 1 FROM orders WHERE idempotency_key = 'BEAN-21'); INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT DO NOTHING; COMMIT;`,
      ],
      reject: [
        `BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT (idempotency_key) DO NOTHING; INSERT INTO email_jobs (customer_id, template) VALUES (101, 'receipt'); COMMIT;`,
        `INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT (idempotency_key) DO NOTHING`,
        // Wrong, because any older receipt would stop the new one.
        `BEGIN; INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT DO NOTHING; INSERT INTO email_jobs (customer_id, template) SELECT 101, 'receipt' WHERE NOT EXISTS (SELECT 1 FROM email_jobs WHERE customer_id = 101 AND template = 'receipt'); COMMIT;`,
        // This writes the right rows, but a crash between the two statements loses the order.
        `INSERT INTO email_jobs (customer_id, template) SELECT 101, 'receipt' WHERE NOT EXISTS (SELECT 1 FROM orders WHERE idempotency_key = 'BEAN-21'); INSERT INTO orders (customer_id, roastery_id, status, total_idr, idempotency_key) VALUES (101, 1, 'paid', 145000, 'BEAN-21') ON CONFLICT DO NOTHING;`,
      ],
    }),
    docs(
      ['INSERT … ON CONFLICT', 'https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT'],
      ['Tutorial: transactions', 'https://www.postgresql.org/docs/current/tutorial-transactions.html'],
      ['RETURNING', 'https://www.postgresql.org/docs/current/dml-returning.html'],
      ['Midtrans: handling notifications', 'https://docs.midtrans.com/reference/handle-notifications'],
    ),
  ],
})
