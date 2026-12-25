import { checkYourself, docs, drill, episode, example, idea, message, text, yourTurn } from '#content/blocks.ts'

export default episode({
  id: 'toolbox',
  n: 19,
  title: 'The modern toolbox',
  part: 'ten-million-orders',
  roast: 'espresso',
  question: 'Which tools should I use on top of Postgres, and what can Postgres do by itself?',
  goals: ['Choose a query library', 'Test against a real database', 'Search, embed, partition without a new service'],
  blocks: [
    message(
      'rafi',
      'DM · month 12',
      `I'm back from leave! The baby sleeps through the night now, and the shop is still fast with 10 million orders. Wow!
      Two new developers start on Monday, and they're already asking: which ORM do we use, how do we test, and do we need a separate search engine? Can you write it down?`,
    ),
    text(`
## ORM, query builder or plain SQL?

You can now read whatever SQL a library produces, so choose by how much of it you want to write yourself. They all support bind parameters. Whichever you pick, finding a missing index is still your job.
`),
    {
      t: 'table',
      caption: 'Four ways to talk to Postgres from TypeScript',
      head: ['Tool', 'You write', 'Strong at', 'Watch out for'],
      rows: [
        ['`pg`', 'SQL', 'Nothing between you and Postgres', 'You write the row types, and nobody checks them'],
        [
          '[Kysely](https://kysely.dev)',
          'Typed SQL in method calls',
          'Close to plain SQL, checked by the compiler',
          'You write the migrations and every join yourself',
        ],
        [
          '[Drizzle](https://orm.drizzle.team)',
          'Typed SQL, or a relations API',
          'Schema in TypeScript, generated migrations',
          'Some relation queries become large, so read the log',
        ],
        [
          '[Prisma](https://www.prisma.io/orm)',
          'Objects',
          'Teams that do not want to think in joins',
          'Reports often need raw SQL. In version 7, locks do too.',
        ],
      ],
    },
    {
      t: 'snippet',
      id: 'kysely',
      title: 'Maya’s report in Kysely',
      md: `The query from {ep:reports}, with \`FILTER\`. A misspelled column does not compile.`,
    },
    {
      t: 'snippet',
      id: 'drizzle',
      title: 'The latest order in Drizzle',
      md: `The latest order per customer, as in {ep:ctes}. Drizzle stays close to SQL, and \`DISTINCT ON\` has its own method.`,
    },
    idea(
      'Log the SQL, whichever tool you use',
      `Turn on query logging in development and look at it once per feature. If one page prints the same query 50 times, that is an N+1, and you can fix it before anybody notices.`,
    ),
    text(`
## Test against a real Postgres

You always win a quiz when you wrote the answers yourself. A mocked database is such a quiz: it returns what you told it to return, so it can't show you that your SQL is wrong. The in-browser engine of this page is [PGlite](https://pglite.dev), Postgres compiled to WebAssembly. It starts inside your test in about a second, with no Docker. For locks and several connections, use a container.
`),
    {
      t: 'snippet',
      id: 'pglite-test',
      title: 'A test that runs real SQL',
      md: `This guide is tested the same way. In its project folder, \`bun run test\` runs every example you can run here, and every drill.`,
    },
    text(`
## Full-text search

Somebody searches for "running shoe", and you have a text called "The best shoes for a long run". \`ILIKE\` compares letters, so it misses that one. Full-text search works with *words*: it ignores endings, skips "the" and "and", and ranks the results. For a shop or a help centre, that is often enough.
`),
    example({
      id: 'full-text',
      title: 'Search the tasting notes',
      setup: `CREATE TABLE tasting_notes (
  product_id BIGINT PRIMARY KEY REFERENCES products (id),
  body       TEXT NOT NULL,
  search     TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', body)) STORED
);
INSERT INTO tasting_notes (product_id, body) VALUES
  (1, 'Dark chocolate and orange peel. A heavy, syrupy body.'),
  (2, 'Honey sweetness with ripe berries and a clean finish.'),
  (3, 'Orange blossom, lemongrass and black tea. Very bright and floral.'),
  (4, 'Tamarind and palm sugar. Juicy, with chocolates in the finish.'),
  (5, 'Earthy and spicy, with cedar and a hint of dark chocolate.'),
  (7, 'Brown sugar, ripe fruit, low acidity.'),
  (8, 'Milk chocolate and toasted nuts, without the caffeine.');
CREATE INDEX tasting_notes_search_idx ON tasting_notes USING gin (search);`,
      presets: [
        {
          label: 'Find words',
          sql: `SELECT p.name, n.body\nFROM tasting_notes n\nJOIN products p\n  ON p.id = n.product_id\nWHERE n.search @@ websearch_to_tsquery('english', 'chocolate -milk');`,
          note: '`websearch_to_tsquery` understands what people type: `"exact phrase"`, `or`, and `-without`. It also found "chocolates", because both words share one stem.',
        },
        {
          label: 'Rank and highlight',
          sql: `SELECT p.name,\n  round(ts_rank(n.search, q)::numeric, 3) AS rank,\n  ts_headline('english', n.body, q, 'StartSel=[, StopSel=]') AS hit\nFROM tasting_notes n\nJOIN products p\n  ON p.id = n.product_id\nCROSS JOIN websearch_to_tsquery('english', 'dark or chocolate') AS q\nWHERE n.search @@ q\nORDER BY rank DESC, p.name;`,
          note: 'The best match comes first, and `ts_headline` marks the words for your result page.',
        },
        {
          label: 'What is stored',
          sql: `SELECT search FROM tasting_notes WHERE product_id = 1;`,
          note: 'You see word stems with their positions. The column is generated, so it always matches the text.',
        },
      ],
    }),
    text(`
## Search by meaning with pgvector

In a supermarket, coffee is next to tea and a long way from the dog food. If you know where the coffee is, you will find the tea, even in a shop you have never been to.

A language model can sort texts like that. It turns a text into a list of numbers, an [[embedding]], where similar meanings lie close together. The \`vector\` extension stores such lists and finds the nearest ones. The numbers below are made up and have three dimensions, so that you can check them by eye. Real ones have hundreds.
`),
    example({
      id: 'pgvector',
      title: 'More like this',
      setup: `CREATE TABLE flavours (
  product_id BIGINT PRIMARY KEY REFERENCES products (id),
  embedding vector(3) NOT NULL
);
INSERT INTO flavours VALUES
  (1, '[0.9, 0.2, 0.1]'), (2, '[0.3, 0.9, 0.2]'), (3, '[0.1, 0.3, 0.9]'),
  (4, '[0.4, 0.6, 0.5]'), (5, '[0.8, 0.1, 0.2]'), (8, '[0.8, 0.4, 0.1]');`,
      presets: [
        {
          label: 'Nearest neighbours',
          sql: `-- the three numbers mean: chocolate, fruit, floral\nSELECT p.name,\n  round((f.embedding <=> '[1, 0.2, 0]')::numeric, 3) AS distance\nFROM flavours f\nJOIN products p\n  ON p.id = f.product_id\nORDER BY f.embedding <=> '[1, 0.2, 0]'\nLIMIT 3;`,
          note: '`<=>` is cosine distance: 0 means the same direction. For large tables, `CREATE INDEX … USING hnsw (embedding vector_cosine_ops)` makes it fast and slightly approximate.',
        },
        {
          label: 'Like product 3',
          sql: `SELECT p.name, round((f.embedding <=> me.embedding)::numeric, 3) AS distance\nFROM flavours me\nJOIN flavours f\n  ON f.product_id <> me.product_id\nJOIN products p\n  ON p.id = f.product_id\nWHERE me.product_id = 3\nORDER BY distance\nLIMIT 3;`,
          note: 'This is a normal query, so you can join other tables or filter by price, and row-level security still applies. That is the main reason to keep vectors in the same database as your data.',
        },
      ],
    }),
    text(`
## Views and partitions

A view is a saved query with a name. Partitions split one big table into parts, for example by month, and your queries still see a single table.
`),
    example({
      id: 'views-partitions',
      title: 'Let the database do it',
      presets: [
        {
          label: 'View',
          sql: `CREATE VIEW collected_orders AS\n  SELECT * FROM orders WHERE status IN ('paid', 'shipped');\n\nSELECT roastery_id, sum(total_idr) AS rupiah\nFROM collected_orders\nGROUP BY roastery_id ORDER BY rupiah DESC;`,
          note: 'A saved query with a name. "Collected" is now defined in one place, so nobody can forget to include `shipped`.',
        },
        {
          label: 'Materialized view',
          sql: `CREATE MATERIALIZED VIEW daily_revenue AS\n  SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date AS day,\n    sum(total_idr) AS rupiah\n  FROM orders WHERE status IN ('paid', 'shipped')\n  GROUP BY 1;\nCREATE UNIQUE INDEX ON daily_revenue (day);\n\nREFRESH MATERIALIZED VIEW CONCURRENTLY daily_revenue;\nSELECT * FROM daily_revenue ORDER BY day LIMIT 3;`,
          note: 'Here Postgres stores the *result*, so a heavy report opens instantly, but it is only as fresh as the last refresh. With a unique index, people can keep reading while it refreshes.',
        },
        {
          label: 'Partitions',
          sql: `CREATE TABLE events (at TIMESTAMPTZ NOT NULL, kind TEXT)\nPARTITION BY RANGE (at);\nCREATE TABLE events_2026_11 PARTITION OF events\n  FOR VALUES FROM ('2026-11-01') TO ('2026-12-01');\nCREATE TABLE events_2026_12 PARTITION OF events\n  FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');\n\nEXPLAIN (COSTS off)\nSELECT count(*) FROM events\nWHERE at >= '2026-12-10' AND at < '2026-12-11';`,
          note: 'You see one table, and Postgres keeps one file per month, so this query only reads December. It helps most when you delete old data: dropping a month is a `DROP TABLE`, which is instant and leaves nothing to vacuum. Consider it from about 100 GB.',
        },
      ],
    }),
    {
      t: 'table',
      caption: 'Do you need another service?',
      head: ['Need', 'Start with', 'Move on when'],
      rows: [
        [
          'Search',
          'Full-text search, `pg_trgm`',
          'Search *is* your product, or you need facets over millions of documents',
        ],
        ['Job queue', '`SKIP LOCKED`, or a library such as pg-boss', 'You run many thousands of jobs per second'],
        ['Cache', 'A good index, a materialized view', 'The same answer is read far more often than it changes'],
        ['Embeddings', '`pgvector`', 'You have hundreds of millions of vectors'],
        ['Analytics', 'A read replica', 'Reports scan billions of rows. Then a column store.'],
      ],
    },
    checkYourself(
      {
        id: 'still-your-job',
        read: 'orm-query-builder-or-plain-sql',
        q: 'Your team switches from plain SQL to an ORM. Which job does it **not** take off your hands?',
        options: [
          { text: 'Noticing that an index is missing', ok: true },
          {
            text: 'Sending values as bind parameters',
            hint: 'An ORM does that for you. Which problem can’t be seen in the code?',
          },
          {
            text: 'Turning rows into objects',
            hint: 'That is what an ORM is made for. Which problem only shows up when the table has grown?',
          },
        ],
        why: 'The library writes the SQL, but it doesn’t know how much data you have. Log what it sends, and read the plans of the slow queries.',
      },
      {
        id: 'green-tests',
        read: 'test-against-a-real-postgres',
        q: 'All tests are green with a mocked database, but in production the same query fails with a syntax error. How can that be?',
        options: [
          { text: 'The mock never looked at the SQL', ok: true },
          {
            text: 'Production has more rows than the test',
            hint: 'More rows can make a query slow. Do they change its syntax?',
          },
          {
            text: 'The mock uses an older version of Postgres',
            hint: 'What does a mock do with the query you pass to it?',
          },
        ],
        why: 'A mock returns what you told it to return, whatever the query says. A real Postgres in the test, such as PGlite, would have reported the error.',
      },
      {
        id: 'berries',
        read: 'full-text-search',
        q: 'A customer searches for `berry`. Full-text search finds "ripe berries", and `ILIKE \'%berry%\'` doesn’t. What makes the difference?',
        options: [
          { text: 'It compares the stems of words', ok: true },
          {
            text: 'It ignores upper and lower case',
            hint: '`ILIKE` does that as well. Compare the two words letter by letter. Where do they differ?',
          },
          {
            text: 'It forgives typing errors',
            hint: 'Nobody made a typing error here. To you, "berry" and "berries" are the same word. What are they to `ILIKE`?',
          },
        ],
        why: 'Both words have the same stem, so they count as the same word. `ILIKE` compares letters, and "berries" doesn’t contain "berry".',
        proof: {
          sql: `SELECT (to_tsvector('english', 'ripe berries') @@ websearch_to_tsquery('english', 'berry'))::text, ('ripe berries' ILIKE '%berry%')::text`,
          is: 'true, false',
        },
      },
      {
        id: 'vectors-here',
        read: 'search-by-meaning-with-pgvector',
        q: '"Show me products like this one, but under Rp 100.000 and in stock." Why is this easy when the vectors are in Postgres?',
        options: [
          { text: 'Distance, price and stock fit into one query', ok: true },
          {
            text: 'Postgres creates the vectors for you',
            hint: 'A model outside the database does that. What else is stored in the same Postgres?',
          },
          {
            text: 'Postgres always finds the exact nearest ones',
            hint: 'With an `hnsw` index, the result is approximate. What makes the other two conditions easy?',
          },
        ],
        why: 'It is a normal query, so you can join `inventory` and filter by price while you sort by distance. With a separate service, you would have to combine the two results yourself.',
      },
      {
        id: 'old-report',
        read: 'views-and-partitions',
        q: 'The revenue report is a materialized view. A new order has been paid and committed, and the report still shows the old number. Why?',
        options: [
          { text: 'It shows the result of the last refresh', ok: true },
          {
            text: 'It needs a unique index to see new rows',
            hint: 'That index lets people read while it refreshes. What is stored in a materialized view: the query, or its result?',
          },
          {
            text: 'A view can only read shipped orders',
            hint: 'A view reads whatever its query says. When was this query last run?',
          },
        ],
        why: 'A normal view runs its query every time you read it. A materialized view stores the result, so reading it is fast, but it is as old as the last `REFRESH`.',
        proof: {
          sql: `CREATE MATERIALIZED VIEW n AS SELECT count(*) AS orders FROM orders; INSERT INTO orders (customer_id, roastery_id, status, total_idr) VALUES (104, 1, 'paid', 100); SELECT (SELECT orders FROM n), (SELECT count(*) FROM orders)`,
          is: '20, 21',
        },
      },
      {
        id: 'old-events',
        read: 'views-and-partitions',
        q: 'Every month, you delete the events that are older than a year. How do monthly partitions help?',
        options: [
          { text: 'You drop the oldest month as a whole', ok: true },
          {
            text: 'Postgres deletes old partitions by itself',
            hint: 'It doesn’t know how long you want to keep them. What can you do with a month that is a table of its own?',
          },
          {
            text: 'A `DELETE` leaves no dead rows in a partition',
            hint: 'A `DELETE` works the same everywhere. Is there a way without a `DELETE`?',
          },
        ],
        why: 'Dropping a partition is a `DROP TABLE`. It is instant and leaves nothing to vacuum, while a `DELETE` would mark millions of rows as dead.',
      },
    ),
    yourTurn,
    drill({
      id: 'toolbox',
      title: 'Help a customer choose',
      prompt: `A customer types **berry or chocolate** into the search box. Return the product \`name\`, best match first by \`ts_rank\`, then by \`name\`. The table \`tasting_notes (product_id, body, search)\` is ready, and \`search\` is an English \`tsvector\`.`,
      setup: `CREATE TABLE tasting_notes (
  product_id BIGINT PRIMARY KEY REFERENCES products (id),
  body       TEXT NOT NULL,
  search     TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', body)) STORED
);
INSERT INTO tasting_notes (product_id, body) VALUES
  (1, 'Dark chocolate and orange peel. A heavy, syrupy body.'),
  (2, 'Honey sweetness with ripe berries and a clean finish.'),
  (3, 'Orange blossom, lemongrass and black tea. Very bright and floral.'),
  (4, 'Palm sugar and chocolate. Juicy, with more chocolates in the finish.'),
  (5, 'Earthy and spicy, with cedar and a hint of dark chocolate.'),
  (8, 'Milk chocolate and toasted nuts, without the caffeine.');`,
      starter: `SELECT p.name\nFROM tasting_notes n\nJOIN products p\n  ON p.id = n.product_id\nWHERE n.body ILIKE '%berry%'\n  OR n.body ILIKE '%chocolate%';`,
      solution: `SELECT p.name\nFROM tasting_notes n\nJOIN products p\n  ON p.id = n.product_id\nCROSS JOIN websearch_to_tsquery('english', 'berry or chocolate') AS q\nWHERE n.search @@ q\nORDER BY ts_rank(n.search, q) DESC, p.name;`,
      ordered: true,
      hidden: `UPDATE tasting_notes SET body = 'BERRIES! Berry, berries and some chocolate.' WHERE product_id = 3; UPDATE tasting_notes SET body = 'Tea and toast.' WHERE product_id = 5;`,
      hiddenNote: 'It has notes in capital letters and with several plurals.',
      hints: [
        'The match operator is `@@`: `n.search @@ query`.',
        "`websearch_to_tsquery('english', 'berry or chocolate')` builds the query.",
        'Put the query in the `FROM` list with a short name, and use it twice: in `WHERE` and in `ts_rank`.',
      ],
      debrief:
        '`ILIKE \'%berry%\'` never finds "berries". Full-text search stores the stem of each word, and both words have the same stem.',
      accept: [
        `SELECT p.name FROM products p JOIN tasting_notes n ON n.product_id = p.id WHERE search @@ to_tsquery('english', 'berries | chocolates') ORDER BY ts_rank(search, to_tsquery('english', 'berries | chocolates')) DESC, 1`,
      ],
      reject: [
        `SELECT p.name FROM tasting_notes n JOIN products p ON p.id = n.product_id WHERE n.body ILIKE '%berry%' OR n.body ILIKE '%chocolate%' ORDER BY p.name`,
        `SELECT p.name FROM tasting_notes n JOIN products p ON p.id = n.product_id WHERE n.search @@ websearch_to_tsquery('english', 'berry or chocolate') ORDER BY p.name`,
        `SELECT p.name FROM tasting_notes n JOIN products p ON p.id = n.product_id WHERE n.search @@ websearch_to_tsquery('english', 'berry chocolate') ORDER BY p.name`,
      ],
    }),
    docs(
      ['Full-text search', 'https://www.postgresql.org/docs/current/textsearch.html'],
      ['pgvector', 'https://github.com/pgvector/pgvector'],
      ['Table partitioning', 'https://www.postgresql.org/docs/current/ddl-partitioning.html'],
      ['PGlite', 'https://pglite.dev/docs/'],
    ),
  ],
})
