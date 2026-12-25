import { docs, drill, episode, example, message, text, yourTurn } from '#content/blocks.ts'
import { sentenceSql } from '#content/widgets/sentence.ts'

export default episode({
  id: 'tables',
  n: 0,
  title: 'Reading data: your first SELECT',
  part: 'warm-up',
  roast: 'light',
  question: 'What is a database, and how do I ask it something?',
  goals: ['Know the parts of a table and a query', 'Filter, sort and limit rows', 'Understand an error message'],
  blocks: [
    message(
      'rafi',
      'DM · Sunday, 8:45 PM',
      `Hey! The baby could arrive any day now, so my leave starts tomorrow and I'm handing Kedai's database over to you. That's where our coffee shop keeps its orders: who bought what, and whether they've paid.
      If you've never written SQL, that's fine. For now we only read, and reading can't break anything.`,
    ),
    text(`
## What a database is for

Picture a small coffee stall that writes every order in a notebook. With one person behind the counter, that works fine. Then the stall gets busy. Two people need the notebook at the same time, somebody forgets to write down the price, and one afternoon it falls into the sink.

A database does the job of that notebook for a busy stall. Many people can read and write at the same time, it refuses an entry when something required is missing, and what it has saved is still there after a crash. Kedai uses a database called Postgres, and SQL is the language you use to talk to it.

## Read a table

Inside the database, everything is stored in [[table|tables]]. If you have ever kept a list in a spreadsheet, you know what one looks like: one thing per line, and the same kind of information in each column. Select a word below to see which part it means.
`),
    { t: 'widget', name: 'anatomy' },
    text(`
If you write TypeScript, you can think of a table as an \`Order[]\`. A row is one object in it, and a column is one property with a type.

## Ask a question

When you order at a counter, you say "a large iced latte, no sugar, to go". You describe what you want, and the barista knows how to make it. SQL works the same way. You describe the rows you want, and Postgres works out how to get them.

A question written in SQL is called a [[query]]. Here is one that Rafi might ask you out loud. Select a part of his sentence to find it in the SQL.
`),
    { t: 'widget', name: 'sentence' },
    text(`
Each line is a [[clause]]. You can leave out the ones you don't need, but the others always come in this order. Capitals and line breaks are only there to make the query easier to read, so \`select\` works as well as \`SELECT\`. And if you see two dashes, \`--\`, the rest of that line is a comment, which Postgres skips.

Now try it yourself. The results on this page come from a real Postgres, and you are working on a copy. Pick a query, change something and run it again.
`),
    example({
      id: 'first-select',
      title: 'Ask the orders table a question',
      presets: [
        {
          label: 'Pick columns',
          sql: `SELECT id, bean, total_idr\nFROM orders;`,
          note: 'These are all 20 orders, with three of their columns. An order can hold several packs, so the same bean can have different totals. Prices are stored in whole rupiah, without the dots, so 145000 is Rp 145.000. Two beans are missing, and we will get to those in a moment.',
        },
        {
          label: 'Everything',
          sql: `SELECT * FROM orders;`,
          note: "`*` means every column, so this is the whole table. That is handy for a first look, and you don't have to understand all ten columns yet. In application code, list the columns you need, so that a column somebody adds later doesn't end up in your API response.",
        },
        {
          label: 'Count the rows',
          sql: `SELECT count(*) AS how_many\nFROM orders;`,
          note: '`count(*)` counts rows. `AS` gives the column a name of your choice, called an [[alias]]. It is like saving a number under "Mum" in your phone: you get a label you recognise, and the number stays the same.',
        },
        {
          label: 'Rafi’s question',
          sql: sentenceSql,
          note: "This is his sentence from above. Change `3` to `5`, or `'paid'` to `'pending'`, and run it again.",
        },
      ],
    }),
    text(`
## Keep only some rows

In an online shop you tick "in stock" and "under Rp 100.000", and the list gets shorter. \`WHERE\` does the same for a table. Postgres checks your condition for one row at a time and keeps the row if it is true, just like \`.filter()\` in JavaScript.
`),
    example({
      id: 'first-where',
      title: 'Filter the orders',
      presets: [
        {
          label: 'One condition',
          sql: `SELECT id, bean, total_idr\nFROM orders\nWHERE total_idr > 150000;`,
          note: 'Numbers go without quotes. To compare, you can use `=`, `<>` (not equal), `<`, `>`, `<=` and `>=`.',
        },
        {
          label: 'AND',
          sql: `SELECT id, bean, status, total_idr\nFROM orders\nWHERE status = 'paid'\n  AND total_idr > 145000;`,
          ask: 'Four paid orders cost exactly Rp 145.000. Will they show up?',
          note: 'No, because 145000 is not more than 145000. With `AND`, a row has to pass both conditions.',
        },
        {
          label: '“Paid and shipped”',
          sql: `SELECT id, bean, status\nFROM orders\nWHERE status = 'paid'\n  AND status = 'shipped';`,
          ask: 'Maya asks for "all the paid and shipped orders". Does this query give her what she wants?',
          note: 'It returns nothing. When Maya says "paid and shipped orders", she means both groups. But Postgres looks at one order at a time, and an order has only one status, so it can never be both.',
        },
        {
          label: 'IN',
          sql: `SELECT id, bean, status\nFROM orders\nWHERE status IN ('paid', 'shipped');`,
          note: "This is what Maya meant. `IN` checks whether the status is on the list. You could also write `status = 'paid' OR status = 'shipped'`, which gives you the same rows.",
        },
      ],
    }),
    text(`
## Empty cells

Think of a paper form where somebody left the phone number blank. Maybe they don't have a phone, maybe they forgot. The form can't tell you. A database stores such a blank as \`NULL\`, which means *unknown*.

Now imagine two people left it blank. Do they have the same phone number? You can't say, and neither can Postgres. That is why searching for \`NULL\` needs its own words.
`),
    example({
      id: 'first-null',
      title: 'Find the orders without a bean',
      presets: [
        {
          label: '= NULL',
          sql: `SELECT id, bean, status\nFROM orders\nWHERE bean = NULL;`,
          ask: 'Two orders have no bean. Does this find them?',
          note: "It finds nothing, and there is no error either. Is an unknown bean equal to another unknown bean? Postgres can't say, so no row passes.",
        },
        {
          label: 'IS NULL',
          sql: `SELECT id, bean, status\nFROM orders\nWHERE bean IS NULL;`,
          note: '`IS NULL` asks whether the cell is blank, and that always has an answer. For the opposite, write `IS NOT NULL`. There is more to say about `NULL`, and {ep:nulls} takes its time for it.',
        },
      ],
    }),
    text(`
## Put rows in order

If you empty a bag of receipts on the table, they come out in no particular order. Rows in a table are like that. An array in your code remembers its order and a table doesn't, so whenever the order matters, you have to ask for it.
`),
    example({
      id: 'first-sort',
      title: 'Sort the orders',
      presets: [
        {
          label: 'Highest first',
          sql: `SELECT id, bean, total_idr\nFROM orders\nORDER BY total_idr DESC, id\nLIMIT 8;`,
          note: 'Orders 5001 and 5004 at the bottom cost the same. When that happens, Postgres looks at the next column you listed, here `id`, so the list comes out the same every time.',
        },
        {
          label: 'Newest first',
          sql: `SELECT id, bean, created_at\nFROM orders\nORDER BY created_at DESC\nLIMIT 3;`,
          note: 'You can sort dates and text as well. A later date counts as higher, so `DESC` puts the newest order first.',
        },
        {
          label: 'Without ORDER BY',
          sql: `SELECT id, bean FROM orders LIMIT 5;\n\n-- meanwhile, somebody marks order 5005 as paid\nUPDATE orders SET status = 'paid' WHERE id = 5005;\n\nSELECT id, bean FROM orders LIMIT 5;`,
          ask: 'The first and the last query are the same. Do they return the same five orders?',
          note: "They don't. Order 5005 is missing from the second list, although nobody deleted it. Postgres stored the changed row in a new place, so it no longer comes up among the first five. If a list in your app shuffles between refreshes, a missing `ORDER BY` is the usual cause.",
        },
      ],
    }),
    text(`
## When Postgres complains

If you get the street wrong on a parcel, the courier brings it back with a note that says what was wrong. An error message is that note. Your data is still fine, and the message usually names the word that caused the trouble. Here are three mistakes that everybody makes at some point.
`),
    example({
      id: 'first-errors',
      title: 'Three typical mistakes',
      presets: [
        {
          label: 'A typo',
          sql: `SELECT id, been, total_idr\nFROM orders;`,
          fails: true,
          note: 'Read the message first and then the hint. There is no column `been`, and Postgres suggests `bean`, which is what we wanted.',
        },
        {
          label: 'Missing quotes',
          sql: `SELECT id, bean\nFROM orders\nWHERE status = paid;`,
          fails: true,
          note: "Without quotes, Postgres takes `paid` for the name of a column. The hint is only a guess, and this time it guesses wrong. What was missing are the quotes: `'paid'`.",
        },
        {
          label: 'Missing comma',
          sql: `SELECT id bean\nFROM orders\nLIMIT 3;`,
          ask: 'There is no comma between `id` and `bean`. What will you get?',
          note: 'There is no error, but you get one column instead of two, and its name is wrong. Postgres reads `id bean` as `id AS bean`, because you may leave out the word `AS`. So if a column is missing from your result, look for a missing comma.',
        },
      ],
    }),
    text(`
## Check yourself

Every episode ends like this: a few questions, one at a time, and then some SQL for you to write. If you pick a wrong answer, you get a hint and can try again as often as you like. A question you miss comes back on the practice page the next day. When both parts are finished, you can stamp the episode as done. The next episode is open either way.
`),
    {
      t: 'questions',
      items: [
        {
          id: 'and-cities',
          read: 'keep-only-some-rows',
          q: 'Somebody wants the roasteries in Bandung and Yogyakarta, and writes this. What comes back?',
          sql: `SELECT name\nFROM roasteries\nWHERE city = 'Bandung'\n  AND city = 'Yogyakarta';`,
          options: [
            { text: 'No rows', ok: true },
            {
              text: 'The two roasteries',
              hint: '`WHERE` looks at one roastery at a time. What would its `city` cell have to say to pass both tests?',
            },
            {
              text: 'An error, because `city` is used twice',
              hint: 'You may test a column as often as you like, so the query runs. Which roastery passes both tests?',
            },
          ],
          why: "A roastery is in one city, so no single row can pass both tests. Write `city IN ('Bandung', 'Yogyakarta')`, or put `OR` between the two.",
          proof: { is: '' },
        },
        {
          id: 'units',
          read: 'keep-only-some-rows',
          q: 'Tari wants to see the orders of **Rp 130.000 or more**. Which condition does she need?',
          options: [
            { text: '`total_idr >= 130000`', ok: true },
            {
              text: '`total_idr > 130000`',
              hint: 'Think of an order that costs exactly Rp 130.000. Is it in her list?',
            },
            {
              text: '`total_idr >= 130`',
              hint: 'That is Rp 130, so every order would pass. How does this column write Rp 130.000?',
            },
          ],
          why: 'The column holds whole rupiah without the dots, so Rp 130.000 is 130000. "Or more" includes Rp 130.000 itself, so you need `>=`.',
          proof: { sql: `SELECT count(*) FROM orders WHERE total_idr >= 130000`, is: '12' },
        },
        {
          id: 'no-nickname',
          read: 'empty-cells',
          q: 'Some customers never filled in a nickname. Which condition finds them?',
          options: [
            { text: '`nickname IS NULL`', ok: true },
            {
              text: '`nickname = NULL`',
              hint: '`NULL` means unknown. Can Postgres say whether something is equal to a value nobody knows?',
            },
            {
              text: "`nickname = ''`",
              hint: 'That looks for a text with no letters in it. Did these customers enter a text at all?',
            },
          ],
          why: 'A blank cell holds `NULL`, and a comparison with `NULL` is never true. `IS NULL` asks whether the cell is blank, so it finds these customers.',
          proof: { sql: `SELECT count(*) FROM customers WHERE nickname IS NULL`, is: '3' },
        },
        {
          id: 'latest-three',
          read: 'put-rows-in-order',
          q: 'A page called "Our three latest orders" uses this query. What is wrong with it?',
          sql: `SELECT id, bean\nFROM orders\nLIMIT 3;`,
          options: [
            { text: 'It can return any three orders', ok: true },
            {
              text: 'Nothing, `LIMIT` picks the newest rows',
              hint: '`LIMIT` only cuts the list off. Which clause decides what is at the top?',
            },
            {
              text: 'It always returns the three oldest orders',
              hint: 'It may do that today. What happened to the order of the list when somebody updated a row?',
            },
          ],
          why: 'Without `ORDER BY`, Postgres may return the rows in any order. You have to say what "latest" means: `ORDER BY created_at DESC LIMIT 3`.',
        },
        {
          id: 'two-columns',
          read: 'when-postgres-complains',
          q: 'You wanted three columns: the id, the bean and the status. You got two, and no error. What do you check first?',
          options: [
            { text: 'Whether a comma is missing between two names', ok: true },
            {
              text: 'Whether the third column is empty',
              hint: 'An empty column still shows up, with `NULL` in every row. What could make Postgres see two columns where you meant three?',
            },
            {
              text: 'Whether `WHERE` removed the column',
              hint: '`WHERE` removes rows. Which part of the query lists the columns, and what goes between them?',
            },
          ],
          why: 'Postgres reads `bean status` as `bean AS status`, so you get the bean under the wrong name and no status at all.',
          proof: { sql: `SELECT id, bean status FROM orders ORDER BY id LIMIT 1`, is: '5001, Bali Kintamani' },
        },
      ],
    },
    yourTurn,
    drill({
      id: 'first-filter',
      title: 'Less than Rp 90.000',
      prompt: `The shop sells coffee in packs of 200 g, and a customer wants to spend **less than Rp 90.000**. Which products can they choose from? Return the \`name\` and \`price_idr\` from the \`products\` table.`,
      starter: `SELECT name, price_idr\nFROM products\n-- your WHERE clause here\n;`,
      solution: `SELECT name, price_idr\nFROM products\nWHERE price_idr < 90000;`,
      hidden: `UPDATE products SET price_idr = 90000 WHERE id = 1; UPDATE products SET price_idr = 89999 WHERE id = 2;`,
      hiddenNote: 'One product there costs exactly Rp 90.000, and one costs Rp 89.999.',
      hints: [
        'Leave out the "Rp" and the dots, so Rp 90.000 is `90000`.',
        'The condition comes after the table: `WHERE price_idr < …`',
      ],
      debrief:
        'If you first tried `< 90.000`, you got an empty list and no error. In SQL the dot is a decimal point, so `90.000` is only 90, and even the cheapest product costs 55000. When a result is empty, check your numbers before anything else.',
      accept: [
        `select name, price_idr from products where 90000 > price_idr`,
        `SELECT name, price_idr FROM products WHERE price_idr <= 89999`,
      ],
      reject: [
        `SELECT name, price_idr FROM products WHERE price_idr < 90.000`,
        `SELECT name, price_idr FROM products WHERE price_idr < 90`,
        `SELECT name, price_idr FROM products WHERE price_idr <= 90000`,
      ],
    }),
    drill({
      id: 'tables',
      title: 'Big paid orders',
      prompt: `Return \`id\`, \`bean\` and \`total_idr\` for the orders that are \`paid\` **and** cost at least Rp 100.000.`,
      starter: `SELECT id, bean, total_idr\nFROM orders\n-- your WHERE clause here\n;`,
      solution: `SELECT id, bean, total_idr\nFROM orders\nWHERE status = 'paid'\n  AND total_idr >= 100000;`,
      hidden: `UPDATE orders SET total_idr = 100000 WHERE id = 5002;`,
      hiddenNote: 'It has a paid order of exactly Rp 100.000.',
      hints: [
        'Two conditions that must both hold are joined with `AND`.',
        '"At least" includes the number itself: `>=`, not `>`.',
      ],
      debrief:
        'The second dataset has an order of exactly Rp 100.000, so `> 100000` would have failed there. Whenever you write a filter with a limit, try the limit itself.',
      accept: [
        `select id, bean, total_idr from orders where not (total_idr < 100000) and status in ('paid') order by id desc`,
        `SELECT o.id, o.bean, o.total_idr FROM orders AS o WHERE o.total_idr > 99999 AND o.status = 'paid'`,
      ],
      reject: [
        `SELECT id, bean, total_idr FROM orders WHERE status = 'paid' AND total_idr > 100000`,
        `SELECT id, bean, total_idr FROM orders WHERE status = 'paid' OR total_idr >= 100000`,
        `SELECT id, bean FROM orders WHERE status = 'paid' AND total_idr >= 100000`,
      ],
    }),
    drill({
      id: 'missing-bean',
      title: 'The latest order without a bean',
      prompt: `Tari is packing and can't tell what goes in the box. Find the **latest** order that has no bean written down, and return its \`id\`, \`status\` and \`created_at\`. She only needs that one row. This time you write the whole query.`,
      starter: `-- SELECT …`,
      solution: `SELECT id, status, created_at\nFROM orders\nWHERE bean IS NULL\nORDER BY created_at DESC\nLIMIT 1;`,
      hidden: `UPDATE orders SET created_at = '2026-12-01T09:00:00Z' WHERE id = 5006;`,
      hiddenNote: 'The latest order there doesn’t have the highest id.',
      hints: [
        'Take it one step at a time. First keep only the orders without a bean, then put the latest on top, then keep one row.',
        'For the first step you need `IS NULL`. For the second, sort by `created_at`.',
        '`WHERE bean IS NULL`, then `ORDER BY created_at DESC`, then `LIMIT 1`.',
      ],
      debrief:
        'You just wrote a filter, a sort and a limit from scratch. A lot of everyday questions have this shape: my last payment, the cheapest flight, the oldest unread message.',
      accept: [
        `select id, status, created_at from orders where bean is null order by created_at desc fetch first 1 row only`,
        `SELECT id, status, created_at FROM orders WHERE bean IS NULL AND created_at = (SELECT max(created_at) FROM orders WHERE bean IS NULL)`,
        `SELECT id, status, created_at FROM orders WHERE bean IS NULL OR bean = '' ORDER BY created_at DESC LIMIT 1`,
      ],
      reject: [
        `SELECT id, status, created_at FROM orders WHERE bean = NULL ORDER BY created_at DESC LIMIT 1`,
        `SELECT id, status, created_at FROM orders WHERE bean IS NULL ORDER BY created_at DESC`,
        `SELECT id, status, created_at FROM orders WHERE bean IS NULL ORDER BY id DESC LIMIT 1`,
        `SELECT id, status, created_at FROM orders WHERE bean IS NULL ORDER BY created_at LIMIT 1`,
      ],
    }),
    docs(
      ['Tutorial: the SQL language', 'https://www.postgresql.org/docs/current/tutorial-sql.html'],
      ['SELECT reference', 'https://www.postgresql.org/docs/current/sql-select.html'],
    ),
  ],
})
