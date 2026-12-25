import { checkYourself, comparison, docs, drill, episode, example, message, text, yourTurn } from '#content/blocks.ts'

export default episode({
  id: 'jsonb',
  n: 13,
  title: 'JSONB, and one query instead of fifty-one',
  part: 'busy-days',
  roast: 'dark',
  question: 'When is JSON in a database a good idea, and how do I return nested data?',
  goals: ['Read and search JSON', 'Build a nested API response', 'Stop the N+1 loop'],
  blocks: [
    message(
      'bima',
      '#website · month 5',
      `The page with all our customers is slow, so I counted. One visit sends **51 queries**: 1 for the customers and 50 in a loop for their orders.
      Let's make it one. And while we're there, let Postgres read the raw Midtrans messages, so we don't have to take them apart in Node.`,
    ),
    text(`
## Read a JSON column

\`webhook_events.payload\` is [[JSONB]]: JSON that Postgres has already parsed. One arrow, \`->\`, gives you a part of it as JSON, so you can go one level deeper from there. Two arrows, \`->>\`, give you the value as text. Most errors with JSONB come from mixing up the two.
`),
    example({
      id: 'jsonb-operators',
      title: 'Open a Midtrans event',
      presets: [
        {
          label: '-> and ->>',
          sql: `SELECT payload -> 'transaction_status' AS one_arrow,\n  payload ->> 'transaction_status' AS two_arrows\nFROM webhook_events\nWHERE id = 'evt_9f2a';`,
          note: 'Look at the quotes: `->` returns a JSON string and keeps them, and `->>` returns plain text. `settlement` means that the money has arrived.',
        },
        {
          label: 'Compare wrongly',
          sql: `SELECT id FROM webhook_events\nWHERE payload -> 'transaction_status' = 'refund';`,
          fails: true,
          note: 'The left side is JSON, so Postgres tries to read the right side as JSON too, and `refund` without quotes is not JSON.',
        },
        {
          label: 'Go deeper',
          sql: `SELECT id,\n  payload -> 'customer' ->> 'email' AS email,\n  payload #>> '{tags,0}'            AS first_tag,\n  (payload ->> 'gross_amount')::numeric AS rupiah\nFROM webhook_events;`,
          note: 'Everything that comes out of `->>` is text, and as text, 90000 sorts after 1000000. Cast numbers before you sort or calculate with them. Amounts from Midtrans have two decimals, so cast them with `::numeric`. An `::int` fails on the `.00`.',
        },
        {
          label: 'Contains',
          sql: `SELECT id, payload ->> 'order_id' AS order_id\nFROM webhook_events\nWHERE payload @> '{"customer": {"tier": "pro"}, "tags": ["priority"]}';`,
          note: '`@>` means "contains at least this". It compares from the top of the document, so you write the whole path. `{"tier": "pro"}` on its own finds nothing, because `tier` is inside `customer`. A single index can serve all queries of this kind.',
        },
        {
          label: 'JSON to rows',
          sql: `SELECT tag, count(*) AS events\nFROM webhook_events,\n  jsonb_array_elements_text(payload -> 'tags') AS tag\nGROUP BY tag\nORDER BY events DESC, tag;`,
          note: 'This turns an array into rows. After that you can use everything you know from normal tables.',
        },
      ],
    }),
    text(`
## Column or JSON?

If you filter, join or sort by it, or if it must always exist, make it a **column**. If you only store it and give it back, or somebody else decides its shape, use **JSONB**.

A webhook payload is a good candidate for JSONB. An order total isn't, because inside JSON you have no \`NOT NULL\`, no foreign keys and no useful statistics for the planner.
`),
    text(`
## One index for many questions

An ordinary index sorts whole values, which is no help when you look for one key somewhere inside a document. A [[GIN index]] lists the keys and values themselves, and for each of them the rows that contain it. With it, Postgres finds the matching documents without opening every one.
`),
    example({
      id: 'gin-jsonb',
      title: 'Index the payload',
      setup: `INSERT INTO webhook_events (id, payload)
SELECT 'evt_bulk_' || n, jsonb_build_object(
  'transaction_status', (ARRAY['refund', 'settlement', 'expire'])[1 + n % 3],
  'order_id', 'BULK-' || n,
  'gross_amount', (50000 + n) || '.00'
)
FROM generate_series(1, 5000) AS n;
CREATE INDEX webhook_payload_idx
  ON webhook_events USING gin (payload jsonb_path_ops);
ANALYZE webhook_events;`,
      presets: [
        {
          label: '@> uses it',
          sql: `EXPLAIN (COSTS off)\nSELECT id FROM webhook_events\nWHERE payload @> '{"order_id": "BULK-4242"}';`,
          note: 'This example first adds 5,000 events and one GIN index. The containment test can use that index.',
        },
        {
          label: '->> does not',
          sql: `EXPLAIN (COSTS off)\nSELECT id FROM webhook_events\nWHERE payload ->> 'order_id' = 'BULK-4242';`,
          note: "The same question asked with `->>`, and now Postgres scans the whole table. If you always filter by one key, give that key its own index: `CREATE INDEX … ((payload ->> 'order_id'))`.",
        },
      ],
    }),
    text(`
## The N+1 problem

Nobody drives to the supermarket for milk, drives home, and then drives back for bread. The customer directory does. It first loads 50 customers, then asks for the orders of each one. Each of those queries is fast. The time goes into the trips, because every one of them has to travel over the network and back.
`),
    { t: 'widget', name: 'roundtrips' },
    example({
      id: 'json-agg',
      title: 'Nested data in one trip',
      presets: [
        {
          label: 'jsonb_agg',
          sql: `SELECT c.id, c.handle,\n  coalesce(\n    jsonb_agg(\n      jsonb_build_object('id', o.id, 'rupiah', o.total_idr)\n      ORDER BY o.id\n    ) FILTER (WHERE o.id IS NOT NULL),\n    '[]'\n  ) AS orders\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nWHERE c.id IN (102, 103, 104)\nGROUP BY c.id\nORDER BY c.id;`,
          note: 'Your React component can use this result as it is. `FILTER` and `coalesce` make sure Putri gets `[]` and not `[null]`.',
        },
        {
          label: 'Two queries',
          sql: `SELECT id, handle FROM customers WHERE id IN (102, 103, 104);\n\nSELECT customer_id, id, total_idr\nFROM orders\nWHERE customer_id = ANY ('{102,103,104}'::bigint[])\nORDER BY customer_id, id;`,
          note: 'This is just as good: load the parents, then **all** children at once, and group them in TypeScript. Some ORMs work this way. It takes two trips, no matter how many customers there are.',
        },
        {
          label: 'Latest 2 each',
          sql: `SELECT c.handle, recent.orders\nFROM customers c\nCROSS JOIN LATERAL (\n  SELECT coalesce(jsonb_agg(x ORDER BY x.id DESC), '[]') AS orders\n  FROM (\n    SELECT o.id, o.bean FROM orders o\n    WHERE o.customer_id = c.id\n    ORDER BY o.created_at DESC LIMIT 2\n  ) x\n) recent\nWHERE c.id IN (101, 104)\nORDER BY c.id;`,
          note: '`LATERAL` from {ep:fan-out} limits the children per parent, so a customer with 10,000 orders does not flood the page.',
        },
      ],
    }),
    comparison({
      id: 'bigint-in-json',
      title: 'Big ids change inside JSON',
      weaker: {
        tag: 'A number that JavaScript cannot hold',
        sql: `SELECT 9007199254740993 AS as_column,\n  jsonb_build_object('id', 9007199254740993) AS as_json;`,
      },
      better: {
        tag: 'Send it as text',
        sql: `SELECT 9007199254740993 AS as_column,\n  jsonb_build_object('id', 9007199254740993::text) AS as_json;`,
      },
      why: `Postgres sends the right number in both cases. But \`pg\` runs \`JSON.parse\` on the JSON column, which turns \`9007199254740993\` into \`9007199254740992\`, the id of a different order. A top-level \`BIGINT\` arrives as a string, so it isn't affected.`,
    }),
    {
      t: 'snippet',
      id: 'jsonb-zod',
      title: 'Check the shape when it arrives',
      md: `JSON from a database is \`unknown\`, whatever your generic says. Parse it once, when it enters your code, and you can trust the type everywhere else. The schema below also turns the text \`"90000.00"\` into a number.

The events in this guide are simplified. A real notification has more fields, such as the \`signature_key\`, which you use to check that it comes from Midtrans. The customer and the items are only in it if your checkout sent them to Midtrans as \`metadata\`.`,
    },
    checkYourself(
      {
        id: 'amounts-as-text',
        read: 'read-a-json-column',
        q: 'Two events have the amounts `"90000.00"` and `"110000.00"`. You sort them with `ORDER BY payload ->> \'gross_amount\'`. Which one comes first?',
        options: [
          { text: '`110000.00`', ok: true },
          {
            text: '`90000.00`',
            hint: 'What type does `->>` give you, and how does Postgres sort values of that type?',
          },
          {
            text: 'Neither, JSON can’t be sorted',
            hint: 'With two arrows, you don’t get JSON any more. What do you get?',
          },
        ],
        why: '`->>` gives you text, and text is compared character by character, so "1" comes before "9". Cast it first: `(payload ->> \'gross_amount\')::numeric`.',
        proof: {
          sql: `SELECT j ->> 'gross_amount' FROM (VALUES ('{"gross_amount": "90000.00"}'::jsonb), ('{"gross_amount": "110000.00"}')) v (j) ORDER BY j ->> 'gross_amount'`,
          is: '110000.00 / 90000.00',
        },
      },
      {
        id: 'country',
        read: 'column-or-json',
        q: 'Every customer has a country, and marketing filters by it all day. At the moment it is stored inside a `JSONB` column. What do you suggest?',
        options: [
          { text: 'Give it a column of its own, with `NOT NULL`', ok: true },
          {
            text: 'Leave it there, because JSON can be filtered as well',
            hint: 'It can. But who makes sure that every customer has a country, and that it is always spelled the same way?',
          },
          {
            text: 'Store it in both places, to be safe',
            hint: 'One day the two will say different things. Which of them is right then?',
          },
        ],
        why: 'Every customer has one, and you filter by it all day, so it should be a column. Then you can use `NOT NULL` and a `CHECK`, and the planner gets good statistics.',
      },
      {
        id: 'which-operator',
        read: 'one-index-for-many-questions',
        q: '`webhook_events` has a GIN index on `payload`. Which condition can use it?',
        options: [
          { text: '`payload @> \'{"order_id": "BEAN-01"}\'`', ok: true },
          {
            text: "`payload ->> 'order_id' = 'BEAN-01'`",
            hint: 'The index covers the document as a whole. What does this condition compare?',
          },
          {
            text: "`payload::text LIKE '%BEAN-01%'`",
            hint: 'The index knows keys and values. Does it know the document as one long text?',
          },
        ],
        why: '`@>` asks whether the document contains something, and this index is made for that. For `->>`, you would need a separate index on that one key.',
      },
      {
        id: 'where-time-goes',
        read: 'the-n-1-problem',
        q: 'A page runs 51 queries. Postgres needs 0.2 ms for each of them, and the page still takes a whole second. Where does the time go?',
        options: [
          { text: 'Travelling to the database and back', ok: true },
          { text: 'Searching without an index', hint: 'A missing index makes a query slow. How slow are these?' },
          {
            text: 'Running the `JSONB` functions',
            hint: '51 × 0.2 ms is about 10 ms, and that covers everything Postgres does. What happens between two queries?',
          },
        ],
        why: 'Each query waits for its own trip over the network, and there are 51 of them. If you get the same data with one or two queries, you only wait for one or two trips.',
      },
      {
        id: 'null-in-array',
        read: 'the-n-1-problem',
        q: 'Putri has no orders. What does this query return for her?',
        sql: `SELECT jsonb_agg(o.id)\nFROM customers c\nLEFT JOIN orders o\n  ON o.customer_id = c.id\nWHERE c.id = 104;`,
        options: [
          { text: '`[null]`', ok: true },
          { text: '`[]`', hint: 'After the left join, Putri has one row. What is in its `o.id`?' },
          {
            text: '`NULL`',
            hint: 'You would get that if there were no rows to collect. How many rows does the left join leave for Putri?',
          },
        ],
        why: 'The left join keeps Putri with an empty right side, and `jsonb_agg` puts that `NULL` into the array. Leave it out with `FILTER (WHERE o.id IS NOT NULL)`, and then use `coalesce` to get `[]`.',
        proof: { is: '[null]' },
      },
    ),
    yourTurn,
    drill({
      id: 'find-in-json',
      title: 'Who bought the Bali beans?',
      prompt: `Search the stored webhooks. Return the \`id\` of every event whose \`items\` contain the sku \`KIN-BALI\`, and the customer's email from the \`payload\`. You write the whole query on \`webhook_events\`.`,
      starter: `-- SELECT …`,
      solution: `SELECT id, payload #>> '{customer,email}' AS email\nFROM webhook_events\nWHERE payload @> '{"items": [{"sku": "KIN-BALI"}]}';`,
      hidden: `INSERT INTO webhook_events (id, payload) VALUES ('evt_h1', '{"transaction_status": "settlement", "customer": {"email": "a@x.dev"}, "items": [{"sku": "KIN-V60", "qty": 1}, {"sku": "KIN-BALI", "qty": 2}]}'), ('evt_h2', '{"transaction_status": "settlement", "customer": {"email": "b@x.dev"}, "note": "instead of KIN-BALI", "items": [{"sku": "KIN-HONEY", "qty": 1}]}');`,
      hiddenNote: 'There, the beans can be the second item, and one event only mentions them in a note.',
      hints: [
        '`@>` asks whether the JSON on the left contains the JSON on the right.',
        'Draw the shape from the outside in: an object with `items`, which is an array with an object that has this `sku`.',
        "For the email as text, go two levels deep with `#>> '{customer,email}'`.",
      ],
      debrief:
        '`@>` finds the item at any position of the array, and a GIN index can answer it. A search through the payload as text would also have found the note.',
      accept: [
        `SELECT e.id, e.payload -> 'customer' ->> 'email' FROM webhook_events e WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(e.payload -> 'items') AS item WHERE item ->> 'sku' = 'KIN-BALI')`,
        `SELECT id, payload #>> '{customer,email}' FROM webhook_events WHERE payload -> 'items' @> '[{"sku": "KIN-BALI"}]'`,
      ],
      reject: [
        `SELECT id, payload #>> '{customer,email}' FROM webhook_events WHERE payload #>> '{items,0,sku}' = 'KIN-BALI'`,
        `SELECT id, payload #>> '{customer,email}' FROM webhook_events WHERE payload::text LIKE '%KIN-BALI%'`,
        `SELECT id, payload #> '{customer,email}' FROM webhook_events WHERE payload @> '{"items": [{"sku": "KIN-BALI"}]}'`,
      ],
    }),
    drill({
      id: 'jsonb',
      title: 'The order page in one query',
      prompt: `The order page needs, for each order of customer **101**: \`id\`, \`status\`, and \`items\`, a JSON array of \`{"name": …, "qty": …}\` sorted by product name. Newest order first. Use \`jsonb_agg\`.`,
      starter: `SELECT o.id, o.status, p.name, i.qty\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nJOIN products p\n  ON p.id = i.product_id\nWHERE o.customer_id = 101;`,
      solution: `SELECT o.id, o.status,\n  jsonb_agg(\n    jsonb_build_object('name', p.name, 'qty', i.qty) ORDER BY p.name\n  ) AS items\nFROM orders o\nJOIN order_items i\n  ON i.order_id = o.id\nJOIN products p\n  ON p.id = i.product_id\nWHERE o.customer_id = 101\nGROUP BY o.id\nORDER BY o.created_at DESC;`,
      ordered: true,
      hidden: `INSERT INTO order_items VALUES (5005, 5, 1, 80000), (5005, 2, 3, 90000); UPDATE orders SET created_at = '2026-12-09T00:00:00Z' WHERE id = 5002;`,
      hiddenNote: 'It has an order with three products, and the newest order there is a different one.',
      hints: [
        'Group by `o.id`. The other columns of `orders` come along, because `id` is the primary key.',
        '`jsonb_agg(… ORDER BY p.name)` sorts inside the array.',
      ],
      debrief:
        'When you group by a primary key, you can select every other column of that table too, because Postgres knows each group has only one value for them.',
      accept: [
        `SELECT o.id, o.status, (SELECT json_agg(json_build_object('qty', i.qty, 'name', p.name) ORDER BY p.name) FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = o.id) FROM orders o WHERE customer_id = 101 ORDER BY created_at DESC`,
      ],
      reject: [
        `SELECT o.id, o.status, jsonb_agg(jsonb_build_object('name', p.name, 'qty', i.qty) ORDER BY i.product_id) FROM orders o JOIN order_items i ON i.order_id = o.id JOIN products p ON p.id = i.product_id WHERE o.customer_id = 101 GROUP BY o.id ORDER BY o.id DESC`,
        `SELECT o.id, o.status, jsonb_agg(p.name ORDER BY p.name) FROM orders o JOIN order_items i ON i.order_id = o.id JOIN products p ON p.id = i.product_id WHERE o.customer_id = 101 GROUP BY o.id ORDER BY o.created_at DESC`,
      ],
    }),
    docs(
      ['JSON types', 'https://www.postgresql.org/docs/current/datatype-json.html'],
      ['JSON functions and operators', 'https://www.postgresql.org/docs/current/functions-json.html'],
      ['GIN indexes', 'https://www.postgresql.org/docs/current/gin.html'],
    ),
  ],
})
