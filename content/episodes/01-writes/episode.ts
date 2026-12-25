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
  id: 'writes',
  n: 1,
  title: 'Changing data: INSERT, UPDATE and DELETE',
  part: 'warm-up',
  roast: 'light',
  question: 'How do I change data without breaking anything?',
  goals: ['Add, change and remove rows', 'Know what Postgres protects you from', 'Check a change before you save it'],
  blocks: [
    message(
      'rafi',
      'DM · Sunday, 9:30 PM',
      `You can read now, so here comes the part that makes people nervous. The app saves new orders by itself, but sooner or later you'll have to fix something by hand.
      I once moved every roastery to the same city, on a Friday evening. Let me show you how that happens, so you don't have to find out yourself.`,
    ),
    text(`
## Add and change rows

Changing a table is a lot like editing the contacts in your phone. \`INSERT\` adds a new contact, and \`UPDATE\` edits one that is already there. If you add \`RETURNING\`, Postgres shows you the rows it just changed, so you can see right away whether that is what you wanted.
`),
    example({
      id: 'first-writes',
      title: 'Write to a throwaway copy',
      presets: [
        {
          label: 'INSERT',
          sql: `INSERT INTO roasteries (slug, name, city)\nVALUES ('toraja-peak', 'Toraja Peak', 'Rantepao')\nRETURNING id, name, city;`,
          note: "First you list the columns, then the values in the same order. You didn't send an `id`, because Postgres fills that in with the next number. The column is defined as `GENERATED ALWAYS AS IDENTITY`.",
        },
        {
          label: 'UPDATE',
          sql: `UPDATE roasteries\nSET city = 'Bangli'\nWHERE slug = 'kintamani-labs'\nRETURNING id, name, city;`,
          note: '`SET` says what to change, and `WHERE` says in which rows. It works exactly like the `WHERE` of a `SELECT`.',
        },
        {
          label: 'Rafi’s Friday',
          sql: `UPDATE roasteries\nSET city = 'Bangli'\nRETURNING id, name, city;`,
          ask: 'This time there is no `WHERE`. Which roasteries move to Bangli?',
          note: "All of them. It is as if you had given everybody in your phone the same address. Postgres doesn't ask whether you are sure, because as far as it knows, this is what you wanted.",
        },
      ],
    }),
    text(`
## Delete, and what stops you

You delete a contact from your phone, and a week later you get a message from a number you don't recognise. The message is still there, but it no longer says who sent it.

A database can protect you from that. Every product and every order points at a roastery. With a [[foreign key]], Postgres refuses to delete a row as long as other rows point at it.
`),
    example({
      id: 'first-deletes',
      title: 'Delete a row',
      presets: [
        {
          label: 'Refused',
          sql: `DELETE FROM roasteries WHERE id = 3;\n\nSELECT count(*) AS roasteries_left FROM roasteries;`,
          fails: true,
          ask: 'Merapi Roasters has products and orders. What happens when you delete it?',
          note: 'Nothing was deleted. Products and orders still point at Merapi Roasters, so the foreign key blocked it. Sometimes you do want the delete to take the other rows along, and {ep:schema} covers when.',
        },
        {
          label: 'Allowed',
          sql: `DELETE FROM opt_outs WHERE email = 'guest99@gmail.com'\nRETURNING *;`,
          note: "Nothing points at `opt_outs`, the list of people who don't want our emails, so this row is gone. Here it is back on the next run, because every run starts from fresh data. In production it would stay gone.",
        },
      ],
    }),
    text(`
## Look before you save

Before you send an important email, you read it once more. The email sits in your drafts, and nobody has seen it yet. A [[transaction]] gives you the same chance in a database. \`BEGIN\` starts the draft, \`COMMIT\` sends it, and \`ROLLBACK\` throws it away.
`),
    comparison({
      id: 'missing-where',
      title: 'The missing WHERE',
      weaker: {
        tag: 'Wipes the table',
        sql: `DELETE FROM opt_outs;\n\nSELECT count(*) AS left_over FROM opt_outs;`,
      },
      better: {
        tag: 'Look first, then decide',
        sql: `BEGIN;\nDELETE FROM opt_outs WHERE customer_id = 102\nRETURNING *;        -- is this the row you meant?\nROLLBACK;           -- COMMIT when it is\n\nSELECT count(*) AS left_over FROM opt_outs;`,
      },
      why: `No foreign key protects \`opt_outs\`, so nothing stops the first query, and the next promo goes to everybody who unsubscribed. With \`BEGIN\` you can read what \`RETURNING\` prints and \`COMMIT\` only if it looks right. Until then, nobody else sees the change. Don't leave the draft open for long, though, because others may have to wait for the rows you changed. {ep:locks} shows why.`,
    }),
    idea(
      'Try the WHERE on a SELECT first',
      `Before you run an \`UPDATE\` or a \`DELETE\`, run a \`SELECT\` with the same \`WHERE\`. If you get exactly the rows you want to change, copy that \`WHERE\` into the real statement.`,
    ),
    text(`
## Extra: from TypeScript

You can skip this part and the next one, and go straight to the questions below. Come back when you want to use Postgres in your own project.
`),
    {
      t: 'snippet',
      id: 'typed-query',
      title: 'The generic doesn’t check anything',
      md: `\`pool.query<OrderRow>()\` compiles with any type between the brackets, because nothing compares it with the real result. The \`pg\` driver decides what you get, and it returns \`BIGINT\` as a **string**, because a JavaScript number loses precision above 9,007,199,254,740,991.`,
    },
    text(`
## Extra: on your own machine

You can finish the guide without installing anything. If you would like a server of your own anyway, one container is enough. The second command reads two files from the project folder of this guide, so run it there. Inside \`psql\`, \`\\d orders\` describes a table, and \`\\x\` prints one column per line, which helps with wide rows.
`),
    {
      t: 'code',
      title: 'Postgres on your laptop',
      lang: 'sh',
      code: `docker run --name kedai -e POSTGRES_PASSWORD=dev -p 5432:5432 -d postgres:19

# wait a few seconds until it has started,
# then load the same tables and rows this page uses
cat database/schema.sql database/rows.sql |
  docker exec -i kedai psql -U postgres

# open a prompt
docker exec -it kedai psql -U postgres`,
    },
    checkYourself(
      {
        id: 'update-count',
        read: 'add-and-change-rows',
        q: 'You wanted to change the price of one product. Postgres answers `UPDATE 3`. What does that tell you?',
        sql: `UPDATE products\nSET price_idr = 95000\nWHERE roastery_id = 1;`,
        options: [
          { text: 'Three products cost Rp 95.000 now', ok: true },
          {
            text: 'The product with the id 3 was changed',
            hint: 'There is no product id in this statement. So what could the 3 be counting?',
          },
          {
            text: 'Postgres checked three products and changed one',
            hint: 'Every row that passes the `WHERE` gets the new price. How many products does roastery 1 have?',
          },
        ],
        why: 'The 3 is the number of rows it changed. Roastery 1 sells three products, and all of them have the new price now. When you expect 1 and get 3, look at your `WHERE`.',
        proof: { is: 'UPDATE 3' },
      },
      {
        id: 'returning-id',
        read: 'add-and-change-rows',
        q: 'Your API adds a product and has to send its new id back to the browser. What is the safest way to get it?',
        options: [
          { text: 'Add `RETURNING id` to the `INSERT`', ok: true },
          {
            text: 'Ask for `max(id)` right after the `INSERT`',
            hint: 'What if somebody else adds a product between your two statements?',
          },
          {
            text: 'Pick a free id in your code and insert that',
            hint: 'Two servers could pick the same number. Who hands out the ids in this table?',
          },
        ],
        why: '`RETURNING` gives you the row that this very statement wrote, so an insert by somebody else can’t get in between.',
      },
      {
        id: 'delete-customer',
        read: 'delete-and-what-stops-you',
        q: 'Nadia and Putri both want their account deleted. Nadia has five orders, and Putri has never ordered. You delete both rows from `customers`, one after the other. What happens?',
        options: [
          { text: 'Putri’s row goes, and Nadia’s is refused', ok: true },
          {
            text: 'Both go, together with Nadia’s orders',
            hint: 'Would you want five orders to disappear without a word? What does a foreign key do about that?',
          },
          { text: 'Both are refused', hint: 'Look at Putri. Which row in another table still points at her?' },
        ],
        why: 'The five orders point at Nadia, so the foreign key refuses to delete her. Nothing points at Putri, so nothing stops you.',
        proof: { sql: `DELETE FROM customers WHERE id = 104`, is: 'DELETE 1' },
      },
      {
        id: 'open-draft',
        read: 'look-before-you-save',
        q: 'You type `BEGIN`, change a price, see that it looks right, and go to lunch. What does the shop show in the meantime?',
        options: [
          { text: 'The old price', ok: true },
          { text: 'The new price', hint: 'The email is written, but is it sent? Which word sends it?' },
          {
            text: 'No price, because the product is locked',
            hint: 'Your change doesn’t stop anybody from reading the product. Which version do they get until you save?',
          },
        ],
        why: 'Nobody else sees the change before `COMMIT`. But anybody who wants to change the same product has to wait for you, so finish before lunch.',
      },
      {
        id: 'before-delete',
        read: 'look-before-you-save',
        q: 'You are about to delete old test orders from the real database. What do you do first?',
        options: [
          { text: 'Run a `SELECT` with the same `WHERE`', ok: true },
          {
            text: 'Run the `DELETE` and check the number of rows',
            hint: 'If the number surprises you, where are the rows by then?',
          },
          {
            text: 'Read the statement again, slowly',
            hint: 'You will probably read what you meant to write. What could show you the actual rows?',
          },
        ],
        why: 'The `SELECT` shows exactly the rows that the `DELETE` would remove, and it changes nothing. If the list is right, copy the `WHERE`.',
      },
    ),
    yourTurn,
    drill({
      id: 'add-product',
      title: 'A new grinder in the shop',
      prompt: `Kintamani Labs (roastery \`1\`) now sells a hand grinder too. Add it to \`products\` with the \`sku\` **KIN-C2**, the \`name\` **Timemore C2** and a price of **Rp 750.000**.`,
      starter: `INSERT INTO products (roastery_id, sku, name, price_idr)\nVALUES ();`,
      solution: `INSERT INTO products (roastery_id, sku, name, price_idr)\nVALUES (1, 'KIN-C2', 'Timemore C2', 750000);`,
      probe: `SELECT roastery_id, sku, name, price_idr FROM products ORDER BY sku`,
      hidden: `INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (2, 'KOT-SCALE', 'Timemore Black Mirror', 595000);`,
      hiddenNote: 'It has one more product.',
      hints: [
        'The values go in the same order as the columns: roastery, sku, name, price.',
        'Text goes in single quotes and numbers don’t. Leave out the "Rp" and the dot.',
      ],
      debrief:
        'If you type `750.000`, Postgres accepts it without an error, and the grinder is on sale for Rp 750. In SQL the dot is a decimal point, so `750.000` is 750 with three decimals.',
      accept: [
        `insert into products (sku, name, price_idr, roastery_id) values ('KIN-C2', 'Timemore C2', 750000, 1) returning id`,
        `INSERT INTO products (roastery_id, sku, name, price_idr) SELECT id, 'KIN-C2', 'Timemore C2', 750000 FROM roasteries WHERE slug = 'kintamani-labs'`,
      ],
      reject: [
        `INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (1, 'KIN-C2', 'Timemore C2', 750.000)`,
        `INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (1, 'Timemore C2', 'KIN-C2', 750000)`,
      ],
    }),
    drill({
      id: 'pay-orders',
      title: 'Nadia has paid',
      prompt: `Nadia, customer \`101\`, has just paid for everything that was still open. Set her \`pending\` orders to \`paid\`, and leave all the other orders as they are.`,
      starter: `UPDATE orders\nSET status = 'paid'\n-- in which rows?\n;`,
      solution: `UPDATE orders\nSET status = 'paid'\nWHERE customer_id = 101\n  AND status = 'pending';`,
      probe: `SELECT id, customer_id, status FROM orders ORDER BY id`,
      hidden: `UPDATE orders SET status = 'refunded' WHERE id = 5002;`,
      hiddenNote: 'One of Nadia’s older orders was refunded there.',
      hints: [
        'You need two conditions: it has to be her order, and it has to be `pending`.',
        'Try it as a `SELECT` first: `SELECT id, status FROM orders WHERE …`',
      ],
      debrief:
        'If you only filter by customer, the first dataset looks right, because her other orders are paid anyway. In the second one she got a refund, and your update would have turned that order back into a paid one.',
      accept: [
        `update orders set status = 'paid' where status = 'pending' and customer_id = (select id from customers where email = 'nadia@dev.io') returning id`,
        `BEGIN; UPDATE orders SET status = 'paid' WHERE customer_id = 101 AND status = 'pending'; COMMIT;`,
      ],
      reject: [
        `UPDATE orders SET status = 'paid' WHERE customer_id = 101`,
        `UPDATE orders SET status = 'paid' WHERE status = 'pending'`,
        `BEGIN; UPDATE orders SET status = 'paid' WHERE customer_id = 101 AND status = 'pending'; ROLLBACK;`,
      ],
    }),
    docs(
      ['Changing data', 'https://www.postgresql.org/docs/current/dml.html'],
      ['Tutorial: transactions', 'https://www.postgresql.org/docs/current/tutorial-transactions.html'],
      ['psql', 'https://www.postgresql.org/docs/current/app-psql.html'],
    ),
  ],
})
