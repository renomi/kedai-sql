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
  id: 'schema',
  n: 6,
  title: 'Design tables that refuse bad data',
  part: 'first-month',
  roast: 'medium',
  question: 'Which tables, types and rules should I choose?',
  goals: ['Store every fact once', 'Pick the right column types', 'Reject bad rows with constraints'],
  blocks: [
    message(
      'tari',
      '#packing · Tuesday, 8:20 AM',
      `The packing list says 3 bags of "Bali Kintamani" **and** 1 bag of "Bali Kintamni". Same bean, right? The label printer thinks we sell two products.`,
    ),
    text(`
## One fact, one place

Write the Wi-Fi password on five sticky notes around the house, change it a month later, and a guest will find the note you forgot.

When the shop was new, Rafi stored the bean as free text because that was quick. But the name of a bean is a fact about a **product**, and here every order has its own copy of it. Each copy can be wrong on its own, and this morning Tari found one.
`),
    example({
      id: 'free-text',
      title: 'What free text does to a report',
      presets: [
        {
          label: 'Group by free text',
          sql: `SELECT bean, count(*) AS orders\nFROM orders\nWHERE roastery_id = 1\nGROUP BY bean\nORDER BY orders DESC;`,
          note: 'The typo shows up as an extra product, and no query can tell a typo from a new bean.',
        },
        {
          label: 'Group by product',
          sql: `SELECT p.name, sum(i.qty) AS bags\nFROM order_items i\nJOIN products p\n  ON p.id = i.product_id\nWHERE p.roastery_id = 1\nGROUP BY p.name\nORDER BY bags DESC;`,
          note: "`order_items` stores a `product_id`. Postgres refuses an id that doesn't exist, so a typo can't get in.",
        },
      ],
    }),
    debt(
      'planted',
      `Kedai now has both, the old \`orders.bean\` text and the proper \`order_items\` table. Some running code still reads the old column, so you can't just drop it. {ep:migrations} removes it without downtime.`,
    ),
    idea(
      'A copy that isn’t really a copy',
      `Storing each fact in one place is called [[normalization]]. One column here seems to break that rule: \`order_items.unit_idr\` looks like a copy of \`products.price_idr\`. But it holds a different fact, *the price at the time of purchase*. If the price goes up tomorrow, old receipts must not change.`,
    ),
    text(`
## The map

"3 eggs" is a line in a pancake recipe. The number belongs to neither the pancakes nor the eggs, but to the two of them together, because eggs go into many recipes and a recipe needs many ingredients.

Orders and products are related in the same way. One order has many products, and one product appears in many orders. A many-to-many relation like this needs a table in the middle, with a row for every line of the recipe. Here that is \`order_items\`, and its primary key is the *pair* \`(order_id, product_id)\`. Select a table to see its columns and rules.
`),
    { t: 'widget', name: 'erd' },
    text(`
## Choosing column types

An egg box takes eggs, and a shoebox takes anything. Column types differ in the same way: \`DATE\` refuses "next Tuesday", while \`TEXT\` stores it without a word. Pick a type that only takes what you expect.
`),
    {
      t: 'table',
      caption: 'Good defaults for column types',
      head: ['For', 'Use', 'Because'],
      rows: [
        [
          'Ids',
          '`BIGINT GENERATED ALWAYS AS IDENTITY`',
          '`INT` runs out at 2.1 billion. `SERIAL` is the older way and lets anyone insert their own number by accident.',
        ],
        [
          'Ids in URLs',
          '`UUID DEFAULT uuidv7()`',
          'Hides how many orders you have. Version 7 starts with a timestamp, so new keys land together in the index. It does reveal the creation time.',
        ],
        [
          'Text',
          '`TEXT`',
          '`VARCHAR(255)` is not faster in Postgres. Need a limit? Add a `CHECK (length(name) <= 80)`.',
        ],
        [
          'Money',
          '`INT` or `BIGINT` in whole rupiah, or `NUMERIC`',
          'Never `FLOAT`. It cannot hold 0.1. An `INT` stops at Rp 2.147.483.647, so use `BIGINT` if an amount can get bigger.',
        ],
        [
          'A moment in time',
          '`TIMESTAMPTZ`',
          'Plain `TIMESTAMP` is a wall clock with no time zone: nobody can tell which instant it means.',
        ],
        ['A birthday', '`DATE`', 'It is the same day everywhere.'],
        [
          'A few fixed states',
          '`TEXT` with a `CHECK`',
          'Easy to change. A native `ENUM` type works too, but you cannot remove a value from it.',
        ],
        ['Flexible extras', '`JSONB`', 'For data you store but rarely filter by. {ep:jsonb} has the details.'],
      ],
    },
    text(`
## Put the rules in the table

At the station, a sign tells you that you need a ticket, and a gate doesn't open without one. The gate also stops the people who never saw the sign.

Your form is the sign. It checks the input so that people get quick feedback, and your API checks it again because you can't trust a browser. But scripts, webhooks and the next service will write to this table too, and none of them run your React code. The gate is the table's [[constraint|constraints]]. Every write has to pass them, wherever it comes from.
`),
    example({
      id: 'constraints',
      title: 'Try to store nonsense',
      presets: [
        {
          label: 'CHECK',
          sql: `INSERT INTO products (roastery_id, sku, name, price_idr)\nVALUES (1, 'KIN-FREE', 'Mystery Bag', -25000);`,
          fails: true,
          note: 'The rule has a name, `products_price_idr_check`. Your API can turn that name into a friendly message.',
        },
        {
          label: 'UNIQUE',
          sql: `INSERT INTO customers (email, handle)\nVALUES ('nadia@dev.io', 'nadia2');`,
          fails: true,
          note: 'If your code first checks "is this email free?", two sign-ups at the same moment can both get "yes". With the constraint, only one of them gets in.',
        },
        {
          label: 'FOREIGN KEY',
          sql: `INSERT INTO order_items (order_id, product_id, qty, unit_idr)\nVALUES (5001, 999, 1, 90000);`,
          fails: true,
          note: 'There is no product 999, so there cannot be an order for it.',
        },
        {
          label: 'NULL slips through',
          sql: `CREATE TABLE coupons (\n  code    TEXT PRIMARY KEY,\n  percent INT CHECK (percent BETWEEN 1 AND 100)\n);\nINSERT INTO coupons VALUES ('HELLO', NULL) RETURNING *;`,
          ask: '`NULL` is not between 1 and 100. Does the `CHECK` stop it?',
          note: "It doesn't. A `CHECK` only rejects a row when the answer is *false*, and here it is *unknown*. Add `NOT NULL` to every column that must have a value. {ep:nulls} explains why.",
        },
      ],
    }),
    text(`
## What happens to the children?

When a gym closes, its timetable goes in the bin, and its members carry on without a gym. And as long as there are unpaid bills, it can't close at all. A parent row in a table has children too, and the foreign key decides what a delete does to them: remove them as well, keep them without a parent, or refuse. You pick that rule when you create the table.
`),
    {
      t: 'table',
      caption: 'ON DELETE choices',
      head: ['Rule', 'Effect', 'Fits'],
      rows: [
        ['`NO ACTION` (default)', 'Refuse while children exist', 'Orders of a customer. Money needs a history.'],
        ['`CASCADE`', 'Delete the children too', 'Items of an order. They mean nothing alone.'],
        ['`SET NULL`', 'Keep the child, forget the parent', '“Referred by” when the referrer leaves.'],
      ],
    },
    example({
      id: 'on-delete',
      title: 'Delete a parent',
      presets: [
        {
          label: 'CASCADE',
          sql: `SELECT count(*) AS items_before FROM order_items;\n\nDELETE FROM orders WHERE id = 5004;\n\nSELECT count(*) AS items_after FROM order_items;`,
          note: "The tag says `DELETE 1`, yet two items are gone as well. Postgres doesn't mention a cascade, so use it only for rows that mean nothing without their parent.",
        },
        {
          label: 'NO ACTION',
          sql: `DELETE FROM customers WHERE id = 103;`,
          fails: true,
          note: 'Krisna has orders. For a real "delete my account", most teams blank the personal columns and keep the row.',
        },
      ],
    }),
    text(`
## Index your foreign keys

A foreign key makes sure that the parent exists. It doesn't make it fast to go from a parent to its children.
`),
    comparison({
      id: 'fk-index',
      title: 'Foreign keys are not indexed for you',
      weaker: {
        tag: 'Works, then gets slow',
        sql: `CREATE TABLE reviews (\n  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  order_id BIGINT NOT NULL REFERENCES orders (id)\n);\n\nSELECT indexname FROM pg_indexes WHERE tablename = 'reviews';`,
      },
      better: {
        tag: 'Index the column you join on',
        sql: `CREATE TABLE reviews (\n  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  order_id BIGINT NOT NULL REFERENCES orders (id)\n);\nCREATE INDEX reviews_order_id_idx ON reviews (order_id);\n\nSELECT indexname FROM pg_indexes WHERE tablename = 'reviews';`,
      },
      why: `Postgres creates an index for \`PRIMARY KEY\` and \`UNIQUE\`, because it needs one to enforce them. It does **not** create one for a foreign key. Without it, every join from the parent, and every delete of a parent, reads the whole child table.`,
    }),
    {
      t: 'snippet',
      id: 'constraint-errors',
      title: 'Turn a constraint into a form error',
      md: `Try the write and see what the database says. Every Postgres error has a stable five-character code, and constraint errors also carry the constraint's name, so you can turn them into a message for the form.`,
    },
    checkYourself(
      {
        id: 'delivery-address',
        read: 'one-fact-one-place',
        q: 'Every order stores its delivery address, although the customer’s address is in `customers` as well. Is that a mistake?',
        options: [
          { text: 'No, it says where this parcel went', ok: true },
          {
            text: 'Yes, every fact belongs in one place',
            hint: 'Suppose the customer moves next month. What should the old order say then?',
          },
          {
            text: 'No, because text takes up little space',
            hint: 'Leave the space aside. Could the two addresses differ one day, and should they?',
          },
        ],
        why: 'It looks like a copy, but it is a different fact, just like the price at the time of purchase. When the customer moves, the old order must keep the old address.',
      },
      {
        id: 'tags',
        read: 'the-map',
        q: 'A product can have many tags, and a tag belongs to many products. Where do you store which tag goes with which product?',
        options: [
          { text: 'In a third table with one row per pair', ok: true },
          { text: 'In a `tag_id` column of `products`', hint: 'How many tags fit into one cell?' },
          {
            text: "In a text column such as `'fruity, organic'`",
            hint: 'What do you have to do to rename a tag, and who notices a typo?',
          },
        ],
        why: 'A many-to-many relation needs a table in the middle, as `order_items` does for orders and products. The pair of ids is its primary key.',
      },
      {
        id: 'gift-cards',
        read: 'choosing-column-types',
        q: 'Somebody designs a table for gift cards. Which of these columns will cause trouble?',
        options: [
          { text: '`balance FLOAT NOT NULL`', ok: true },
          {
            text: '`code TEXT NOT NULL UNIQUE`',
            hint: 'Two cards with the same code would be a problem. What does `UNIQUE` do about that?',
          },
          {
            text: '`expires_at TIMESTAMPTZ`',
            hint: 'A card expires at one moment, all over the world. Is that what this type stores?',
          },
        ],
        why: '`FLOAT` can’t hold most fractions exactly. After many discounts and taxes, the balance is slightly off. Store whole rupiah in an `INT` or `BIGINT`, or use `NUMERIC`.',
      },
      {
        id: 'form-and-table',
        read: 'put-the-rules-in-the-table',
        q: 'Your form requires a name, and your API checks it again. Why should the column be `NOT NULL` as well?',
        options: [
          { text: 'Because scripts and other services write to the table too', ok: true },
          {
            text: 'So that you can leave the check out of the form',
            hint: 'Then people would only find out after they press Save. Who else writes to this table and never sees your form?',
          },
          {
            text: 'Because it makes the table faster to read',
            hint: 'This is about wrong data. Which writes don’t go through your API at all?',
          },
        ],
        why: 'The form is there for quick feedback. The constraint is the only check that every write has to pass, wherever it comes from.',
      },
      {
        id: 'delete-rules',
        read: 'what-happens-to-the-children',
        q: 'In a blog, comments should disappear together with their post. When an author leaves, their posts should stay. Which rules fit?',
        options: [
          { text: '`CASCADE` for the comments, `SET NULL` for the author', ok: true },
          {
            text: '`CASCADE` for both',
            hint: 'Think about the author who leaves. What happens to all of their posts?',
          },
          { text: '`NO ACTION` for both', hint: 'Try to delete a post with two comments. What does Postgres say?' },
        ],
        why: 'A comment means nothing without its post, so it can go with it. A post is still worth reading without its author, so it only loses the link.',
      },
      {
        id: 'missing-index',
        read: 'index-your-foreign-keys',
        q: 'You create `reviews` with `order_id BIGINT REFERENCES orders (id)`. What do you still have to do yourself?',
        options: [
          { text: 'Create an index on `order_id`', ok: true },
          {
            text: 'Check that the order exists before you insert',
            hint: 'What does Postgres do with an `order_id` that isn’t in `orders`?',
          },
          {
            text: 'Stop people from deleting orders with reviews',
            hint: 'The default rule already does that. How does Postgres find the reviews of an order, and how fast?',
          },
        ],
        why: 'The foreign key checks the values, but it doesn’t create an index. Without one, finding the reviews of an order means reading the whole table.',
        proof: {
          sql: `CREATE TABLE reviews (id BIGINT PRIMARY KEY, order_id BIGINT REFERENCES orders (id)); SELECT indexname FROM pg_indexes WHERE tablename = 'reviews'`,
          is: 'reviews_pkey',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'schema',
      title: 'Create the reviews table',
      prompt: `Create a table \`reviews\` with \`id\` (identity primary key), \`order_id\` (required, must be a real order, reviews disappear with the order), \`rating\` (required, 1 to 5) and \`body\` (optional text). **One review per order.**`,
      starter: `CREATE TABLE reviews (\n  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY\n);`,
      solution: `CREATE TABLE reviews (\n  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,\n  order_id BIGINT NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE,\n  rating   INT NOT NULL CHECK (rating BETWEEN 1 AND 5),\n  body     TEXT\n);`,
      hidden: `INSERT INTO orders (id, customer_id, roastery_id, status, total_idr) OVERRIDING SYSTEM VALUE VALUES (6001, 101, 1, 'paid', 90000);`,
      hiddenNote: 'It tries the same inserts with more orders.',
      probe: `
        CREATE TEMP TABLE probe (n INT, attempt TEXT, outcome TEXT) ON COMMIT PRESERVE ROWS;
        CREATE PROCEDURE pg_temp.try(n INT, attempt TEXT, stmt TEXT) LANGUAGE plpgsql AS $$
        BEGIN
          EXECUTE stmt;
          INSERT INTO probe VALUES (n, attempt, 'accepted');
        EXCEPTION WHEN integrity_constraint_violation THEN INSERT INTO probe VALUES (n, attempt, 'refused');
                  WHEN OTHERS THEN INSERT INTO probe VALUES (n, attempt, SQLERRM);
        END $$;
        CALL pg_temp.try(1, 'a normal review', $$INSERT INTO reviews (order_id, rating, body) VALUES (5001, 5, 'Lovely')$$);
        CALL pg_temp.try(2, 'a review without a body', $$INSERT INTO reviews (order_id, rating) VALUES (5002, 1)$$);
        CALL pg_temp.try(3, 'a second review of the same order', $$INSERT INTO reviews (order_id, rating) VALUES (5001, 4)$$);
        CALL pg_temp.try(4, 'a rating of 6', $$INSERT INTO reviews (order_id, rating) VALUES (5003, 6)$$);
        CALL pg_temp.try(5, 'a rating of 0', $$INSERT INTO reviews (order_id, rating) VALUES (5003, 0)$$);
        CALL pg_temp.try(6, 'no rating', $$INSERT INTO reviews (order_id) VALUES (5003)$$);
        CALL pg_temp.try(7, 'no order', $$INSERT INTO reviews (rating) VALUES (3)$$);
        CALL pg_temp.try(8, 'an order that does not exist', $$INSERT INTO reviews (order_id, rating) VALUES (999999, 3)$$);
        CALL pg_temp.try(9, 'deleting a reviewed order', $$DELETE FROM orders WHERE id = 5002$$);
        SELECT attempt, outcome FROM probe ORDER BY n;`,
      hints: [
        'Four rules sit on `order_id`: `NOT NULL`, `UNIQUE`, `REFERENCES orders (id)` and `ON DELETE CASCADE`.',
        'For the rating: `INT NOT NULL CHECK (rating BETWEEN 1 AND 5)`.',
      ],
      debrief: '`UNIQUE` also gave you the index on `order_id`, so this foreign key needs no extra one.',
      accept: [
        `create table reviews (id bigint generated by default as identity primary key, order_id bigint not null, rating smallint not null, body text, check (rating > 0 and rating < 6), constraint one_each unique (order_id), foreign key (order_id) references orders on delete cascade)`,
      ],
      reject: [
        `CREATE TABLE reviews (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id BIGINT NOT NULL REFERENCES orders (id) ON DELETE CASCADE, rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT)`,
        `CREATE TABLE reviews (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id BIGINT NOT NULL UNIQUE REFERENCES orders (id) ON DELETE CASCADE, rating INT CHECK (rating BETWEEN 1 AND 5), body TEXT)`,
        `CREATE TABLE reviews (id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id BIGINT NOT NULL UNIQUE REFERENCES orders (id), rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5), body TEXT)`,
      ],
    }),
    drill({
      id: 'favorites',
      title: 'Save it for later',
      prompt: `Customers can save products for later. Create the table \`favorites\` with \`customer_id\`, \`product_id\` and \`created_at\`, which the database fills in by itself. Both ids are required and must exist, a customer can save a product only **once**, and the rows disappear with the customer. Both “what did Nadia save?” and “who saved product 1?” should find an **index**.`,
      starter: `-- CREATE TABLE …`,
      solution: `CREATE TABLE favorites (\n  customer_id BIGINT NOT NULL REFERENCES customers (id) ON DELETE CASCADE,\n  product_id  BIGINT NOT NULL REFERENCES products (id),\n  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),\n  PRIMARY KEY (customer_id, product_id)\n);\n\nCREATE INDEX favorites_product_id_idx ON favorites (product_id);`,
      hidden: `INSERT INTO products (roastery_id, sku, name, price_idr) VALUES (3, 'MER-2', 'Lereng', 85000);`,
      hiddenNote: 'It tries the same inserts with one more product.',
      probe: `
        CREATE TEMP TABLE probe (n INT, attempt TEXT, outcome TEXT) ON COMMIT PRESERVE ROWS;
        CREATE PROCEDURE pg_temp.try(n INT, attempt TEXT, stmt TEXT) LANGUAGE plpgsql AS $$
        BEGIN
          EXECUTE stmt;
          INSERT INTO probe VALUES (n, attempt, 'accepted');
        EXCEPTION WHEN integrity_constraint_violation THEN INSERT INTO probe VALUES (n, attempt, 'refused');
                  WHEN OTHERS THEN INSERT INTO probe VALUES (n, attempt, SQLERRM);
        END $$;
        CREATE FUNCTION pg_temp.starts_with(col TEXT) RETURNS TEXT LANGUAGE sql AS $$
          SELECT CASE WHEN EXISTS (
            SELECT 1 FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
            WHERE i.indrelid = to_regclass('favorites') AND a.attname = col) THEN 'exists' ELSE 'missing' END $$;
        CALL pg_temp.try(1, 'saving a product', $$INSERT INTO favorites (customer_id, product_id) VALUES (104, 1)$$);
        CALL pg_temp.try(2, 'saving another product', $$INSERT INTO favorites (customer_id, product_id) VALUES (104, 2)$$);
        CALL pg_temp.try(3, 'another customer, same product', $$INSERT INTO favorites (customer_id, product_id) VALUES (101, 1)$$);
        CALL pg_temp.try(4, 'saving the same product again', $$INSERT INTO favorites (customer_id, product_id) VALUES (104, 1)$$);
        CALL pg_temp.try(5, 'a product that does not exist', $$INSERT INTO favorites (customer_id, product_id) VALUES (104, 999)$$);
        CALL pg_temp.try(6, 'a customer who does not exist', $$INSERT INTO favorites (customer_id, product_id) VALUES (999, 1)$$);
        CALL pg_temp.try(7, 'no customer at all', $$INSERT INTO favorites (customer_id, product_id) VALUES (NULL, 1)$$);
        CALL pg_temp.try(8, 'no product at all', $$INSERT INTO favorites (customer_id, product_id) VALUES (101, NULL)$$);
        INSERT INTO probe SELECT 9, 'rows without created_at', count(*) FROM favorites WHERE created_at IS NULL;
        CALL pg_temp.try(10, 'deleting a customer with favorites', $$DELETE FROM customers WHERE id = 104$$);
        INSERT INTO probe VALUES (11, 'index that starts with customer_id', pg_temp.starts_with('customer_id')), (12, 'index that starts with product_id', pg_temp.starts_with('product_id'));
        SELECT attempt, outcome FROM probe ORDER BY n;`,
      hints: [
        'A pair that may exist only once makes a good primary key: `PRIMARY KEY (customer_id, product_id)`.',
        'That key is also an index, but it is sorted by `customer_id` first. It doesn’t help you to find a product.',
        'Add `CREATE INDEX ON favorites (product_id);` after the table.',
      ],
      debrief:
        'Two foreign keys and a primary key over both of them: every many-to-many table looks like this. `order_items` is built the same way, with `qty` and `unit_idr` on top. A primary key also means `NOT NULL`. If you chose `UNIQUE` instead, you need `NOT NULL` as well, because a `UNIQUE` rule lets rows with a `NULL` in again and again.',
      accept: [
        `CREATE TABLE favorites (customer_id bigint not null references customers on delete cascade, product_id bigint not null references products on delete cascade, created_at timestamptz not null default now(), primary key (product_id, customer_id)); CREATE INDEX ON favorites (customer_id)`,
        `CREATE TABLE favorites (id bigint generated always as identity primary key, customer_id bigint not null references customers on delete cascade, product_id bigint not null references products, created_at timestamptz not null default now(), unique (customer_id, product_id)); CREATE INDEX ON favorites (product_id)`,
      ],
      reject: [
        `CREATE TABLE favorites (customer_id BIGINT NOT NULL REFERENCES customers (id) ON DELETE CASCADE, product_id BIGINT NOT NULL REFERENCES products (id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (customer_id, product_id))`,
        `CREATE TABLE favorites (customer_id BIGINT NOT NULL REFERENCES customers (id) ON DELETE CASCADE, product_id BIGINT NOT NULL REFERENCES products (id), created_at TIMESTAMPTZ, PRIMARY KEY (customer_id, product_id)); CREATE INDEX ON favorites (product_id)`,
        `CREATE TABLE favorites (customer_id BIGINT NOT NULL REFERENCES customers (id), product_id BIGINT NOT NULL REFERENCES products (id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()); CREATE INDEX ON favorites (customer_id); CREATE INDEX ON favorites (product_id)`,
        `CREATE TABLE favorites (customer_id BIGINT REFERENCES customers (id) ON DELETE CASCADE, product_id BIGINT REFERENCES products (id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (customer_id, product_id)); CREATE INDEX ON favorites (product_id)`,
      ],
    }),
    docs(
      ['Constraints', 'https://www.postgresql.org/docs/current/ddl-constraints.html'],
      ['Data types', 'https://www.postgresql.org/docs/current/datatype.html'],
      ['Don’t Do This (Postgres wiki)', 'https://wiki.postgresql.org/wiki/Don%27t_Do_This'],
      ['UUID functions', 'https://www.postgresql.org/docs/current/functions-uuid.html'],
    ),
  ],
})
