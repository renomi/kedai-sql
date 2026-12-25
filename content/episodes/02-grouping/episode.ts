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
  id: 'grouping',
  n: 2,
  title: 'Grouping, and the order SQL really runs in',
  part: 'first-day',
  roast: 'light',
  question: 'How do many rows become one number, and why can’t WHERE see my alias?',
  goals: ['Total rows per group', 'Know which clause runs when', 'Do money math without surprises'],
  blocks: [
    message(
      'maya',
      '#general · Monday, 9:05 AM',
      `Good morning! Rafi's baby was born last night, so the database is yours now. I'm going to order more beans today, and I'd like to start with the roasteries that sell best. What are our **top roasteries by money collected**?
      Only the ones above Rp 250.000, please. The database writes that as 250000, without the dots.`,
    ),
    text(`
First we have to agree on what "money collected" means. At Kedai, a \`paid\` order becomes \`shipped\` when it leaves the warehouse, so both count. \`pending\` and \`refunded\` don't.

## Turn rows into groups

After a trip with friends, you sort the receipts by who paid and add up each pile. \`GROUP BY\` does the sorting, so rows with the same value end up in one bucket. An [[aggregate]] such as \`sum()\` or \`count()\` then turns each bucket into one row.
`),
    example({
      id: 'group-by',
      title: 'Orders per roastery',
      presets: [
        {
          label: 'One total',
          sql: `SELECT count(*) AS orders, sum(total_idr) AS rupiah\nFROM orders\nWHERE status IN ('paid', 'shipped');`,
          note: 'There is no `GROUP BY` here, so the whole table is one bucket and you get one row.',
        },
        {
          label: 'One row per roastery',
          sql: `SELECT roastery_id, count(*) AS orders, sum(total_idr) AS rupiah\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY roastery_id\nORDER BY rupiah DESC;`,
          note: 'This does what `Object.groupBy()` and a `reduce()` per group would do, except that the rows never leave the database.',
        },
        {
          label: 'Only the values',
          sql: `SELECT DISTINCT status\nFROM orders\nORDER BY status;`,
          note: '`DISTINCT` leaves out repeated rows, so you see each status once. Use it when you only want to know which values exist. As soon as you also want a count or a sum per value, you need `GROUP BY`.',
        },
        {
          label: 'Which bean?',
          sql: `SELECT roastery_id, bean, sum(total_idr) AS rupiah\nFROM orders\nGROUP BY roastery_id;`,
          fails: true,
          ask: 'Kintamani Labs sold more than one bean. Which one should appear on its single row?',
          note: "Postgres won't guess, so you get an error. Every column you select has to be in `GROUP BY` or inside an aggregate.",
        },
      ],
    }),
    text(`
## Which clause runs first

You tell a taxi driver where you want to go before anything else, although that is the last place you get to see. A query starts with its destination, too. You write \`SELECT\` first, but Postgres evaluates it almost last. Step through Maya's query and watch the rows change shape.
`),
    walkthrough({
      id: 'clause-order',
      title: 'Maya’s query, one clause at a time',
      steps: [
        {
          label: 'FROM',
          sql: `SELECT id, roastery_id, status, total_idr\nFROM orders\nORDER BY id;`,
          note: 'Start with every row of the table: 20 orders.',
        },
        {
          label: 'WHERE',
          sql: `SELECT id, roastery_id, status, total_idr\nFROM orders\nWHERE status IN ('paid', 'shipped')\nORDER BY id;`,
          note: 'Drop single rows. There are no groups yet, so `WHERE sum(…)` is an error, and there are no aliases yet either.',
        },
        {
          label: 'GROUP BY',
          sql: `SELECT roastery_id, array_agg(total_idr ORDER BY id) AS bucket\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY roastery_id\nORDER BY roastery_id;`,
          note: 'The fifteen rows that are left fall into four buckets. From here on, you can no longer get at the single rows.',
        },
        {
          label: 'HAVING',
          sql: `SELECT roastery_id, array_agg(total_idr ORDER BY id) AS bucket\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY roastery_id\nHAVING sum(total_idr) > 250000\nORDER BY roastery_id;`,
          note: 'Drop whole buckets. This filter runs after the grouping, so it can use the totals.',
        },
        {
          label: 'SELECT',
          sql: `SELECT roastery_id, sum(total_idr) AS collected\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY roastery_id\nHAVING sum(total_idr) > 250000;`,
          note: "Compute the output columns. The name `collected` is created here, which is why `WHERE` and `HAVING` can't use it.",
        },
        {
          label: 'ORDER BY',
          sql: `SELECT roastery_id, sum(total_idr) AS collected\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY roastery_id\nHAVING sum(total_idr) > 250000\nORDER BY collected DESC;`,
          note: 'Sort the finished rows. By now `collected` exists, so you can sort by it. A `LIMIT` would run after this, as the very last step.',
        },
      ],
    }),
    comparison({
      id: 'alias-in-where',
      title: 'Using an alias before it exists',
      weaker: {
        tag: 'Column does not exist',
        sql: `SELECT id, total_idr / 1000 AS thousands\nFROM orders\nWHERE thousands >= 200;`,
        fails: true,
      },
      better: {
        tag: 'Filter on the real column',
        sql: `SELECT id, total_idr / 1000 AS thousands\nFROM orders\nWHERE total_idr >= 200000\nORDER BY thousands DESC;`,
      },
      why: `\`WHERE\` runs before \`SELECT\` has created the alias, and \`HAVING\` can't see it either. \`ORDER BY\` can, and Postgres also allows it in \`GROUP BY\`.`,
    }),
    text(`
## Money math

Three friends split a lunch of Rp 100.000. Each of them pays Rp 33.333, and one rupiah is left over. In code, a rupiah like that gets lost easily.

Floating point can't hold 0.1 exactly, so small errors creep into your totals. That is why you store money as a whole number of the smallest unit you use. For rupiah, that is the amount without the dots. For dollars, it would be cents.

The catch, if you come from JavaScript, is that dividing two integers in SQL gives you an **integer** back. \`100000 / 3\` is 33333, and Postgres doesn't mention the rupiah that is left.
`),
    example({
      id: 'integer-division',
      title: 'From Rp 62.500 to 62.5K',
      presets: [
        {
          label: 'Integer ÷ integer',
          sql: `SELECT 62500 / 1000 AS sql_says;`,
          ask: 'A café menu would show Rp 62.500 as 62.5K, and JavaScript also gives you 62.5. What does Postgres say?',
          note: 'It says 62. Both sides are integers, so Postgres cuts off the fraction without telling you.',
        },
        {
          label: 'Make one side numeric',
          sql: `SELECT 62500 / 1000.0 AS exact,\n  round(62500 / 1000.0, 1) AS one_decimal;`,
          note: 'With `1000.0` it becomes a `NUMERIC` division, which keeps the fraction. Use `round(x, 1)` when you show the number to somebody.',
        },
        {
          label: 'Floats drift',
          sql: `SELECT 0.1::float8 + 0.2::float8 AS as_float,\n  0.1 + 0.2 AS as_numeric;`,
          note: 'The same `0.30000000000000004` you know from the browser console. `NUMERIC` calculates in decimals, so it gets this right.',
        },
      ],
    }),
    {
      t: 'snippet',
      id: 'count-is-a-string',
      title: 'count(*) arrives as "15"',
      md: `\`count()\`, and \`sum()\` over integers, return \`BIGINT\`. The driver hands you those as strings, and \`"12" + "3"\` is \`"123"\`. Cast to \`int\` in SQL if you are sure the number stays small, or parse the row as soon as it arrives in your code.`,
    },
    idea(
      'WHERE or HAVING?',
      `When you sort the receipts from a trip, you can throw out a stray one right away. Whose pile is above Rp 500.000, you only know after adding up. So a condition about one order goes in \`WHERE\`, and a condition about a total goes in \`HAVING\`. When both would work, use \`WHERE\`, because then Postgres has fewer rows to group.`,
    ),
    checkYourself(
      {
        id: 'one-bucket',
        read: 'turn-rows-into-groups',
        q: 'Three of the 20 orders are pending. How many rows does this return?',
        sql: `SELECT max(total_idr)\nFROM orders\nWHERE status = 'pending';`,
        options: [
          { text: 'One', ok: true },
          { text: 'Three', hint: 'Three rows pass the `WHERE`. What does `max()` do with a whole bucket of rows?' },
          {
            text: 'One per customer',
            hint: 'Which clause would sort the rows into buckets per customer? Is it there?',
          },
        ],
        why: 'Without `GROUP BY`, all the rows that pass the `WHERE` go into one bucket, and `max()` gives you one row for it.',
        proof: { is: '260000' },
      },
      {
        id: 'inside-aggregate',
        read: 'turn-rows-into-groups',
        q: '`created_at` is not in the `GROUP BY`. Does Postgres accept this query?',
        sql: `SELECT status, count(*),\n  max(created_at)\nFROM orders\nGROUP BY status;`,
        options: [
          { text: 'Yes, it returns one row per status', ok: true },
          {
            text: 'No, every column has to be in `GROUP BY`',
            hint: 'That is only true for columns that stand on their own. What is wrapped around `created_at`?',
          },
          {
            text: 'No, a query can have only one aggregate',
            hint: 'You have seen `count` and `sum` side by side. How many values does each of them give per bucket?',
          },
        ],
        why: 'A bucket has many dates but only one latest date. `max()` picks that one, so Postgres knows what to put into the row.',
        proof: {
          sql: `SELECT count(*) FROM (SELECT status, count(*), max(created_at) FROM orders GROUP BY status) x`,
          is: '4',
        },
      },
      {
        id: 'where-and-having',
        read: 'which-clause-runs-first',
        q: 'Which roasteries collected more than Rp 500.000? Only `paid` and `shipped` orders count. Where do the two conditions go?',
        options: [
          { text: 'The status in `WHERE`, the total in `HAVING`', ok: true },
          { text: 'Both in `WHERE`', hint: 'When `WHERE` looks at an order, has anything been added up yet?' },
          { text: 'Both in `HAVING`', hint: 'After the grouping, can you still see the status of a single order?' },
        ],
        why: 'The status belongs to a single order, so you can filter by it before you group. The total only exists after the grouping, so it goes into `HAVING`.',
        proof: {
          sql: `SELECT roastery_id FROM orders WHERE status IN ('paid', 'shipped') GROUP BY roastery_id HAVING sum(total_idr) > 500000 ORDER BY 1`,
          is: '1 / 4',
        },
      },
      {
        id: 'having-alias',
        read: 'which-clause-runs-first',
        q: 'Postgres says that the column `rupiah` does not exist. Why not?',
        sql: `SELECT roastery_id,\n  sum(total_idr) AS rupiah\nFROM orders\nGROUP BY roastery_id\nHAVING rupiah > 500000;`,
        options: [
          { text: '`SELECT` gives it that name after `HAVING` has run', ok: true },
          {
            text: '`HAVING` only works together with `count(*)`',
            hint: '`HAVING sum(total_idr) > 500000` works. What is different when you write only the name?',
          },
          {
            text: 'The name needs double quotes',
            hint: 'The name itself is fine, and `ORDER BY rupiah` would work. What sets `ORDER BY` apart from `HAVING`?',
          },
        ],
        why: 'Postgres evaluates `SELECT` almost last, and that is where the name is created. Repeat the sum in the condition: `HAVING sum(total_idr) > 500000`.',
        proof: { is: 'error: column "rupiah" does not exist' },
      },
      {
        id: 'percent',
        read: 'money-math',
        q: '3 of 20 orders are pending, which is 15%. What does this query say?',
        sql: `SELECT 3 / 20 * 100 AS percent;`,
        options: [
          { text: '0', ok: true },
          { text: '15', hint: 'Work it out from left to right. What is `3 / 20` when both numbers are integers?' },
          { text: '0.15', hint: 'Can the division of two integers give you a fraction in Postgres?' },
        ],
        why: '`3 / 20` is cut off to 0, and 0 times 100 stays 0. Start with a decimal number and you get 15: `100.0 * 3 / 20`.',
        proof: { is: '0' },
      },
    ),
    yourTurn,
    drill({
      id: 'price-range',
      title: 'The menu at a glance',
      prompt: `Maya is planning a page that lists the roasteries. For each roastery, return its \`roastery_id\`, how many products it has, its lowest price and its highest price. It is all in \`products\`. You write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT roastery_id, count(*) AS products,\n  min(price_idr) AS cheapest, max(price_idr) AS dearest\nFROM products\nGROUP BY roastery_id;`,
      hidden: `INSERT INTO roasteries (id, slug, name, city) OVERRIDING SYSTEM VALUE VALUES (5, 'arjuno', 'Arjuno Roast', 'Malang'); INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (5, 'ARJ-1', 'Arjuno One', 105000), (3, 'MER-2', 'Lereng', 85000), (1, 'KIN-3', 'Luwak', 495000);`,
      hiddenNote: 'It has one more roastery and a few more products.',
      hints: [
        'One row per roastery means `GROUP BY roastery_id`.',
        '`min()` and `max()` work like `sum()`: they turn a group into one value.',
      ],
      debrief:
        'Every column in this `SELECT` is either in `GROUP BY` or inside an aggregate, which is what Postgres asks for. There is one exception to the rule, and you will meet it in {ep:joins}.',
      accept: [
        `SELECT DISTINCT p.roastery_id, (SELECT count(*) FROM products x WHERE x.roastery_id = p.roastery_id), (SELECT min(price_idr) FROM products x WHERE x.roastery_id = p.roastery_id), (SELECT max(price_idr) FROM products x WHERE x.roastery_id = p.roastery_id) FROM products p`,
      ],
      reject: [
        `SELECT roastery_id, count(*), min(price_idr), max(price_idr) FROM products GROUP BY roastery_id, name`,
        `SELECT roastery_id, sum(price_idr), min(price_idr), max(price_idr) FROM products GROUP BY roastery_id`,
      ],
    }),
    drill({
      id: 'grouping',
      title: 'Loyal customers',
      prompt: `Ayu wants customers with **three or more** collected orders (\`paid\` or \`shipped\`). Return \`customer_id\`, the number of orders, and the total in thousands of rupiah, so that 92500 becomes 92.5. Biggest spender first.`,
      starter: `SELECT customer_id\nFROM orders\n`,
      solution: `SELECT customer_id, count(*) AS orders, sum(total_idr) / 1000.0 AS thousands\nFROM orders\nWHERE status IN ('paid', 'shipped')\nGROUP BY customer_id\nHAVING count(*) >= 3\nORDER BY thousands DESC;`,
      ordered: true,
      hidden: `UPDATE orders SET status = 'paid', total_idr = 497500 WHERE id = 5014; UPDATE orders SET status = 'shipped', customer_id = 106 WHERE id = 5012; UPDATE orders SET total_idr = 92500 WHERE id = 5002;`,
      hiddenNote: 'A third customer qualifies there, and some totals are not whole thousands.',
      hints: [
        'Filter the statuses first, then group by customer.',
        '"Three or more orders" is a condition on the group: `HAVING count(*) >= 3`.',
        'Divide by `1000.0`, not `1000`.',
      ],
      debrief:
        'The status describes one order, so you filter it in `WHERE`. The number of orders describes the whole group, so that condition goes in `HAVING`.',
      accept: [
        `select customer_id, count(id), sum(total_idr) * 0.001 from orders where status = 'paid' or status = 'shipped' group by 1 having count(*) > 2 order by 3 desc`,
      ],
      reject: [
        `SELECT customer_id, count(*), sum(total_idr) / 1000 FROM orders WHERE status IN ('paid','shipped') GROUP BY customer_id HAVING count(*) >= 3 ORDER BY 3 DESC`,
        `SELECT customer_id, count(*), sum(total_idr) / 1000.0 FROM orders GROUP BY customer_id HAVING count(*) >= 3 ORDER BY 3 DESC`,
        `SELECT customer_id, count(*), sum(total_idr) / 1000.0 FROM orders WHERE status IN ('paid','shipped') GROUP BY customer_id HAVING count(*) >= 3 ORDER BY 3`,
      ],
    }),
    docs(
      ['Aggregate functions', 'https://www.postgresql.org/docs/current/functions-aggregate.html'],
      ['GROUP BY and HAVING', 'https://www.postgresql.org/docs/current/queries-table-expressions.html#QUERIES-GROUP'],
      ['Numeric types', 'https://www.postgresql.org/docs/current/datatype-numeric.html'],
    ),
  ],
})
