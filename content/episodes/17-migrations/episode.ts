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
  id: 'migrations',
  n: 17,
  title: 'Change the schema while customers shop',
  part: 'ten-million-orders',
  roast: 'espresso',
  question: 'How do I alter a big table without an outage?',
  goals: ['Know which changes are dangerous', 'Expand, migrate, contract', 'Backfill in small steps'],
  blocks: [
    message(
      'bima',
      '#website · Tuesday, 10:00 AM',
      `Time to get rid of \`orders.bean\`, the free-text column from the early days. Careful though: at my old job, a "tiny" \`ALTER TABLE\` once stopped the checkout, and for eleven minutes nobody could buy anything.`,
    ),
    text(`
## How a tiny change takes the site down

The cashier needs ten seconds to change the paper roll. But the customer at the till is still looking for coins, so the cashier has to wait, and so does everybody who joins the queue after that.

An \`ALTER TABLE\` can hold up a shop in the same way. The \`ALTER\` itself only takes milliseconds. But for that moment it needs the table to itself, so it first waits for every running transaction to finish. Everybody who arrives after that has to wait **behind it**.
`),
    { t: 'trace', id: 'trace-migration', title: 'Three sessions, one outage', key: 'migration' },
    {
      t: 'trace',
      id: 'trace-lock-timeout',
      title: 'The same, with lock_timeout',
      key: 'lock-timeout',
      md: "Put `SET lock_timeout = '2s'` at the top of every migration. If it can't get the lock in time, the migration fails and you run it again later, while checkouts carry on. The exception is `CREATE INDEX CONCURRENTLY`: it blocks nobody while it waits, and when it is cancelled, it leaves an invalid index behind. Run it without the limit.",
    },
    text(`
## What is safe on a big table?

Some schema changes only touch the catalog and are over in milliseconds. Others read or rewrite every row while everybody waits. The length of the statement doesn't tell you which kind you have, so look it up before you run it.
`),
    {
      t: 'table',
      caption: 'Common changes on a large, busy table',
      head: ['Change', 'Danger', 'Do this instead'],
      rows: [
        [
          'Add a column, with or without a constant default',
          'Instant',
          'Fine as it is. Since Postgres 11, the default is not written to every row.',
        ],
        [
          'Add a column with a default that differs per row, such as `uuidv7()`',
          'Rewrites the table',
          'Add it empty, set the default for new rows, backfill in batches.',
        ],
        ['`CREATE INDEX`', 'Blocks writes', '`CREATE INDEX CONCURRENTLY`'],
        [
          'Add a `CHECK` or a foreign key',
          'Scans the table while others wait',
          'Add it `NOT VALID`, then `VALIDATE CONSTRAINT`.',
        ],
        [
          '`SET NOT NULL`',
          'Scans the table while everybody waits',
          'Since Postgres 18: `ADD CONSTRAINT … NOT NULL col NOT VALID`, then validate.',
        ],
        ['`INT` to `BIGINT`', 'Rewrites the table', 'New column, copy, switch. Or start with `BIGINT`.'],
        ['Rename a column', 'Instant, but breaks the code that is running', 'Expand and contract, see below.'],
        [
          'Drop a column',
          'Instant, but breaks the code that is running',
          'Remove it from the code first, deploy, then drop it.',
        ],
      ],
    },
    idea(
      'Old and new code always overlap',
      `During a deploy, both versions of your app run at the same time, against one database. So every migration has to work with the code *before* it and the code *after* it. That is why you split one risky step into several boring ones: **expand** the schema, **migrate** the data and the code, and **contract** when nobody uses the old part any more.`,
    ),
    text(`
## Pay off orders.bean

The good table, \`order_items\`, already exists, and the code writes to both places. That was the *expand* step. Three steps are left, and each of them is safe on its own:

1. **Read** only from \`order_items\`. The code still writes both, so you can go back if something is wrong.
2. **Stop writing** \`bean\`, in a second deploy.
3. **Drop** the column, when no server runs the old code any more.

Before you start, check that the new data is at least as good as the old.
`),
    example({
      id: 'contract',
      title: 'Compare, stop writing, drop',
      presets: [
        {
          label: 'Compare',
          sql: `SELECT o.id, o.bean AS old_text,\n  string_agg(p.name, ', ' ORDER BY p.id) AS new_items\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nJOIN products p\n  ON p.id = i.product_id\nGROUP BY o.id\nHAVING NOT coalesce(bool_or(p.name = o.bean), false)\nORDER BY o.id;`,
          note: 'Three orders disagree. Two of them had no bean at all, and one has the typo, so the new data is the better one in all three.',
        },
        {
          label: 'Missing items?',
          sql: `SELECT count(*) AS orders_without_items\nFROM orders o\nWHERE NOT EXISTS (SELECT 1 FROM order_items i WHERE i.order_id = o.id);`,
          note: 'There are none. Now you can deploy the code that reads only `order_items`.',
        },
        {
          label: 'Still written?',
          sql: `SELECT max(created_at) AS last_order_with_bean\nFROM orders\nWHERE bean IS NOT NULL;`,
          note: 'Run this after the deploy that stops writing `bean`. New orders come in all day, so if this time no longer moves, no old server is left.',
        },
        {
          label: 'Dropped too early',
          sql: `ALTER TABLE orders DROP COLUMN bean;\n\n-- one server still runs the old code\nINSERT INTO orders (customer_id, roastery_id,\n  bean, status, total_idr)\nVALUES (101, 1, 'Bali Kintamani', 'paid', 90000);`,
          fails: true,
          note: 'This is the outage you avoid with the second deploy: until the old server is gone, every checkout on it fails.',
        },
        {
          label: 'Drop',
          sql: `SET lock_timeout = '2s';\nALTER TABLE orders DROP COLUMN bean;\n\nSELECT column_name FROM information_schema.columns\nWHERE table_schema = current_schema() AND table_name = 'orders'\nORDER BY ordinal_position;`,
          note: 'This is instant on a table of any size, because Postgres only hides the column. You get the space back over time, as rows are rewritten.',
        },
      ],
    }),
    debt(
      'paid',
      `The free text from the early days is gone. Tari's packing list now groups by \`product_id\`, and nobody can order a "Bali Kintamni" any more.`,
    ),
    text(`
## Backfill without a traffic jam

One \`UPDATE\` over 10 million rows locks them all, writes 10 million new row versions and keeps one transaction open for minutes. Split it into batches, with a pause in between.
`),
    comparison({
      id: 'backfill',
      title: 'Fill a new column',
      setup: `ALTER TABLE orders ADD COLUMN currency TEXT;`,
      weaker: {
        tag: 'Everything at once',
        sql: `UPDATE orders SET currency = 'IDR';`,
      },
      better: {
        tag: 'Repeat until it says 0',
        sql: `WITH batch AS (\n  SELECT id FROM orders\n  WHERE currency IS NULL\n  ORDER BY id\n  LIMIT 8                       -- 5,000 in real life\n  FOR UPDATE SKIP LOCKED\n)\nUPDATE orders o SET currency = 'IDR'\nFROM batch WHERE o.id = batch.id;`,
      },
      why: `Each batch is its own short transaction, so checkouts can run in between and \`VACUUM\` can clean up after you. If the script stops halfway, start it again and it continues where it left off. When it says 0, run it once more without \`SKIP LOCKED\`, because a checkout may have locked one of the last rows.`,
    }),
    text(`
## Add a rule to a table that is already full

Adding a constraint normally checks every row, and nobody can write to the table until that is done. With \`NOT VALID\` you do it in two steps. The rule applies to new and changed rows right away, and you check the old ones later, while everybody keeps working.
`),
    example({
      id: 'not-valid',
      title: 'Two quick steps',
      setup: `ALTER TABLE orders ADD COLUMN currency TEXT DEFAULT 'IDR';
UPDATE orders SET currency = NULL WHERE id = 5003;`,
      presets: [
        {
          label: 'NOT VALID',
          sql: `ALTER TABLE orders\n  ADD CONSTRAINT orders_currency_present NOT NULL currency NOT VALID;\n\n-- new rows are checked from this moment\nINSERT INTO orders (customer_id, roastery_id, status, total_idr, currency)\nVALUES (101, 1, 'paid', 90000, NULL);`,
          fails: true,
          note: 'The rule was added although order 5003 breaks it, and the new row was refused. So from now on, no more bad rows get in.',
        },
        {
          label: 'Clean, then VALIDATE',
          sql: `ALTER TABLE orders\n  ADD CONSTRAINT orders_currency_present NOT NULL currency NOT VALID;\n\nUPDATE orders SET currency = 'IDR' WHERE currency IS NULL;\n\nALTER TABLE orders VALIDATE CONSTRAINT orders_currency_present;`,
          note: '`VALIDATE` reads the whole table, but other people can keep reading and writing in the meantime.',
        },
      ],
    }),
    {
      t: 'snippet',
      id: 'migration-runner',
      title: 'Try again when the lock is busy',
      md: `With \`lock_timeout\`, a migration can fail just because the table was busy. Retry it a few times with a growing pause. Drizzle Kit, Prisma and similar tools generate the migration for you, but you still have to read it before it runs. Leave \`CREATE INDEX CONCURRENTLY\` out of a loop like this one. After a failed try, the invalid index is in the way, so drop it first.`,
    },
    checkYourself(
      {
        id: 'behind-the-alter',
        read: 'how-a-tiny-change-takes-the-site-down',
        q: 'A report has been reading `orders` for ten minutes. You start an `ALTER TABLE orders` that needs 5 ms. What happens to new checkouts?',
        options: [
          { text: 'They wait until the report and the `ALTER` are done', ok: true },
          {
            text: 'Nothing, 5 ms is too short to notice',
            hint: 'The `ALTER` needs the table to itself. When can its 5 ms begin?',
          },
          {
            text: 'Nothing, the report only reads',
            hint: 'The report alone wouldn’t bother them. Who is in the queue between the report and the checkouts?',
          },
        ],
        why: 'The `ALTER` waits for the report, and everybody who comes later waits behind the `ALTER`. With a `lock_timeout`, it gives up after a moment and lets the others through.',
      },
      {
        id: 'rename',
        read: 'what-is-safe-on-a-big-table',
        q: 'Renaming a column takes a few milliseconds, even on a huge table. Why can it still break the shop?',
        options: [
          { text: 'The code that is running still uses the old name', ok: true },
          {
            text: 'Postgres has to write all rows again',
            hint: 'The rows stay as they are, and only a name changes. Who else knows the old name?',
          },
          {
            text: 'The indexes on the column are lost',
            hint: 'The indexes stay with the column. Which column name do the running servers send a second later?',
          },
        ],
        why: 'The table changes at once, but the code on the servers doesn’t. Add a new column, let the code write to both, and remove the old one when nobody uses it any more.',
      },
      {
        id: 'drop-order',
        read: 'pay-off-orders-bean',
        q: 'You want to drop a column that nobody needs. In which order do you go?',
        options: [
          { text: 'Remove it from the code, deploy, then drop it', ok: true },
          {
            text: 'Drop it, then deploy the code without it',
            hint: 'What do the servers with the old code do in the minutes between the two?',
          },
          {
            text: 'Do both in the same deploy',
            hint: 'During a deploy, the old and the new version run side by side. What does the old one do once the column is gone?',
          },
        ],
        why: 'Every migration has to work with the code before it and the code after it. Once no running server mentions the column, you can drop it safely.',
      },
      {
        id: 'one-big-update',
        read: 'backfill-without-a-traffic-jam',
        q: 'Why do you split an `UPDATE` over 10 million rows into batches?',
        options: [
          { text: 'So that others only wait for a moment', ok: true },
          {
            text: 'Because one `UPDATE` can’t change that many rows',
            hint: 'It can. What happens to a checkout that needs one of these rows while it runs?',
          },
          {
            text: 'Because many small updates need less work in total',
            hint: 'The number of new row versions is the same. What is different about the locks?',
          },
        ],
        why: 'One big `UPDATE` keeps its locks until the last row is done. A batch releases them after a moment, and if the script stops halfway, it can continue from there.',
      },
      {
        id: 'new-rows',
        read: 'add-a-rule-to-a-table-that-is-already-full',
        q: 'You add a `CHECK` with `NOT VALID`, although some old rows break the rule. What happens to a **new** row that breaks it?',
        options: [
          { text: 'It is refused', ok: true },
          {
            text: 'It is accepted until you run `VALIDATE`',
            hint: '`VALIDATE` checks the rows that were there before. What happens to a row that you write today?',
          },
          {
            text: 'It is accepted, and marked as not valid',
            hint: 'Postgres has no such mark for rows. Which rows does `NOT VALID` skip?',
          },
        ],
        why: '`NOT VALID` only skips the rows that are already there. New rows are checked right away, and `VALIDATE` goes through the old ones later.',
        proof: {
          setup: `ALTER TABLE orders ADD CONSTRAINT small_orders CHECK (total_idr < 100000) NOT VALID`,
          sql: `INSERT INTO orders (customer_id, roastery_id, status, total_idr) VALUES (101, 1, 'paid', 250000)`,
          is: 'error: new row for relation "orders" violates check constraint "small_orders"',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'migrations',
      title: 'Add a rule without blocking',
      prompt: `\`orders.total_idr\` must stay **below Rp 10.000.000**. Add a \`CHECK\` constraint named \`orders_total_sane\` in **two statements**, so that checkouts are not blocked while the existing rows are checked. At the end, the constraint must be fully valid.`,
      starter: `ALTER TABLE orders\n  ADD CONSTRAINT orders_total_sane CHECK (total_idr < 10000000);`,
      solution: `ALTER TABLE orders\n  ADD CONSTRAINT orders_total_sane CHECK (total_idr < 10000000) NOT VALID;\n\nALTER TABLE orders VALIDATE CONSTRAINT orders_total_sane;`,
      text: [
        {
          must: 'not\\s+valid',
          message:
            'This works on 20 rows, but on 10 million it blocks every checkout while it checks them. Which two words skip the old rows for now?',
        },
      ],
      probe: `
        CREATE TEMP TABLE probe (n INT, attempt TEXT, outcome TEXT);
        CREATE PROCEDURE pg_temp.try(n INT, attempt TEXT, amount INT) LANGUAGE plpgsql AS $$
        BEGIN
          INSERT INTO orders (customer_id, roastery_id, status, total_idr) VALUES (101, 1, 'paid', amount);
          INSERT INTO probe VALUES (n, attempt, 'accepted');
        EXCEPTION WHEN check_violation THEN INSERT INTO probe VALUES (n, attempt, 'refused');
        END $$;
        CALL pg_temp.try(1, 'a total of 9,999,999', 9999999);
        CALL pg_temp.try(2, 'a total of 10,000,000', 10000000);
        INSERT INTO probe SELECT 3, 'constraint orders_total_sane is valid', coalesce((SELECT CASE WHEN convalidated THEN 'yes' ELSE 'no' END FROM pg_constraint WHERE conname = 'orders_total_sane' AND conrelid = 'orders'::regclass), 'does not exist');
        SELECT attempt, outcome FROM probe ORDER BY n;`,
      hidden: `INSERT INTO orders (customer_id, roastery_id, status, total_idr) VALUES (101, 1, 'paid', 9999998);`,
      hiddenNote: 'It has an order just below the limit.',
      hints: [
        'Put `NOT VALID` after the `CHECK (…)`.',
        'Second statement: `ALTER TABLE orders VALIDATE CONSTRAINT …`.',
      ],
      debrief:
        'Run the two statements as **separate** transactions. In one transaction, the strong lock of the first would be held during the scan of the second.',
      accept: [
        `alter table orders add constraint orders_total_sane check (total_idr <= 9999999) not valid; alter table orders validate constraint orders_total_sane`,
      ],
      reject: [
        `ALTER TABLE orders ADD CONSTRAINT orders_total_sane CHECK (total_idr < 10000000) NOT VALID`,
        `ALTER TABLE orders ADD CONSTRAINT orders_total_sane CHECK (total_idr <= 10000000) NOT VALID; ALTER TABLE orders VALIDATE CONSTRAINT orders_total_sane`,
      ],
    }),
    docs(
      ['ALTER TABLE', 'https://www.postgresql.org/docs/current/sql-altertable.html'],
      ['lock_timeout', 'https://www.postgresql.org/docs/current/runtime-config-client.html#GUC-LOCK-TIMEOUT'],
      ['Table-level locks', 'https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-TABLES'],
    ),
  ],
})
