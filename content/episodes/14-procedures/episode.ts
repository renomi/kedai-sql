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

const PRICE_HISTORY = `CREATE TABLE price_history (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products (id),
  old_price INT NOT NULL,
  new_price INT NOT NULL
);`

const STOCK_MOVEMENTS = `CREATE TABLE stock_movements (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id BIGINT NOT NULL REFERENCES products (id),
  delta INT NOT NULL,
  reason TEXT NOT NULL
);`

export default episode({
  id: 'procedures',
  n: 14,
  title: 'Triggers and stored procedures: rules inside the database',
  part: 'busy-days',
  roast: 'dark',
  question: 'How does the database enforce a rule no matter who writes to it?',
  goals: [
    'Write a SQL or PL/pgSQL function',
    'Log and guard changes with a trigger',
    'Know when to use a stored procedure vs TypeScript',
  ],
  blocks: [
    message(
      'maya',
      '#general · month 7',
      `The price of *Bali Kintamani* has changed **twice** this week, and nobody can tell me who did it or what it was before. I change prices on the admin page, Bima's import script does it when a roastery sends a new list, and now and then one of us fixes one by hand in SQL.
      Bima's refund script also put two bags back into the stock and forgot to write it down. Can't the database keep track of this by itself, whoever writes to it?`,
    ),
    text(`
## Functions: a small helper inside SQL

A [[Function|function]] is like a button on a calculator: you put values in, and a result comes out. You have used many that come with Postgres, such as \`count\` and \`now\`. With \`CREATE FUNCTION\` you add your own, and then you can use it wherever a value may stand: in \`SELECT\`, in \`WHERE\`, or in the access rules of {ep:operations}.

You can write the body in two languages. \`LANGUAGE sql\` holds a normal query. \`LANGUAGE plpgsql\` is PL/pgSQL, the small programming language of Postgres, and adds variables, \`IF\`, loops and error handling. Start with SQL and change to PL/pgSQL when you need one of these.
`),
    example({
      id: 'sql-vs-plpgsql',
      title: 'Write your own function',
      presets: [
        {
          label: 'LANGUAGE sql',
          sql: `
CREATE FUNCTION line_total(qty INT, unit_idr INT)
RETURNS INT LANGUAGE sql IMMUTABLE AS $$
  SELECT qty * unit_idr;
$$;

SELECT order_id, product_id,
  line_total(qty, unit_idr) AS rupiah
FROM order_items
WHERE line_total(qty, unit_idr) > 150000
ORDER BY rupiah DESC;`,
          note: '`$$` marks where the body starts and ends, so you can use normal quotes inside it. Write `EXPLAIN (VERBOSE, COSTS off)` in front of the `SELECT`, and the plan shows `qty * unit_idr` and no function. Postgres has copied the formula into the query. This is called inlining, and it works for many short SQL functions.',
        },
        {
          label: 'LANGUAGE plpgsql',
          sql: `
CREATE FUNCTION price_for(p_product_id BIGINT, p_bags INT)
RETURNS INT LANGUAGE plpgsql STABLE AS $$
DECLARE
  price INT;
BEGIN
  SELECT price_idr INTO price
  FROM products WHERE id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'There is no product %', p_product_id;
  END IF;

  RETURN price * p_bags;
END;
$$;

SELECT price_for(1, 3) AS three_bags;

SELECT price_for(99, 1) AS unknown_product;`,
          fails: true,
          note: '`DECLARE` lists the variables, `SELECT … INTO` fills one, and `FOUND` says whether there was a row. Without the `IF`, product 99 would quietly cost `NULL`. The `p_` keeps parameters and columns apart, because Postgres refuses a name that could mean both.',
        },
        {
          label: 'STABLE or IMMUTABLE',
          sql: `
CREATE FUNCTION is_recent(t TIMESTAMPTZ)
RETURNS BOOLEAN LANGUAGE sql STABLE AS $$
  SELECT t > now() - interval '30 days';
$$;

CREATE INDEX orders_recent_idx
  ON orders (is_recent(created_at));`,
          fails: true,
          ask: 'This index should remember which orders are recent. Does Postgres build it?',
          note: 'No. An index keeps the answers, so Postgres asks for `IMMUTABLE`: the same input gives the same answer forever. An order that is recent today isn’t recent in two months. With `now()` inside, a function can only be `STABLE`, which promises the same answer within one query. Postgres believes what you write, so a false `IMMUTABLE` gets you an index with outdated answers.',
        },
      ],
    }),
    text(`
## Triggers: the register that always prints a receipt

The cash register in a shop prints a receipt every time the drawer opens. It makes no difference whether Maya opened it, or Tari, or somebody on their first day. A [[Trigger|trigger]] does the same for a table: when a row is inserted, updated or deleted, Postgres runs a function of yours, whoever sent the statement.

You write two things. The **trigger function** says what to do. It takes no parameters, returns the type \`trigger\`, and knows the row before the change as \`OLD\` and after it as \`NEW\`. \`CREATE TRIGGER\` then ties the function to a table and says when it runs:

- \`BEFORE\` runs before the row is written. Here you can still refuse the change, or correct \`NEW\`.
- \`AFTER\` runs once the row is written. This is the place to note in another table what has happened.

Both run in the transaction of the statement. If it is rolled back, the note in the other table disappears too.
`),
    example({
      id: 'price-trigger',
      title: 'Watch the prices',
      setup: PRICE_HISTORY,
      presets: [
        {
          label: 'Log with AFTER',
          sql: `
CREATE FUNCTION log_price_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price_idr IS DISTINCT FROM OLD.price_idr THEN
    INSERT INTO price_history (product_id, old_price, new_price)
    VALUES (OLD.id, OLD.price_idr, NEW.price_idr);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_log
AFTER UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION log_price_change();

UPDATE products SET name = 'Kintamani Natural' WHERE id = 1;
UPDATE products SET price_idr = 95000 WHERE id = 1;

SELECT product_id, old_price, new_price FROM price_history;`,
          ask: 'The trigger runs for both updates. How many rows are in `price_history`?',
          note: 'One. The first `UPDATE` only changed the name, so the `IF` skipped it. `IS DISTINCT FROM` works like `<>`, but also notices a change from or to `NULL`. (This example first creates the empty table `price_history`.)',
        },
        {
          label: 'Refuse with BEFORE',
          sql: `
CREATE FUNCTION refuse_price_crash() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price_idr < OLD.price_idr * 0.5 THEN
    RAISE EXCEPTION 'From Rp % to Rp %? Please check the price.',
      OLD.price_idr, NEW.price_idr;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_guard
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION refuse_price_crash();

UPDATE products SET price_idr = 9500 WHERE id = 1;

SELECT name, price_idr FROM products WHERE id = 1;`,
          fails: true,
          note: 'Somebody forgot a zero. The error stops the `UPDATE`, and the old price stays. A `CHECK` can’t compare the two prices, because it only sees the new row. If a rule does fit into a `CHECK`, use that. And don’t forget `RETURN NEW`: when a `BEFORE` trigger returns `NULL`, Postgres skips the row without an error.',
        },
      ],
    }),
    text(`
Maya also asked who it was. Give \`price_history\` a column with \`DEFAULT current_user\`, and Postgres notes the role that made the change. That tells you something once every program has a role of its own, as in {ep:operations}.
`),
    comparison({
      id: 'trigger-guard',
      title: 'Who keeps the log?',
      setup: `${PRICE_HISTORY}
CREATE FUNCTION log_price_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO price_history (product_id, old_price, new_price)
  VALUES (OLD.id, OLD.price_idr, NEW.price_idr);

  RETURN NEW;
END;
$$;`,
      weaker: {
        tag: 'Every program, if it remembers',
        sql: `
-- the admin page
UPDATE products SET price_idr = 95000 WHERE id = 1;
INSERT INTO price_history (product_id, old_price, new_price)
VALUES (1, 90000, 95000);

-- the import script
UPDATE products SET price_idr = 85000 WHERE id = 1;

SELECT old_price, new_price FROM price_history;`,
      },
      better: {
        tag: 'The table itself',
        sql: `
CREATE TRIGGER products_price_log
AFTER UPDATE ON products FOR EACH ROW
WHEN (OLD.price_idr IS DISTINCT FROM NEW.price_idr)
EXECUTE FUNCTION log_price_change();

-- the admin page
UPDATE products SET price_idr = 95000 WHERE id = 1;

-- the import script
UPDATE products SET price_idr = 85000 WHERE id = 1;

SELECT old_price, new_price FROM price_history;`,
      },
      why: `The price changes twice in both versions. In the first one, only the admin page knows about the log, so nobody can see where Rp 85.000 came from. In the second one, the import script is logged without knowing it, and so is every program that somebody writes next year. The function here is the one from above without its \`IF\`, because \`WHEN\` asks the question before Postgres even calls it.`,
    }),
    idea(
      'Triggers hide work',
      `Nothing in an \`UPDATE\` tells you that the table has a trigger. That costs you something:

- Somebody changes a price and wonders why a second table has changed as well. In \`psql\`, \`\\d products\` lists the triggers of a table.
- \`FOR EACH ROW\` means once per row. An import that changes 50,000 prices also calls your function 50,000 times.
- An \`AFTER\` trigger that updates its own table can set itself off again and again, until Postgres stops with an error. To change the row itself, set \`NEW.price_idr\` in a \`BEFORE\` trigger.

So keep trigger functions short, and use them for rules that must hold for everybody.`,
    ),
    text(`
## Stored procedures: multi-step work and batch commits

When the shop closes, somebody goes through a checklist: count the cash, clean the machine, lock the door. You start it once and work from top to bottom. A [[Stored procedure|stored procedure]] is such a list for the database. You write it with \`CREATE PROCEDURE\` and start it with \`CALL\`.

It looks much like a function. The difference is the transaction. A function runs as a part of somebody's query, so it can't commit. A procedure runs on its own, so it may \`COMMIT\` between two steps.

You need that for long jobs. If you change a million rows in one transaction, all of them stay locked until the end, and everybody else who wants to change one of them waits, as in {ep:locks}. With a \`COMMIT\` after every batch, nobody waits long.
`),
    example({
      id: 'stored-procedure',
      title: 'Run a checklist with CALL',
      setup: `${STOCK_MOVEMENTS}
INSERT INTO webhook_events (id, payload, received_at, processed_at)
SELECT 'evt_old_' || n, '{}', '2026-06-01', '2026-06-01'
FROM generate_series(1, 1000) AS n;`,
      presets: [
        {
          label: 'Two steps, one CALL',
          sql: `
CREATE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT)
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO inventory (product_id, bags)
  VALUES (p_product_id, p_bags)
  ON CONFLICT (product_id) DO UPDATE
  SET bags = inventory.bags + EXCLUDED.bags;

  INSERT INTO stock_movements (product_id, delta, reason)
  VALUES (p_product_id, p_bags, 'delivery');
END;
$$;

CALL restock_product(7, 10);

SELECT i.product_id, i.bags, m.delta, m.reason
FROM inventory i
JOIN stock_movements m
  ON m.product_id = i.product_id;`,
          note: 'There is no `COMMIT` inside, so the `CALL` is a single transaction: either both tables change, or neither does. Bima’s script can’t forget the second step any more. (This example first creates the table `stock_movements` and adds 1,000 old webhook events for the next tab.)',
        },
        {
          label: 'COMMIT in a loop',
          sql: `
CREATE PROCEDURE delete_old_events(p_batch INT)
LANGUAGE plpgsql AS $$
BEGIN
  LOOP
    DELETE FROM webhook_events
    WHERE id IN (
      SELECT id FROM webhook_events
      WHERE processed_at < '2026-07-01'
      LIMIT p_batch
    );
    EXIT WHEN NOT FOUND;

    COMMIT;
    RAISE NOTICE 'One batch is deleted and committed.';
  END LOOP;
END;
$$;

CALL delete_old_events(400);

SELECT count(*) AS events_left FROM webhook_events;`,
          ask: '1,000 old events, 400 at a time. How often does the loop commit?',
          note: 'Three times: after 400, 400 and 200 rows. Each `COMMIT` releases the locks and saves what is done. If the server dies in the third round, the first 800 stay deleted, and the next `CALL` continues from there.',
        },
        {
          label: 'COMMIT in a function',
          sql: `
CREATE FUNCTION delete_sent_emails() RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM email_jobs WHERE status = 'sent';
  COMMIT;
END;
$$;

SELECT delete_sent_emails();`,
          fails: true,
          note: 'Postgres creates the function, but refuses the `COMMIT` when it runs: the transaction belongs to the `SELECT` around it. You get the same error if you `CALL` a procedure with a `COMMIT` between your own `BEGIN` and `COMMIT`.',
        },
      ],
    }),
    text(`
A function or a procedure normally has the rights of whoever calls it. This is \`SECURITY INVOKER\`, the default. With \`SECURITY DEFINER\`, it has the rights of its owner, so you can allow a [[role]] one single action: Tari's packing app may call \`restock_product\`, but can't touch \`inventory\` in any other way. A procedure with \`SECURITY DEFINER\` can't \`COMMIT\`.
`),
    idea(
      'Borrowed rights need a fixed search_path',
      `When you write \`inventory\`, Postgres looks for it in a list of schemas, which are like folders for tables. This list is the \`search_path\`, and whoever calls your procedure can change it. An attacker puts a table or a function with the same name into a schema of their own and moves that to the front. Then your procedure uses theirs, with the rights of its owner.

So with every \`SECURITY DEFINER\`, add \`SET search_path = ''\` and write the schema in front of each name, such as \`public.inventory\`. By default, everybody may call a new procedure. Take that right away with \`REVOKE EXECUTE ON PROCEDURE … FROM PUBLIC\`, and \`GRANT\` it to the role that needs it. {ep:operations} explains roles and rights.`,
    ),
    text(`
## Keep in Postgres, or keep in TypeScript?

Code in the database holds for every writer. On the other hand, it is harder to test, and a change to it is a migration and not a normal deploy. Three questions help: does it have to hold for everybody who writes, does it have to talk to the outside world, and how often will it change?
`),
    {
      t: 'table',
      caption: 'Where to put it',
      head: ['The job', 'Put it in', 'Because'],
      rows: [
        ['An audit log, or an `updated_at` that several programs have to set', 'A trigger', 'No writer can forget it.'],
        [
          'A small calculation, or a check for a policy such as `current_customer()`',
          'A function',
          'It works inside every query.',
        ],
        ['Cleaning up or archiving millions of rows', 'A stored procedure', 'It can `COMMIT` after every batch.'],
        [
          'Asking Midtrans, sending an email, any HTTP request',
          'TypeScript',
          'Inside a transaction, your locks wait for the answer, and a rollback can’t take the email back.',
        ],
        [
          'Promo rules that marketing changes every week',
          'TypeScript',
          'They need unit tests, a review and a quick deploy.',
        ],
      ],
    },
    {
      t: 'snippet',
      id: 'call-procedure',
      title: 'Call a procedure from your code',
      md: `\`CALL\` takes bind parameters like every other statement. This \`restock_product\` has a third parameter for the reason, and you write it yourself in the second drill below.

If a procedure has a \`COMMIT\` inside, send its \`CALL\` with \`pool.query\` and not through \`withTransaction\` from {ep:transactions}, because it can't commit inside your open transaction.`,
    },
    checkYourself(
      {
        id: 'sql-vs-plpgsql',
        read: 'functions-a-small-helper-inside-sql',
        q: 'A function uses `now()` to tell how many days old an order is. Postgres refuses to index it, so a colleague changes `STABLE` to `IMMUTABLE`, and the index is built. What happens next?',
        options: [
          { text: 'The index returns outdated answers', ok: true },
          {
            text: 'Postgres updates the index every day',
            hint: 'What did the colleague promise Postgres with this word?',
          },
          {
            text: 'Nothing bad, it is only faster now',
            hint: 'The index keeps the answer from the day the row was written. What should the function say a week later?',
          },
        ],
        why: '`IMMUTABLE` promises the same answer forever, so Postgres calculates it once per row and keeps it. But an order gets older every day. Index `created_at` and compare that with `now()` in the query.',
        proof: {
          sql: `CREATE FUNCTION days_old(t TIMESTAMPTZ) RETURNS INT LANGUAGE sql IMMUTABLE AS $$ SELECT extract(day FROM now() - t)::int $$; CREATE INDEX orders_age_idx ON orders (days_old(created_at))`,
          is: 'CREATE INDEX',
        },
      },
      {
        id: 'trigger-when',
        read: 'triggers-the-register-that-always-prints-a-receipt',
        q: 'A trigger on `customers` writes to a log `IF NEW.nickname <> OLD.nickname`. Dimas has no nickname yet, and now he picks one. What happens?',
        options: [
          { text: 'It is saved, but not logged', ok: true },
          {
            text: 'It is saved and logged, with `NULL` as the old one',
            hint: 'What does a comparison with `NULL` give, and what does `IF` make of that?',
          },
          {
            text: 'The `UPDATE` fails, and nothing is saved',
            hint: 'You can compare with `NULL` without an error. What is the result?',
          },
        ],
        why: 'A comparison with `NULL` is *unknown*, and `IF` only goes on when its condition is true. So the first nickname is never logged, and neither is one that gets removed. `IS DISTINCT FROM` notices both.',
        proof: {
          setup: `CREATE TABLE log (nickname TEXT); CREATE FUNCTION note() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.nickname <> OLD.nickname THEN INSERT INTO log VALUES (NEW.nickname); END IF; RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE ON customers FOR EACH ROW EXECUTE FUNCTION note(); UPDATE customers SET nickname = 'dim' WHERE id = 102`,
          sql: `SELECT c.nickname, (SELECT count(*) FROM log) FROM customers c WHERE id = 102`,
          is: 'dim, 0',
        },
      },
      {
        id: 'before-vs-after',
        read: 'triggers-the-register-that-always-prints-a-receipt',
        q: 'Every email address has to be stored in lower case, whichever program saves it. Which trigger on `customers` does that?',
        options: [
          { text: 'A `BEFORE` trigger that changes `NEW.email`', ok: true },
          {
            text: 'An `AFTER` trigger that changes `NEW.email`',
            hint: 'What has already happened to the row when `AFTER` runs?',
          },
          {
            text: 'An `AFTER` trigger that runs an `UPDATE` on the row',
            hint: 'That `UPDATE` changes `customers` as well. What does your trigger do then?',
          },
        ],
        why: 'Before the row is written, you can still change `NEW`, and Postgres stores what the function returns. Afterwards it is too late for that, and an `UPDATE` on the same table sets the trigger off again.',
        proof: {
          setup: `CREATE FUNCTION tidy() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.email := lower(NEW.email); RETURN NEW; END $$; CREATE TRIGGER a BEFORE INSERT OR UPDATE ON customers FOR EACH ROW WHEN (NEW.handle = 'before') EXECUTE FUNCTION tidy(); CREATE TRIGGER b AFTER INSERT OR UPDATE ON customers FOR EACH ROW WHEN (NEW.handle = 'after') EXECUTE FUNCTION tidy()`,
          sql: `INSERT INTO customers (email, handle) VALUES ('MIRA@dev.io', 'before'), ('RUDI@dev.io', 'after') RETURNING handle; SELECT email FROM customers WHERE handle IN ('before', 'after') ORDER BY id`,
          is: 'mira@dev.io / RUDI@dev.io',
        },
      },
      {
        id: 'trigger-cost',
        read: 'triggers-the-register-that-always-prints-a-receipt',
        q: 'An import changes 50,000 prices with a single `UPDATE`. Since the table has a `FOR EACH ROW` trigger that writes a log, the import takes much longer. Why?',
        options: [
          { text: 'The trigger function runs 50,000 times', ok: true },
          {
            text: 'The log table has no index yet',
            hint: 'An index helps you to find rows. What does the trigger do with the log?',
          },
          {
            text: 'The trigger locks the whole table',
            hint: 'An `UPDATE` locks the rows that it changes, with or without a trigger. What does `FOR EACH ROW` say?',
          },
        ],
        why: 'It is one statement for you, but one call and one `INSERT` for every row that changes. For big imports there is `FOR EACH STATEMENT`: the function runs once, gets all old and new rows as two tables, and can log them with a single `INSERT`.',
        proof: {
          setup: `${PRICE_HISTORY} CREATE FUNCTION note() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE ON products FOR EACH ROW EXECUTE FUNCTION note(); UPDATE products SET price_idr = price_idr + 1000`,
          sql: `SELECT count(*) FROM price_history`,
          is: '8',
        },
      },
      {
        id: 'function-vs-procedure',
        read: 'stored-procedures-multi-step-work-and-batch-commits',
        q: 'A nightly job deletes two million old events in batches, and each batch has to be saved right away. How do you write it?',
        options: [
          { text: 'As a procedure', ok: true },
          {
            text: 'As a function, because it can return how many rows it deleted',
            hint: 'That would be nice to know. But whose transaction does a function run in?',
          },
          {
            text: 'As either of them, because both can have a loop',
            hint: 'The loop works in both. What has to happen after each batch?',
          },
        ],
        why: 'Only a procedure can `COMMIT` between two batches. A function runs inside the query that calls it, so all two million rows would stay locked until the end, and an error in the last batch would bring every one of them back.',
        proof: {
          setup: `CREATE FUNCTION clean_up() RETURNS void LANGUAGE plpgsql AS $$ BEGIN DELETE FROM email_jobs; COMMIT; END $$`,
          sql: `SELECT clean_up()`,
          is: 'error: invalid transaction termination',
        },
      },
      {
        id: 'where-logic-lives',
        read: 'keep-in-postgres-or-keep-in-typescript',
        q: 'When an order becomes `refunded`, the customer should get an email. Somebody suggests a trigger that calls the email provider directly. What is wrong with that?',
        options: [
          { text: 'The email may go out for a refund that is rolled back', ok: true },
          {
            text: 'A trigger can’t tell that the status has changed',
            hint: 'What do `OLD` and `NEW` hold?',
          },
          {
            text: 'The email goes out twice, once for `OLD` and once for `NEW`',
            hint: 'These are two versions of one row. How often does the trigger run for it?',
          },
        ],
        why: 'The trigger runs inside the transaction. If that fails later, the email is already on its way, and while the provider is slow, the order stays locked. Let the trigger add a row to `email_jobs`. A worker sends it after the commit, like the labels in {ep:transactions}.',
      },
    ),
    yourTurn,
    drill({
      id: 'price-audit',
      title: 'A log for every new price',
      prompt: `Finish the trigger on \`products\`. For every price that changes, it adds a row with \`product_id\`, \`old_price\` and \`new_price\` to the empty table \`price_history\`, but **only if \`price_idr\` is really different**. A new name, or the same price saved again, leaves no row.

You don't have to update a product yourself. After your SQL has run, several updates put your trigger to the test.`,
      setup: PRICE_HISTORY,
      starter: `
CREATE FUNCTION log_price_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  -- add a row to price_history, but only for a new price

  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_audit
AFTER UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION log_price_change();`,
      solution: `
CREATE FUNCTION log_price_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.price_idr IS DISTINCT FROM OLD.price_idr THEN
    INSERT INTO price_history (product_id, old_price, new_price)
    VALUES (OLD.id, OLD.price_idr, NEW.price_idr);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER products_price_audit
AFTER UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION log_price_change();`,
      // The current price catches a BEFORE trigger that returns NULL: it writes the log, but Postgres skips the UPDATE.
      probe: `
        UPDATE products SET name = 'Kintamani Natural' WHERE id = 1;
        UPDATE products SET price_idr = price_idr WHERE id = 3;
        UPDATE products SET price_idr = 85000 WHERE id = 5;
        UPDATE products SET price_idr = price_idr - 5000 WHERE roastery_id = 2;
        SELECT h.product_id, h.old_price, h.new_price, p.price_idr AS "price now"
        FROM price_history h JOIN products p ON p.id = h.product_id ORDER BY h.product_id, h.id;`,
      hidden: `UPDATE products SET price_idr = 85000 WHERE id = 5; UPDATE products SET price_idr = 75000 WHERE id = 8;`,
      hiddenNote: 'Some prices are different there, and one product already has the price that it is about to get.',
      hints: [
        'The function sees the row twice. `OLD.price_idr` is the price before the `UPDATE`, and `NEW.price_idr` the one after it.',
        'In PL/pgSQL, a condition is written as `IF … THEN … END IF;`.',
        'Into the `IF` goes `INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, …, …);`.',
      ],
      debrief:
        'You can also give the condition to the trigger, with `WHEN (OLD.price_idr IS DISTINCT FROM NEW.price_idr)`. Then Postgres doesn’t even call the function for the other updates. `AFTER UPDATE OF price_idr` looks similar, but it also runs when somebody saves the same price again.',
      accept: [
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.price_idr <> OLD.price_idr THEN INSERT INTO price_history (product_id, old_price, new_price) VALUES (NEW.id, OLD.price_idr, NEW.price_idr); END IF; RETURN NULL; END $$; CREATE TRIGGER t AFTER UPDATE OF price_idr ON products FOR EACH ROW EXECUTE FUNCTION f()`,
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE ON products FOR EACH ROW WHEN (OLD.price_idr IS DISTINCT FROM NEW.price_idr) EXECUTE FUNCTION f()`,
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.price_idr IS DISTINCT FROM OLD.price_idr THEN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); END IF; RETURN NEW; END $$; CREATE TRIGGER t BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION f()`,
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO price_history (product_id, old_price, new_price) SELECT o.id, o.price_idr, n.price_idr FROM before o JOIN after n ON n.id = o.id WHERE n.price_idr <> o.price_idr; RETURN NULL; END $$; CREATE TRIGGER t AFTER UPDATE ON products REFERENCING OLD TABLE AS before NEW TABLE AS after FOR EACH STATEMENT EXECUTE FUNCTION f()`,
      ],
      reject: [
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE ON products FOR EACH ROW EXECUTE FUNCTION f()`,
        // Runs whenever a statement names the column, also when the price stays the same.
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE OF price_idr ON products FOR EACH ROW EXECUTE FUNCTION f()`,
        // Misses every price that goes down.
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.price_idr > OLD.price_idr THEN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); END IF; RETURN NEW; END $$; CREATE TRIGGER t AFTER UPDATE ON products FOR EACH ROW EXECUTE FUNCTION f()`,
        // Writes the right log, but no price changes any more.
        `CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.price_idr <> OLD.price_idr THEN INSERT INTO price_history (product_id, old_price, new_price) VALUES (OLD.id, OLD.price_idr, NEW.price_idr); END IF; RETURN NULL; END $$; CREATE TRIGGER t BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION f()`,
      ],
    }),
    drill({
      id: 'restock-procedure',
      title: 'No bag without a reason',
      prompt: `Write the procedure \`restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT)\`. It adds the bags to \`inventory\`, and creates the row if the product has none yet. It also writes the product, the number of bags and the reason to \`product_id\`, \`delta\` and \`reason\` in \`stock_movements\`.

You only create the procedure. After your SQL has run, it is called for a few deliveries and a refund, also for product 9, which is new and not in \`inventory\` yet.`,
      setup: `INSERT INTO products (id, roastery_id, sku, name, price_idr)
OVERRIDING SYSTEM VALUE
VALUES (9, 2, 'KOT-WAMENA', 'Papua Wamena', 105000);
${STOCK_MOVEMENTS}`,
      starter: `
CREATE PROCEDURE restock_product(
  p_product_id BIGINT, p_bags INT, p_reason TEXT
)
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE inventory
  SET bags = bags + p_bags
  WHERE product_id = p_product_id;
END;
$$;`,
      solution: `
CREATE PROCEDURE restock_product(
  p_product_id BIGINT, p_bags INT, p_reason TEXT
)
LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO inventory (product_id, bags)
  VALUES (p_product_id, p_bags)
  ON CONFLICT (product_id) DO UPDATE
  SET bags = inventory.bags + EXCLUDED.bags;

  INSERT INTO stock_movements (product_id, delta, reason)
  VALUES (p_product_id, p_bags, p_reason);
END;
$$;`,
      probe: `
        CALL restock_product(7, 5, 'delivery');
        CALL restock_product(9, 12, 'delivery');
        CALL restock_product(7, 2, 'refund');
        SELECT p.id AS product_id, i.bags,
          (SELECT string_agg(m.delta || ' ' || m.reason, ', ' ORDER BY m.id) FROM stock_movements m WHERE m.product_id = p.id) AS movements
        FROM products p LEFT JOIN inventory i ON i.product_id = p.id WHERE p.id IN (7, 9) ORDER BY p.id;`,
      hidden: `UPDATE inventory SET bags = 3 WHERE product_id = 7; INSERT INTO inventory VALUES (9, 1);`,
      hiddenNote: 'The stock there starts from different numbers, and product 9 already has a row.',
      hints: [
        'An `UPDATE` changes nothing if the product has no row. Which statement inserts a row, or changes the one that is there?',
        '`ON CONFLICT (product_id) DO UPDATE SET bags = inventory.bags + EXCLUDED.bags` adds to the old number.',
        'The second step is a normal `INSERT INTO stock_movements (product_id, delta, reason)` with the three parameters.',
      ],
      debrief:
        'From now on, the admin page, the import and the refund script can all send the same `CALL`. To make sure that nobody goes around it, take away their right to write to `inventory`, and make the procedure `SECURITY DEFINER` with a fixed `search_path`.',
      accept: [
        `CREATE OR REPLACE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) LANGUAGE plpgsql AS $$ BEGIN MERGE INTO inventory i USING (SELECT p_product_id AS id) d ON d.id = i.product_id WHEN MATCHED THEN UPDATE SET bags = i.bags + p_bags WHEN NOT MATCHED THEN INSERT (product_id, bags) VALUES (p_product_id, p_bags); INSERT INTO stock_movements (product_id, delta, reason) VALUES (p_product_id, p_bags, p_reason); END $$`,
        `CREATE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) LANGUAGE sql AS $$ INSERT INTO stock_movements (product_id, delta, reason) VALUES (p_product_id, p_bags, p_reason); INSERT INTO inventory VALUES (p_product_id, p_bags) ON CONFLICT (product_id) DO UPDATE SET bags = inventory.bags + p_bags; $$`,
      ],
      reject: [
        `CREATE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) LANGUAGE plpgsql AS $$ BEGIN INSERT INTO inventory (product_id, bags) VALUES (p_product_id, p_bags) ON CONFLICT (product_id) DO UPDATE SET bags = EXCLUDED.bags; INSERT INTO stock_movements (product_id, delta, reason) VALUES (p_product_id, p_bags, p_reason); END $$`,
        `CREATE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) LANGUAGE plpgsql AS $$ BEGIN INSERT INTO inventory (product_id, bags) VALUES (p_product_id, p_bags) ON CONFLICT (product_id) DO UPDATE SET bags = inventory.bags + EXCLUDED.bags; END $$`,
        `CREATE PROCEDURE restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) LANGUAGE plpgsql AS $$ BEGIN UPDATE inventory SET bags = bags + p_bags WHERE product_id = p_product_id; INSERT INTO stock_movements (product_id, delta, reason) VALUES (p_product_id, p_bags, p_reason); END $$`,
        // A function with the right body, but nobody can CALL it.
        `CREATE FUNCTION restock_product(p_product_id BIGINT, p_bags INT, p_reason TEXT) RETURNS void LANGUAGE plpgsql AS $$ BEGIN INSERT INTO inventory (product_id, bags) VALUES (p_product_id, p_bags) ON CONFLICT (product_id) DO UPDATE SET bags = inventory.bags + EXCLUDED.bags; INSERT INTO stock_movements (product_id, delta, reason) VALUES (p_product_id, p_bags, p_reason); END $$`,
      ],
    }),
    docs(
      ['Functions', 'https://www.postgresql.org/docs/current/sql-createfunction.html'],
      ['Triggers', 'https://www.postgresql.org/docs/current/triggers.html'],
      ['Stored procedures', 'https://www.postgresql.org/docs/current/sql-createprocedure.html'],
      ['PL/pgSQL', 'https://www.postgresql.org/docs/current/plpgsql.html'],
    ),
  ],
})
