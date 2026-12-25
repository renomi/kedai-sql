import { checkYourself, docs, drill, episode, example, idea, message, text, yourTurn } from '#content/blocks.ts'

export default episode({
  id: 'operations',
  n: 18,
  title: 'Roles, row-level security, pooling and backups',
  part: 'ten-million-orders',
  roast: 'espresso',
  question: 'What must be in place before real people depend on this?',
  goals: [
    'Give each program only the rights it needs',
    'Separate tenants inside the database',
    'Cope with traffic peaks and accidents',
  ],
  blocks: [
    message(
      'maya',
      '#general · month 11',
      `Kintamani Labs would like to log in and follow their own orders. They must **never** see the orders of another roastery, not even when we make a mistake.
      And something else: my phone died, and a year of photos went with it, because I had no copy. When did we last restore a backup of the shop, just to see if it works?`,
    ),
    text(`
## One role per program

An app that connects as \`postgres\` may do everything, so a single injection can drop every table. Create a [[role]] for each program and grant only what it needs. Then even a program with a bug can only do what its role allows.
`),
    example({
      id: 'roles',
      title: 'An analyst who can look but not touch',
      setup: `GRANT SELECT ON orders, roasteries TO analyst;`,
      presets: [
        {
          label: 'May read',
          sql: `SET ROLE analyst;\nSELECT count(*) AS orders FROM orders;`,
          note: 'This example runs `GRANT SELECT ON orders, roasteries TO analyst;` first.',
        },
        {
          label: 'May not write',
          sql: `SET ROLE analyst;\nDELETE FROM orders;`,
          fails: true,
          note: "A `DELETE` without a `WHERE`, and nothing happened, because the analyst isn't allowed to delete.",
        },
        {
          label: 'Hidden columns',
          sql: `GRANT SELECT (id, handle, plan) ON customers TO analyst;\nSET ROLE analyst;\nSELECT id, handle, plan FROM customers LIMIT 3;\nSELECT email FROM customers;`,
          fails: true,
          note: 'You can also grant rights per column. This way the analyst can count pro customers without ever seeing an email address.',
        },
      ],
    }),
    text(`
## Row-level security: a WHERE nobody can forget

In a block of flats, everybody has a key to their own letterbox. Nobody relies on a sign that says "please take only your own post".

In a system with many tenants, that sign is \`WHERE roastery_id = …\`. Every query needs it, and if somebody forgets it once, you have a data leak. With [[row-level security]], the table itself adds the condition to every query, whoever wrote it.
`),
    example({
      id: 'rls',
      title: 'Kintamani’s dashboard',
      setup: `GRANT SELECT, INSERT ON orders TO app_user;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_orders ON orders TO app_user
  USING (
    roastery_id = nullif(current_setting('app.roastery_id', true), '')::bigint
  );`,
      presets: [
        {
          label: 'The policy',
          sql: `SELECT polname, pg_get_expr(polqual, polrelid) AS condition\nFROM pg_policy;`,
          note: 'The app says who is asking with a setting, `app.roastery_id`. The policy compares it with each row.',
        },
        {
          label: 'As roastery 1',
          sql: `SET ROLE app_user;\nSET app.roastery_id = '1';\n\nSELECT id, roastery_id, total_idr FROM orders;   -- no WHERE!`,
          note: 'Only their eight orders, although the query asks for everything.',
        },
        {
          label: 'Setting forgotten',
          sql: `SET ROLE app_user;\nSELECT count(*) AS visible FROM orders;`,
          ask: 'The developer forgot to say who is asking. All orders, or none?',
          note: 'None. The comparison is with `NULL`, so no row passes. That is the mistake you want here: an empty dashboard is annoying, but somebody else’s orders would be a leak.',
        },
        {
          label: 'Writing for others',
          sql: `SET ROLE app_user;\nSET app.roastery_id = '1';\nINSERT INTO orders (customer_id, roastery_id, status, total_idr)\nVALUES (101, 2, 'paid', 90000);`,
          fails: true,
          note: 'The same condition also guards new rows, unless you give a separate `WITH CHECK`.',
        },
        {
          label: 'Attacker’s SET',
          sql: `SET ROLE app_user;\nSET app.roastery_id = '1';\nSELECT count(*) AS own_orders FROM orders;\n\n-- slipped in through an injection\nSET app.roastery_id = '2';\nSELECT count(*) AS other_orders FROM orders;`,
          ask: 'Somebody finds a hole in the app and can run their own SQL. Does the policy stop them?',
          note: 'It doesn’t. The policy believes the setting, and whoever can run SQL as `app_user` can change it.',
        },
      ],
    }),
    idea(
      'What RLS protects you from, and what it doesn’t',
      `It protects you from the \`WHERE\` that a developer forgot. It doesn't protect you from an attacker who can run SQL, because they can also tell Postgres that they are somebody else. So Maya's "never" needs both: a policy on the table, and bind parameters in every query, as in {ep:search}.`,
    ),
    idea(
      'Three ways to switch RLS off by accident',
      `- You connect as the table owner or a superuser, and policies don't apply to them. Give the app its own role. \`FORCE ROW LEVEL SECURITY\` covers the owner too.
- You read through a view. It runs with the rights of its creator, unless you add \`security_invoker = true\`.
- You leave the setting on a pooled connection, and the next request inherits it. Set it with \`SET LOCAL\`, inside a transaction.`,
    ),
    {
      t: 'snippet',
      id: 'rls-transaction',
      title: 'Say who is asking, for one transaction only',
      md: `\`set_config(…, true)\` is \`SET LOCAL\` with a bind parameter. The setting ends with the transaction, so the next request on that connection starts without it.`,
    },
    text(`
## Connections are expensive

Each connection is a process on the server with its own memory, and between two queries it sits idle. A few hundred serverless functions with one connection each can exhaust a database that is doing almost no work. A [[connection pooler|pooler]] such as PgBouncer lets thousands of clients share a few dozen real connections.
`),
    {
      t: 'table',
      caption: 'What changes behind a pooler in transaction mode',
      head: ['Feature', 'Works?', 'Do this'],
      rows: [
        ['Transactions', 'Yes', 'You keep one connection from `BEGIN` to `COMMIT`.'],
        ['`SET`', 'No', '`SET LOCAL` inside a transaction, or a setting on the role.'],
        [
          'Named prepared statements',
          'Since PgBouncer 1.21',
          'From 1.24 on, they work by default. For 1.21 to 1.23, set `max_prepared_statements` above 0. With older versions, switch them off in the driver.',
        ],
        ['`LISTEN`, session advisory locks', 'No', 'Give these a direct connection of their own.'],
        ['Migrations', 'Risky', 'Use the direct connection.'],
      ],
    },
    {
      t: 'code',
      title: 'Time limits for one bad query',
      lang: 'sql',
      code: `ALTER ROLE app_user SET statement_timeout = '10s';
ALTER ROLE app_user SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE app_user SET lock_timeout = '5s';`,
      md: 'Set them on the role, so they apply to every connection, also behind a pooler.',
    },
    text(`
## Test your backups

Until you have restored a backup, you don't know whether it works. There are two kinds, and they help in different situations.
`),
    {
      t: 'table',
      caption: 'Two kinds of backup',
      head: ['Kind', 'Gives you', 'Good for'],
      rows: [
        [
          '`pg_dump`',
          'The database as it was at one moment, in a file',
          'Copies for staging, moving to a new version, small databases',
        ],
        [
          'Base backup + [[WAL]] archive',
          'Any second of the last days (*point-in-time recovery*)',
          '"Somebody ran `DELETE` at 14:32. Take us back to 14:31."',
        ],
      ],
    },
    text(`
- Your host probably offers point-in-time recovery. Check that it is **on**, and how many days it keeps.
- Don't count a replica as a backup. It repeats your \`DELETE\` within milliseconds.
- Once a quarter, restore into a new database, count some rows, and write down how long it took. That number is your real recovery time.

## Watch these five numbers

These five numbers tell you early that something is going wrong. Put them on a dashboard, with an alert on each.
`),
    {
      t: 'table',
      caption: 'A small dashboard that catches most problems',
      head: ['Watch', 'Where', 'Worry when'],
      rows: [
        ['Total time per query', '`pg_stat_statements`', 'One query takes more than a third of all time'],
        ['Oldest open transaction', '`pg_stat_activity.xact_start`', 'Older than a few minutes'],
        ['Connections in use', '`pg_stat_activity`', 'Above 80% of `max_connections`'],
        ['Dead rows', '`pg_stat_user_tables.n_dead_tup`', 'Growing, with an old `last_autovacuum`'],
        ['Free disk space', 'Your host', 'Below 20%. A full disk stops all writes.'],
      ],
    },
    checkYourself(
      {
        id: 'stolen-analyst',
        read: 'one-role-per-program',
        q: 'A reporting tool lets an attacker run any SQL. It connects as `analyst`, a role that may only read `orders` and `roasteries`. What can the attacker do?',
        options: [
          { text: 'Read these two tables', ok: true },
          {
            text: 'Nothing, the role stops the attack',
            hint: 'The SQL does reach Postgres. What is this role allowed to do?',
          },
          {
            text: 'Everything, because the hole is in the tool',
            hint: 'The tool lets the SQL through. In whose name does Postgres run it?',
          },
        ],
        why: 'The role doesn’t close the hole, but it limits the damage. As `postgres`, the same attacker could read every table and drop them all.',
        proof: {
          setup: `GRANT SELECT ON orders, roasteries TO analyst`,
          sql: `SET ROLE analyst; SELECT email FROM customers`,
          is: 'error: permission denied for table customers',
        },
      },
      {
        id: 'forgotten-where',
        read: 'row-level-security-a-where-nobody-can-forget',
        q: 'Row-level security protects `orders`. A developer adds a new page and forgets the `WHERE roastery_id = …`. What does Kintamani Labs see on it?',
        options: [
          { text: 'Their own orders', ok: true },
          { text: 'The orders of every roastery', hint: 'The query doesn’t have the condition. Who adds it now?' },
          {
            text: 'An error message',
            hint: 'The query is valid SQL. What does the table do before it hands out any rows?',
          },
        ],
        why: 'The policy belongs to the table, so it applies to every query, even when the developer forgets the condition.',
      },
      {
        id: 'policy-ignored',
        read: 'row-level-security-a-where-nobody-can-forget',
        q: 'You switched on row-level security and wrote a policy, but your app still sees every order. What is the most likely reason?',
        options: [
          { text: 'It connects as the owner of the table', ok: true },
          { text: 'A policy only works after a restart', hint: 'It works at once. For whom does it not apply?' },
          {
            text: '`SELECT *` goes around the policy',
            hint: '`*` chooses columns, and a policy chooses rows. Does it matter who is asking?',
          },
        ],
        why: 'Policies don’t apply to the owner of the table or to a superuser. Give the app a role of its own. If it has to be the owner, add `FORCE ROW LEVEL SECURITY`.',
      },
      {
        id: 'left-behind',
        read: 'row-level-security-a-where-nobody-can-forget',
        q: "A request runs `SET app.roastery_id = '1'` on a connection from the pool, and finishes. The next request gets the same connection and forgets to set anything. What does it see?",
        options: [
          { text: 'Orders of roastery 1, because the setting is still there', ok: true },
          {
            text: 'No orders, because the setting is gone',
            hint: '`SET LOCAL` would be gone. How long does a plain `SET` last?',
          },
          {
            text: 'All orders, because nothing is set',
            hint: 'Is nothing set? What did the last request leave behind?',
          },
        ],
        why: 'A plain `SET` lasts until the connection closes, and a pool keeps its connections open. `SET LOCAL` ends together with the transaction.',
      },
      {
        id: 'out-of-connections',
        read: 'connections-are-expensive',
        q: '400 serverless functions each open a connection. Postgres refuses new ones, although its CPU is nearly idle. What helps?',
        options: [
          { text: 'A pooler between the functions and Postgres', ok: true },
          { text: 'A server with a faster CPU', hint: 'The CPU has nothing to do. What has run out?' },
          {
            text: 'An index for the slowest query',
            hint: 'The queries are fast enough. What do most of the 400 connections do between two queries?',
          },
        ],
        why: 'Most of the connections sit idle. With a pooler, the functions share a few dozen real ones, and each function only holds one for a short time.',
      },
      {
        id: 'back-to-1431',
        read: 'test-your-backups',
        q: 'At 14:32, somebody deleted all orders. Which of these brings back **every** order?',
        options: [
          { text: 'A base backup with the WAL archive', ok: true },
          { text: 'A `pg_dump` from last night', hint: 'What about the orders that came in this morning?' },
          { text: 'A replica in another data centre', hint: 'What did the replica do at 14:32?' },
        ],
        why: 'With the archive, you can go back to 14:31. The dump only knows last night, and the replica has repeated the `DELETE`.',
      },
    ),
    yourTurn,
    drill({
      id: 'operations',
      title: 'Customers see only their own orders',
      prompt: `The mobile app connects as \`app_user\` and sets \`app.customer_id\` for each request. Protect \`orders\` so that \`app_user\` can \`SELECT\` **only the rows of that customer**. The setting may be missing, and then nothing must be visible.`,
      setup: `CREATE FUNCTION current_customer() RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.customer_id', true), '')::bigint
$$;`,
      starter: `-- current_customer() returns the id from the setting, or NULL\nGRANT SELECT ON orders TO app_user;\n`,
      solution: `GRANT SELECT ON orders TO app_user;\n\nALTER TABLE orders ENABLE ROW LEVEL SECURITY;\n\nCREATE POLICY own_orders ON orders\n  FOR SELECT TO app_user\n  USING (customer_id = current_customer());`,
      probe: `
        CREATE TEMP TABLE probe (n INT, who TEXT, visible TEXT);
        GRANT ALL ON probe TO app_user;
        CREATE FUNCTION pg_temp.look() RETURNS TEXT LANGUAGE plpgsql AS $$
        BEGIN RETURN (SELECT coalesce(string_agg(id::text, ', ' ORDER BY id), 'nothing') FROM orders);
        EXCEPTION WHEN insufficient_privilege THEN RETURN 'permission denied'; END $$;
        SET ROLE app_user;
        SET app.customer_id = '102';
        INSERT INTO probe VALUES (1, 'customer 102', pg_temp.look());
        SET app.customer_id = '104';
        INSERT INTO probe VALUES (2, 'customer 104', pg_temp.look());
        SET app.customer_id = '';
        INSERT INTO probe VALUES (3, 'no customer set', pg_temp.look());
        SELECT who, visible FROM probe ORDER BY n;`,
      hidden: `INSERT INTO orders (id, customer_id, roastery_id, status, total_idr) OVERRIDING SYSTEM VALUE VALUES (6001, 104, 1, 'paid', 100);`,
      hiddenNote: 'Customer 104 has an order there.',
      hints: [
        'Three steps: grant, enable row-level security on the table, create a policy.',
        '`CREATE POLICY name ON orders FOR SELECT TO app_user USING (condition);`',
      ],
      debrief:
        'With row security enabled and no policy, `app_user` sees nothing at all. That is a safe default. It is also the most common reason why somebody says "my table is suddenly empty".',
      accept: [
        `grant select on orders to app_user; alter table orders enable row level security; create policy p on orders using (current_customer() is not null and customer_id = current_customer())`,
      ],
      reject: [
        `GRANT SELECT ON orders TO app_user; ALTER TABLE orders ENABLE ROW LEVEL SECURITY`,
        `GRANT SELECT ON orders TO app_user; CREATE POLICY p ON orders TO app_user USING (customer_id = current_customer())`,
        `GRANT SELECT ON orders TO app_user; ALTER TABLE orders ENABLE ROW LEVEL SECURITY; CREATE POLICY p ON orders TO app_user USING (current_customer() IS NULL OR customer_id = current_customer())`,
      ],
    }),
    docs(
      ['Row security policies', 'https://www.postgresql.org/docs/current/ddl-rowsecurity.html'],
      ['Privileges', 'https://www.postgresql.org/docs/current/ddl-priv.html'],
      ['PgBouncer features by pool mode', 'https://www.pgbouncer.org/features.html'],
      ['Backup and point-in-time recovery', 'https://www.postgresql.org/docs/current/continuous-archiving.html'],
    ),
  ],
})
