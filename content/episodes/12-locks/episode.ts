import { checkYourself, docs, drill, episode, example, message, text, yourTurn } from '#content/blocks.ts'

export default episode({
  id: 'locks',
  n: 12,
  title: 'Two people, one row: locks and isolation',
  part: 'busy-days',
  roast: 'dark',
  question: 'What do two transactions see when they meet?',
  goals: ['Recognise a lost update', 'Avoid deadlocks', 'Build a job queue on one table'],
  blocks: [
    message(
      'tari',
      '#packing · Saturday, 10:02 AM',
      `Our sale started two minutes ago. We had **one** bag of Toraja Sapan left, and **two** people have already paid for it. How can that happen? The shop checks the stock before it sells.`,
    ),
    text(`
Tari is right: the code does look at the stock first, and that works as long as one customer shops at a time. This page runs a single Postgres session, so it can't show two people at once. The traces below were recorded on a real Postgres 19 server with several connections. Read them from top to bottom.

## The lost update

The note on the office coffee tin says "10 capsules". Two colleagues read it at the same moment, each takes one, and each writes down 9. There are 8 left in the tin.
`),
    {
      t: 'trace',
      id: 'trace-oversell',
      title: 'Check in code, then write',
      key: 'oversell',
      md: 'Both checkouts read 1, compute 0 and succeed. The second write overwrites the first, and nobody gets an error.',
    },
    {
      t: 'trace',
      id: 'trace-guarded',
      title: 'Check and write in one statement',
      key: 'guarded',
      md: 'An `UPDATE` locks the row it changes until its transaction ends. The second one has to wait, and then it looks at the row again.',
    },
    text(`
## Reading never waits for writing

Postgres keeps old versions of a row. So a \`SELECT\` never waits for an \`UPDATE\`, and an \`UPDATE\` never waits for a \`SELECT\`. Somebody only has to wait when there are two **writers of the same row**. This is called [[MVCC]], and {ep:explain} shows what it costs.
`),
    text(`
## When one statement is not enough

Sometimes you have to read a row, work something out in TypeScript, and then write. \`SELECT … FOR UPDATE\` takes the row lock when you read, so nobody can change the row in the meantime. Whoever wants to change it has to wait for you, so keep that part short.
`),
    example({
      id: 'for-update',
      title: 'Lock while you read',
      presets: [
        {
          label: 'FOR UPDATE',
          sql: `BEGIN;\nSELECT bags FROM inventory\nWHERE product_id = 7\nFOR UPDATE;                     -- the row is yours until COMMIT\n\nUPDATE inventory SET bags = 0\nWHERE product_id = 7;\nCOMMIT;`,
          note: 'Another session that runs the same `SELECT … FOR UPDATE` waits here. A plain `SELECT` does not.',
        },
        {
          label: 'Version column',
          sql: `ALTER TABLE products ADD COLUMN version INT NOT NULL DEFAULT 1;\n\n-- the edit form was opened when version was 1\nUPDATE products\nSET price_idr = 95000, version = version + 1\nWHERE id = 1 AND version = 1\nRETURNING version;\n\n-- a second tab, opened at the same time, saves later\nUPDATE products\nSET price_idr = 85000, version = version + 1\nWHERE id = 1 AND version = 1\nRETURNING version;`,
          note: 'A form can stay open for minutes, and you can\'t hold a lock that long. Save only if nobody changed the row in the meantime. If you get zero rows back, show "this was edited by someone else".',
        },
      ],
    }),
    text(`
## Deadlock

One child has the scissors and waits for the glue. The other has the glue and waits for the scissors. Neither lets go, so somebody has to step in.

In a deadlock, two transactions each hold a row that the other one needs, so neither can continue. After one second Postgres notices and cancels one of them. Your data stays correct, but one user sees an error.
`),
    {
      t: 'trace',
      id: 'trace-deadlock',
      title: 'Two carts, opposite order',
      key: 'deadlock',
      md: 'You avoid this by always locking rows in the same order, here by sorting the cart by `product_id` before you update the stock. For the rare deadlock that still happens, retry on error code `40P01`.',
    },
    text(`
## What does a transaction see?

While your transaction runs, others keep committing. The [[isolation level]] decides how much of that you get to see.
`),
    {
      t: 'table',
      caption: 'Isolation levels in Postgres',
      head: ['Level', 'Each statement sees', 'Use it for'],
      rows: [
        [
          '`READ COMMITTED` (default)',
          'Everything committed before *that statement* started',
          'Nearly all web requests, together with guarded updates',
        ],
        [
          '`REPEATABLE READ`',
          'One snapshot, taken at the first statement',
          'Reports whose numbers must agree with each other',
        ],
        [
          '`SERIALIZABLE`',
          'As if transactions ran one after another',
          'Rules that span several rows. Be ready to retry on code `40001`.',
        ],
      ],
    },
    {
      t: 'trace',
      id: 'trace-repeatable',
      title: 'A frozen snapshot',
      key: 'repeatable',
      md: 'A higher level gives you fewer silent surprises, but in return your code has to catch these errors and retry.',
    },
    text(`
## A job queue in one table

Kedai sends emails from the \`email_jobs\` table. When several workers run at once, each job should go to one of them, and no worker should have to wait for another. That is what \`FOR UPDATE SKIP LOCKED\` is for.
`),
    {
      t: 'trace',
      id: 'trace-queue',
      title: 'Two workers and a crash',
      key: 'queue',
      md: 'This example uses its own jobs, not the ones in your `email_jobs` table. Both workers keep their transaction open while they send. That is the simplest way, and it is fine for work that takes a moment. No job is lost, but a job can run **twice** if a worker dies after sending and before `COMMIT`. This is called *at-least-once* delivery. Pass the job id to your email provider as an idempotency key, so that it ignores the second send.',
    },
    {
      t: 'snippet',
      id: 'queue-worker',
      title: 'A worker that survives a crash',
      md: `If the work takes longer, don't hold a lock all that time. Claim the job with one short statement, do the slow work, then mark the job as done. A crash now leaves the job in \`sending\`, because no lock disappears with the worker. So the claim writes the time into \`claimed_at\`, and it also looks for jobs that were taken more than five minutes ago. In a real queue, count the attempts as well, and set a job to \`failed\` after a few of them.`,
    },
    checkYourself(
      {
        id: 'likes',
        read: 'the-lost-update',
        q: 'A post has 100 likes. Two servers each read 100, add 1 in TypeScript, and write the result back. What does the table say?',
        options: [
          { text: '101', ok: true },
          { text: '102', hint: 'Which number does the second server write?' },
          {
            text: '101, and the second server gets an error',
            hint: 'Both write a plain number into the same cell. What could Postgres object to?',
          },
        ],
        why: 'Both write 101, so one like is lost, and nobody gets an error. Let Postgres do the adding, `SET likes = likes + 1`, and the second update starts from the new number.',
      },
      {
        id: 'long-report',
        read: 'reading-never-waits-for-writing',
        q: 'A report reads the whole `orders` table for two minutes. What happens to the checkouts in the meantime?',
        options: [
          { text: 'They go on as usual', ok: true },
          {
            text: 'They wait until the report is done',
            hint: 'The report changes nothing. When does Postgres make one transaction wait for another?',
          },
          {
            text: 'They work, but the report shows half of each order',
            hint: 'Postgres keeps old versions of a row. Which version does the report get to see?',
          },
        ],
        why: 'Readers and writers don’t block each other. The report sees the rows as they were when it started, and the checkouts write new versions next to them.',
      },
      {
        id: 'wiki-page',
        read: 'when-one-statement-is-not-enough',
        q: 'Two colleagues edit the same wiki page, and each of them takes ten minutes. How do you make sure that neither overwrites the other without noticing?',
        options: [
          { text: 'Store a version number and compare it when saving', ok: true },
          {
            text: 'Lock the row with `FOR UPDATE` when the form opens',
            hint: 'How long would that lock last if one of them goes for a coffee?',
          },
          {
            text: 'Put the `UPDATE` into a transaction',
            hint: 'The transaction starts when they press Save. When did they read the old text?',
          },
        ],
        why: 'The `UPDATE` only matches while the version is still the one you opened. If it changes zero rows, somebody saved before you, and your app can tell you.',
      },
      {
        id: 'transfers',
        read: 'deadlock',
        q: 'A bank transfer first locks the account that pays, then the one that receives. When can two transfers end in a deadlock?',
        options: [
          { text: 'When Ana pays Ben while Ben pays Ana', ok: true },
          {
            text: 'When Ana pays Ben twice at the same time',
            hint: 'Both start with Ana’s account. Can the second transfer already hold something that the first one needs?',
          },
          {
            text: 'When Ana and Ben both pay Cleo',
            hint: 'One of them has to wait for Cleo’s account. Is anybody waiting for the transfer that waits?',
          },
        ],
        why: 'Each transfer holds one account and waits for the other one. If you always lock the two accounts in the same order, for example the lower id first, this can’t happen.',
      },
      {
        id: 'moving-report',
        read: 'what-does-a-transaction-see',
        q: 'A report runs two queries in one transaction at the default level: total revenue, then revenue per day. The days don’t add up to the total. What happened?',
        options: [
          { text: 'An order was saved between the two queries', ok: true },
          {
            text: 'The second query saw an order that wasn’t committed',
            hint: 'The level is called `READ COMMITTED`. When does each statement take its look?',
          },
          {
            text: 'The sums were rounded differently',
            hint: 'Rupiah are whole numbers here, so nothing is rounded. What could have changed after the first query?',
          },
        ],
        why: 'At `READ COMMITTED`, every statement sees what was committed before it started. With `REPEATABLE READ`, both queries read the same snapshot.',
      },
      {
        id: 'waiting-workers',
        read: 'a-job-queue-in-one-table',
        q: 'Five workers fetch the oldest queued job with `LIMIT 1 FOR UPDATE`, and somebody forgot `SKIP LOCKED`. What do you see?',
        options: [
          { text: 'One of them works, and four wait', ok: true },
          {
            text: 'Each of them works on a different job',
            hint: 'All five look for the oldest job. Which one is that for each of them?',
          },
          { text: 'All five send the same email', hint: 'What does the row lock do to the other four?' },
        ],
        why: 'They all want the same row, and only one of them can lock it. With `SKIP LOCKED`, the others skip that row and take the next job.',
      },
    ),
    yourTurn,
    drill({
      id: 'two-bags',
      title: 'Two bags, if there are two',
      prompt: `A customer buys **2 bags of product 4**. Write **one** statement that takes them out of \`inventory\` and returns how many \`bags\` are left. If there are fewer than two, it changes nothing and returns no row, without an error.`,
      starter: `SELECT bags FROM inventory WHERE product_id = 4;`,
      solution: `UPDATE inventory\nSET bags = bags - 2\nWHERE product_id = 4\n  AND bags >= 2\nRETURNING bags;`,
      hidden: `UPDATE inventory SET bags = 1 WHERE product_id = 4;`,
      hiddenNote: 'Only one bag is left there.',
      text: [
        {
          must: '\\bupdate\\b',
          message: 'Reading the stock is not enough. The statement has to change it: use `UPDATE`.',
        },
      ],
      hints: [
        'Let the database calculate: `SET bags = bags - 2`.',
        'The check belongs in the same statement, in the `WHERE`.',
        '`RETURNING bags` gives you the new number.',
      ],
      debrief:
        'Two customers can run this at the same moment. The second one waits for the first, and then Postgres checks `bags >= 2` again on the new number. In your code, zero rows mean “sold out”.',
      accept: [
        `WITH taken AS (UPDATE inventory i SET bags = i.bags - 2 WHERE i.product_id = 4 AND i.bags - 2 >= 0 RETURNING i.bags) SELECT bags FROM taken`,
      ],
      reject: [
        `UPDATE inventory SET bags = greatest(bags - 2, 0) WHERE product_id = 4 RETURNING bags`,
        `UPDATE inventory SET bags = 1 WHERE product_id = 4 RETURNING bags`,
      ],
    }),
    drill({
      id: 'locks',
      title: 'Claim the next job',
      prompt: `Write **one** statement for a worker: take the **oldest** \`queued\` email job, set its \`status\` to \`sending\` and its \`claimed_at\` to the current time, and return its \`id\` and \`template\`. Several workers run this at the same moment, and none of them should wait.`,
      starter: `UPDATE email_jobs\nSET status = 'sending'\nWHERE status = 'queued'\nRETURNING id, template;`,
      solution: `UPDATE email_jobs\nSET status = 'sending', claimed_at = now()\nWHERE id = (\n  SELECT id FROM email_jobs\n  WHERE status = 'queued'\n  ORDER BY created_at, id\n  LIMIT 1\n  FOR UPDATE SKIP LOCKED\n)\nRETURNING id, template;`,
      probe: `SELECT id, status, claimed_at > now() - interval '1 minute' AS claimed_just_now FROM email_jobs ORDER BY id`,
      hidden: `INSERT INTO email_jobs (customer_id, template, created_at) VALUES (104, 'welcome', '2026-01-01T00:00:00Z');`,
      hiddenNote: 'The oldest job there is not the one with the lowest id.',
      text: [
        {
          must: 'skip\\s+locked',
          message:
            'The rows are right for one worker, but several workers would all wait for the same job. Which clause skips rows that somebody else has locked?',
        },
        {
          must: 'for\\s+(no\\s+key\\s+)?update',
          message: '`SKIP LOCKED` belongs to a locking clause: `FOR UPDATE SKIP LOCKED`.',
        },
        { must: 'returning', message: 'The worker needs to know which job it got. Add `RETURNING id, template`.' },
      ],
      hints: [
        'One `UPDATE` can set two columns: `SET status = …, claimed_at = …`.',
        'Choose the id in a subquery: oldest first, `LIMIT 1`.',
        'Lock the chosen row inside the subquery with `FOR UPDATE SKIP LOCKED`.',
      ],
      debrief:
        "`claimed_at` is what saves the job if this worker crashes. After five minutes, the query from “A worker that survives a crash” can see that nobody finished it, and hands it to another worker. Without the time, the job would stay in `sending` forever. The grader reads the text of your answer here, because a page with one session can't make two workers collide. The recorded trace above shows the same clause with two real workers.",
      accept: [
        `WITH next AS (SELECT id FROM email_jobs WHERE status = 'queued' ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE email_jobs j SET status = 'sending', claimed_at = clock_timestamp() FROM next WHERE j.id = next.id RETURNING j.id, j.template`,
      ],
      reject: [
        `UPDATE email_jobs SET status = 'sending' WHERE id = (SELECT id FROM email_jobs WHERE status = 'queued' ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id, template`,
        `UPDATE email_jobs SET status = 'sending', claimed_at = now() WHERE id = (SELECT id FROM email_jobs WHERE status = 'queued' ORDER BY created_at LIMIT 1) RETURNING id, template`,
        `UPDATE email_jobs SET status = 'sending', claimed_at = now() WHERE id = (SELECT id FROM email_jobs WHERE status = 'queued' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id, template`,
      ],
    }),
    docs(
      ['Transaction isolation', 'https://www.postgresql.org/docs/current/transaction-iso.html'],
      ['Explicit locking and deadlocks', 'https://www.postgresql.org/docs/current/explicit-locking.html'],
      ['SKIP LOCKED', 'https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE'],
    ),
  ],
})
