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
  id: 'nulls',
  n: 9,
  title: 'The ghost customer: NULL',
  part: 'first-month',
  roast: 'medium',
  question: 'Why does one empty cell make a whole result disappear?',
  goals: ['Think in true, false and unknown', 'Avoid the NOT IN trap', 'Compare and default safely'],
  blocks: [
    message(
      'ayu',
      '#customers · Monday, 9:12 AM',
      `The Monday promo went out to **0 people**. Did everyone unsubscribe over the weekend? The log shows no errors at all.`,
    ),
    text(`
At the door of a party, there's a list of people who aren't welcome, and everyone else can come in. Ayu's script works the same way. It asks for the customers whose id is \`NOT IN\` the opt-out list, and read aloud, that sounds right. Kedai has eight customers and three rows in \`opt_outs\`, so somebody should have received an email.
`),
    example({
      id: 'not-in',
      title: 'Monday’s promo list',
      presets: [
        {
          label: 'The script',
          sql: `SELECT id, email FROM customers\nWHERE id NOT IN (SELECT customer_id FROM opt_outs);`,
          note: 'No rows and no error, so there was nothing for the log to show.',
        },
        {
          label: 'The list',
          sql: `SELECT customer_id, email FROM opt_outs;`,
          note: 'A guest unsubscribed without an account, so one `customer_id` is `NULL`.',
        },
        {
          label: 'One comparison',
          sql: `SELECT 101 <> 102 AS not_dimas,\n  101 <> NULL AS not_the_guest,\n  (101 <> 102 AND 101 <> NULL) AS both;`,
          ask: 'Is 101 different from *unknown*?',
          note: "Postgres can't tell. The guest *might* be 101, so the answer is unknown. `true AND unknown` is unknown as well, and `WHERE` only keeps rows where the answer is true.",
        },
        {
          label: 'The fix',
          sql: `SELECT c.id, c.email FROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM opt_outs o WHERE o.customer_id = c.id\n);`,
          note: '`NOT EXISTS` asks "is there a matching row?", and the answer to that is always yes or no. Use it whenever you would have written `NOT IN` with a subquery.',
        },
      ],
    }),
    idea(
      'NULL means "I don’t know"',
      `Back at the party, one name on the list is smudged. Is it yours? The person at the door can't rule it out, so nobody gets in, and that is what happened to the promo.

\`NULL\` is that smudged name. It is different from zero, from an empty string and from JavaScript's \`null\`. If you ask whether two smudged names are the same, the only possible answer is "no idea", so \`NULL = NULL\` isn't true. A comparison in SQL can be true, false or unknown, and \`WHERE\` throws away the last two.`,
    ),
    {
      t: 'table',
      caption: 'NULL in SQL and in TypeScript',
      head: ['You want', 'SQL', 'TypeScript'],
      rows: [
        ['Is it missing?', '`x IS NULL`', '`x === null`'],
        ['Is it different, NULL included?', '`x IS DISTINCT FROM y`', '`x !== y`'],
        ['First value that exists', '`coalesce(a, b, c)`', '`a ?? b ?? c`'],
        ['Turn a value into NULL', '`nullif(x, 0)`', '`x === 0 ? null : x`'],
        ['Join text, skip missing parts', "`concat_ws(' ', a, b)`", "`[a, b].filter(v => v !== null).join(' ')`"],
      ],
    },
    text(`
## Everything except one value

\`<>\` has the same blind spot. "Every order that isn't decaf" sounds as if it includes the orders whose bean nobody wrote down.
`),
    comparison({
      id: 'is-distinct',
      title: 'Not equal is not “everything else”',
      weaker: {
        tag: 'Skips beans we don’t know',
        sql: `SELECT id, bean FROM orders\nWHERE roastery_id = 2\n  AND bean <> 'Decaf Blend';`,
      },
      better: {
        tag: 'Keeps them',
        sql: `SELECT id, bean FROM orders\nWHERE roastery_id = 2\n  AND bean IS DISTINCT FROM 'Decaf Blend';`,
      },
      why: `\`NULL <> 'Decaf Blend'\` is unknown, so \`WHERE\` drops the row. \`IS DISTINCT FROM\` treats \`NULL\` as a value you can compare, the way \`!==\` does.`,
    }),
    text(`
## Defaults and divisions

When a bank doesn't have your name, its letter starts with "Dear customer". Our greeting needs a fallback like that, for people who left their name empty.

Divisions need some care too. An average per order has no answer for a customer without orders, and in SQL, dividing by zero stops the whole query.
`),
    example({
      id: 'coalesce',
      title: 'Fill in the blanks',
      presets: [
        {
          label: 'coalesce',
          sql: `SELECT id, nickname, full_name, handle,\n  coalesce(nickname, full_name, handle) AS greeting\nFROM customers\nWHERE id <= 104;`,
          note: 'You get the first value that isn\'t `NULL`. Krisna has only a handle, and `handle` is `NOT NULL`, so nobody is greeted with "Hi null".',
        },
        {
          label: '|| spreads NULL',
          sql: `SELECT handle,\n  'Hi ' || nickname       AS with_pipes,\n  concat('Hi ', nickname) AS with_concat\nFROM customers\nWHERE id IN (101, 102);`,
          ask: 'Dimas has no nickname, so that cell is `NULL`. What does `||` make of "Hi " and `NULL`?',
          note: 'The whole greeting becomes `NULL`, because text joined with something unknown is unknown too. `concat()` treats `NULL` as empty text instead.',
        },
        {
          label: 'nullif',
          sql: `SELECT c.handle,\n  round(1.0 * coalesce(sum(o.total_idr), 0)\n    / nullif(count(o.id), 0)) AS avg_idr\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nGROUP BY c.id, c.handle\nORDER BY avg_idr DESC NULLS LAST;`,
          note: 'Putri has no orders, so `coalesce` makes her total 0. Without `nullif`, dividing that by 0 orders stops the whole query with "division by zero". `NULLS LAST` matters too: a descending sort puts `NULL` first.',
        },
        {
          label: 'UNIQUE allows many',
          sql: `CREATE TABLE phones (number TEXT UNIQUE);\nINSERT INTO phones VALUES (NULL), (NULL);\nSELECT count(*) AS unknown_phones FROM phones;`,
          ask: 'The column is `UNIQUE`. Can it hold two `NULL`s?',
          note: "Yes, because two unknown values don't count as equal. If you want at most one, write `UNIQUE NULLS NOT DISTINCT`.",
        },
      ],
    }),
    {
      t: 'snippet',
      id: 'null-types',
      title: 'Put `| null` in the type',
      md: `A column without \`NOT NULL\` needs \`| null\` in its type. Take care when you parse it, too: \`Number(null)\` is \`0\`, so a quick conversion turns "unknown" into zero.`,
    },
    checkYourself(
      {
        id: 'safe-list',
        read: 'top',
        q: '`WHERE c.id NOT IN (SELECT customer_id FROM opt_outs)` finds nobody, because one `customer_id` is `NULL`. Which change fixes that?',
        options: [
          { text: 'Rewrite it with `NOT EXISTS`', ok: true },
          {
            text: 'Rewrite it with `c.id <> ALL (…)`',
            hint: 'That still compares `c.id` with every entry on the list. What is the result for the `NULL`?',
          },
          {
            text: 'Write `SELECT DISTINCT customer_id` inside',
            hint: '`DISTINCT` removes repeated values. Is the `NULL` gone after that?',
          },
        ],
        why: '`NOT EXISTS` asks whether there is a matching row. A `NULL` never matches, so it no longer affects the other customers.',
        proof: {
          sql: `SELECT count(*) FROM customers c WHERE NOT EXISTS (SELECT 1 FROM opt_outs o WHERE o.customer_id = c.id)`,
          is: '6',
        },
      },
      {
        id: 'everything-but-decaf',
        read: 'everything-except-one-value',
        q: 'One of the 20 orders has Decaf Blend as its `bean`, and two have no bean written down. What does this query count?',
        sql: `SELECT count(*)\nFROM orders\nWHERE bean <> 'Decaf Blend';`,
        options: [
          { text: '17', ok: true },
          { text: '19', hint: "Take an order without a bean. Is `NULL <> 'Decaf Blend'` true?" },
          {
            text: '18',
            hint: 'You left out the two orders without a bean, and that is right. Which other order doesn’t pass?',
          },
        ],
        why: "For the two orders without a bean, the comparison is unknown, and `WHERE` drops them. With `bean IS DISTINCT FROM 'Decaf Blend'` you get 19.",
        proof: { is: '17' },
      },
      {
        id: 'greet-kenji',
        read: 'defaults-and-divisions',
        q: 'Krisna has a handle, `ksaputra`, but no full name. Which expression still gives you something to print for him?',
        options: [
          { text: '`coalesce(full_name, handle)`', ok: true },
          {
            text: "`full_name || ' (' || handle || ')'`",
            hint: 'What do you get when you join a text with something unknown?',
          },
          {
            text: '`nullif(full_name, handle)`',
            hint: '`nullif` can turn a value into `NULL`. Does Krisna need more of those?',
          },
        ],
        why: '`coalesce` returns the first value that isn’t `NULL`, so for Krisna you get the handle. With `||`, one unknown part makes the whole text unknown.',
        proof: {
          sql: `SELECT coalesce(full_name, handle), full_name || ' (' || handle || ')', nullif(full_name, handle) FROM customers WHERE id = 103`,
          is: 'ksaputra, NULL, NULL',
        },
      },
      {
        id: 'no-orders-yet',
        read: 'defaults-and-divisions',
        q: 'A report shows `100.0 * refunded / nullif(orders, 0)` for each roastery. A new roastery has no orders yet. What is in its cell?',
        options: [
          { text: '`NULL`', ok: true },
          { text: '0', hint: '`nullif(0, 0)` gives you `NULL`. What is a number divided by something unknown?' },
          {
            text: 'Nothing, the query stops with "division by zero"',
            hint: 'That happens without `nullif`. What does `nullif` turn the 0 into?',
          },
        ],
        why: '`nullif` turns the 0 into `NULL`, and dividing by `NULL` gives `NULL`. That is the right answer here, because a roastery without orders has no refund rate.',
        proof: { sql: `SELECT 100.0 * 0 / nullif(0, 0)`, is: 'NULL' },
      },
      {
        id: 'priya-on-top',
        read: 'defaults-and-divisions',
        q: 'You sort customers by their average order with `ORDER BY avg_idr DESC`. Putri is at the top, and she has never ordered. Why?',
        options: [
          { text: 'A descending sort puts `NULL` first', ok: true },
          {
            text: 'Her average was calculated wrongly',
            hint: 'It is `NULL`, which is correct for somebody without orders. Where does a sort put unknown values?',
          },
          {
            text: 'Without orders, she is sorted by name',
            hint: '`ORDER BY` only looks at the average. What is Putri’s average?',
          },
        ],
        why: 'Postgres treats `NULL` as larger than every value when it sorts. Add `NULLS LAST` to send it to the end.',
        proof: { sql: `SELECT x FROM (VALUES (1), (NULL), (3)) v (x) ORDER BY x DESC`, is: 'NULL / 3 / 1' },
      },
    ),
    yourTurn,
    drill({
      id: 'other-reasons',
      title: 'Why did they leave?',
      prompt: `Ayu already knows the people who opted out because they got mail too often. Return the \`email\` of everybody else in \`opt_outs\`: every row whose \`reason\` is something other than \`too_frequent\`. People who gave **no** reason count as well. You write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT email\nFROM opt_outs\nWHERE reason IS DISTINCT FROM 'too_frequent';`,
      hidden: `INSERT INTO opt_outs (email, reason) VALUES ('x@y.dev', NULL), ('z@y.dev', 'too_frequent'), ('w@y.dev', 'moved_away');`,
      hiddenNote: 'More people gave no reason there.',
      hints: [
        "Try `reason <> 'too_frequent'` first and count the rows. Who is missing?",
        '`IS DISTINCT FROM` compares like `<>`, but treats `NULL` as an ordinary value.',
      ],
      debrief:
        'With `<>`, Lukman is missing: comparing his `NULL` gives neither true nor false, and `WHERE` keeps only what is true.',
      accept: [
        `SELECT email FROM opt_outs WHERE reason <> 'too_frequent' OR reason IS NULL`,
        `SELECT email FROM opt_outs WHERE coalesce(reason, '') <> 'too_frequent'`,
      ],
      reject: [
        `SELECT email FROM opt_outs WHERE reason <> 'too_frequent'`,
        `SELECT email FROM opt_outs WHERE reason IS NULL`,
        `SELECT email FROM opt_outs`,
      ],
    }),
    drill({
      id: 'nulls',
      title: 'Send the promo to the right people',
      prompt: `Return \`id\` and \`email\` of every customer who may receive the promo. A person opted out if a row in \`opt_outs\` matches their **id or their email**. Some rows have no \`customer_id\`.`,
      starter: `SELECT id, email\nFROM customers\nWHERE id NOT IN (SELECT customer_id FROM opt_outs);`,
      solution: `SELECT c.id, c.email\nFROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM opt_outs o\n  WHERE o.customer_id = c.id OR o.email = c.email\n);`,
      hidden: `INSERT INTO opt_outs (customer_id, email) VALUES (NULL, 'putri@app.dev'), (105, 'old-address@data.io');`,
      hiddenNote: 'One customer opted out by email only, and one with an address they no longer use.',
      hints: [
        'Use `NOT EXISTS` with a subquery that looks at the current customer.',
        'Two ways to match means an `OR` inside the subquery.',
      ],
      debrief:
        'The hidden data has an opt-out without a `customer_id` and one with an old email. You are legally bound to respect an unsubscribe, so match on everything you know about the person.',
      accept: [
        `SELECT id, email FROM customers WHERE id NOT IN (SELECT customer_id FROM opt_outs WHERE customer_id IS NOT NULL) AND email NOT IN (SELECT email FROM opt_outs)`,
        `SELECT c.id, c.email FROM customers c LEFT JOIN opt_outs o ON o.customer_id = c.id OR o.email = c.email WHERE o.id IS NULL`,
      ],
      reject: [
        `SELECT id, email FROM customers WHERE id NOT IN (SELECT customer_id FROM opt_outs WHERE customer_id IS NOT NULL)`,
        `SELECT id, email FROM customers WHERE email NOT IN (SELECT email FROM opt_outs)`,
      ],
    }),
    docs(
      ['Comparison functions and NULL', 'https://www.postgresql.org/docs/current/functions-comparison.html'],
      ['COALESCE and NULLIF', 'https://www.postgresql.org/docs/current/functions-conditional.html'],
    ),
  ],
})
