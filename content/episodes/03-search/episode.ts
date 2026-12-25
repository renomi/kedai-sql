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
  id: 'search',
  n: 3,
  title: 'Search, quotes and SQL injection',
  part: 'first-day',
  roast: 'light',
  question: 'How do I put what a user typed into a query, safely?',
  goals: ['Search text without caring about case', 'Keep user input out of the SQL', 'Sort by a column the user picks'],
  blocks: [
    message(
      'maya',
      '#general · Monday, 2:30 PM',
      `I just typed **bali** into the order search and got an empty page. That can't be right, because Bali Kintamani is our best seller!
      The list of paid orders has been broken too, since your change this morning. Something about a column named "paid"?`,
    ),
    text(`
## Two kinds of quotes

A jar in the kitchen has a label on it and something inside, and nobody mixes up the word "sugar" with the sugar. SQL wants to know which of the two you mean: **single quotes hold a value, double quotes name a column or table**. In JavaScript, \`'paid'\` and \`"paid"\` are the same string, so the double quotes that Prettier puts all over your TypeScript are a bug here.
`),
    example({
      id: 'quotes',
      title: 'Why the list of paid orders broke',
      presets: [
        {
          label: 'Double quotes',
          sql: `SELECT id, bean FROM orders\nWHERE status = "paid";`,
          fails: true,
          note: 'Postgres looked for a *column* called `paid`. To TypeScript this is just a string, so you only find out when the query runs.',
        },
        {
          label: 'Single quotes',
          sql: `SELECT id, bean FROM orders\nWHERE status = 'paid' AND roastery_id = 2;`,
          note: "To put a quote inside a value, write it twice: `'Ma''ruf'`. With bind parameters, further down, you don't have to think about this at all.",
        },
      ],
    }),
    text(`
## Match part of a text

In a crossword, you look for a word when you only have some of its letters. \`LIKE\` does that for you. You give it a pattern, where \`_\` is one empty square and \`%\` stands for any number of them, even none. \`ILIKE\` works the same way but ignores case. A plain \`=\` compares the whole value, including upper and lower case.
`),
    example({
      id: 'ilike',
      title: 'Find the Bali orders',
      presets: [
        {
          label: '=',
          sql: `SELECT id, bean FROM orders WHERE bean = 'bali';`,
          note: 'Zero rows, because no bean is called exactly `bali`.',
        },
        {
          label: 'LIKE',
          sql: `SELECT id, bean FROM orders WHERE bean LIKE '%bali%';`,
          ask: 'The pattern is right. Does it find `Bali Kintamani`?',
          note: 'Still zero rows. `LIKE` is case-sensitive, and these beans start with a capital B.',
        },
        {
          label: 'ILIKE',
          sql: `SELECT id, bean FROM orders WHERE bean ILIKE '%bali%';`,
          note: "That's the fix for Maya. Have a look at order 5008, though: somebody typed `Bali Kintamni`. Sooner or later that happens in every free-text column, and {ep:schema} deals with it.",
        },
      ],
    }),
    debt(
      'planted',
      `\`ILIKE '%bali%'\` is fine for 20 rows, but it has to read **every** one of them. An ordinary index is sorted from the first letter, and this pattern doesn't say what the first letter is. We will meet this line again at 10 million orders, in {ep:indexes}.`,
    ),
    text(`
## Never paste input into SQL

You phone a bakery: "Please write Happy Birthday Anna on the cake, in blue." The cake arrives, and it says "Happy Birthday Anna in blue". The baker couldn't tell the text from the instructions. A database can make the same mistake the other way round, and take part of what a visitor typed for an instruction.

Our search box works, so let's try to break it. The first query builds its SQL by gluing strings together. Try each input and read what Postgres receives.
`),
    example({
      id: 'injection',
      title: 'The search box, attacked',
      knob: {
        id: 'q',
        label: 'What the user types',
        value: `x' OR 1=1 --`,
        options: ['bali', `x' OR 1=1 --`, `'; DELETE FROM opt_outs; --`],
      },
      presets: [
        {
          label: 'Glued string',
          sql: `SELECT id, bean, total_idr FROM orders\nWHERE bean ILIKE '%{{q}}%'\n;\n\nSELECT count(*) AS opt_outs_left FROM opt_outs;`,
          note: 'The quote in the input ends the string, and everything after it runs as code. That is how an attacker sees every order. The third input even deletes the unsubscribe list.',
        },
        {
          label: 'Bind parameter',
          sql: `SELECT id, bean, total_idr FROM orders\nWHERE bean ILIKE '%' || $1 || '%';`,
          bind: true,
          note: 'The SQL and the value travel separately, and the value is never parsed as SQL. The worst a strange input can do now is match nothing.',
        },
      ],
    }),
    idea(
      'What you can’t use $1 for',
      `\`$1\` always stands for a value. It can't be a table, a column or the word \`DESC\`. The confusing part is that \`ORDER BY $1\` runs without an error: it sorts by a *constant*, which does nothing. If the user may pick the column, look its name up in a fixed list in your code.`,
    ),
    {
      t: 'snippet',
      id: 'safe-search',
      title: 'Safe search with a sort the user picks',
      md: `Some details here are easy to miss. An empty search has to skip the filter, because \`ILIKE '%%'\` hides rows whose bean is \`NULL\`. If the user types \`%\` or \`_\`, you have to escape it, or it acts as a wildcard. And use a \`Map\` or \`Object.hasOwn\` for the allowlist, because \`SORTS['constructor']\` exists on every object.`,
    },
    text(`
## Mixing AND and OR

Postgres evaluates \`AND\` before \`OR\`, whatever order you write them in. In a query with both, that can let in rows you meant to keep out.
`),
    comparison({
      id: 'and-or',
      title: 'AND binds tighter than OR',
      weaker: {
        tag: 'Lets cheap paid orders through',
        sql: `SELECT id, status, total_idr FROM orders\nWHERE status = 'paid' OR status = 'pending'\n  AND total_idr > 150000\nORDER BY id;`,
      },
      better: {
        tag: 'Says what you meant',
        sql: `SELECT id, status, total_idr FROM orders\nWHERE status IN ('paid', 'pending')\n  AND total_idr > 150000\nORDER BY id;`,
      },
      why: `JavaScript has the same rule for \`||\` and \`&&\`, but there Prettier adds the parentheses for you. In SQL, write them yourself when you mix the two, or use \`IN\`.`,
    }),
    checkYourself(
      {
        id: 'name-or-value',
        read: 'two-kinds-of-quotes',
        q: 'Nadia’s handle is `ntan`. Which condition finds her?',
        options: [
          { text: "`handle = 'ntan'`", ok: true },
          { text: '`"handle" = "ntan"`', hint: 'Double quotes mark a name. Is there a column called `ntan`?' },
          {
            text: "`'handle' = 'ntan'`",
            hint: 'Now both sides are values. Is the text `handle` ever the same as the text `ntan`?',
          },
        ],
        why: "`handle` is the name of a column, and `ntan` is a value in it. Watch out for `'handle' = 'ntan'`: it runs without an error and finds nobody.",
        proof: { sql: `SELECT id FROM customers WHERE handle = 'ntan'`, is: '101' },
      },
      {
        id: 'both-gayos',
        read: 'match-part-of-a-text',
        q: 'Which condition finds both `Gayo Honey` and `Aceh Gayo`?',
        options: [
          { text: "`name ILIKE '%gayo%'`", ok: true },
          { text: "`name LIKE '%gayo%'`", hint: 'Compare the letters one by one. Is `g` the same as `G` for `LIKE`?' },
          {
            text: "`name ILIKE 'gayo%'`",
            hint: 'With this pattern, what does the text have to start with? Check both names.',
          },
        ],
        why: 'The word can be anywhere in the name, so you need a `%` on both sides. It is written with a capital G, so you also need `ILIKE`, which ignores case.',
        proof: { sql: `SELECT count(*) FROM products WHERE name ILIKE '%gayo%'`, is: '2' },
      },
      {
        id: 'why-bind',
        read: 'never-paste-input-into-sql',
        q: "A visitor types `' OR 1=1 --` into the search box. Why can’t that do any harm with a bind parameter?",
        options: [
          { text: 'Postgres never reads the value as SQL', ok: true },
          {
            text: 'The driver removes dangerous characters',
            hint: 'Then nobody could search for Ma’ruf. How do the SQL and the value get to Postgres?',
          },
          {
            text: 'Postgres recognises attacks and refuses them',
            hint: 'It doesn’t have to. When it reads the SQL, is the visitor’s text part of it?',
          },
        ],
        why: 'The SQL and the value travel separately. Postgres only compares the text with the names of the beans, and since no bean is called that, the search finds nothing.',
      },
      {
        id: 'order-by-param',
        read: 'never-paste-input-into-sql',
        q: 'A visitor can pick the column a list is sorted by. A colleague writes `ORDER BY $1` and sends `price_idr` as the value. What does the visitor get?',
        options: [
          { text: 'A list that isn’t sorted by price', ok: true },
          {
            text: 'A list that is sorted by price',
            hint: '`$1` always stands for a value. What happens when you sort every row by the same piece of text?',
          },
          {
            text: 'An error',
            hint: 'There is no error, which makes this hard to notice. Does `$1` stand for the column here, or for a piece of text that happens to be its name?',
          },
        ],
        why: 'For every row, Postgres sorts by the same text, `price_idr`, so the prices play no part. Look the column up in a fixed list in your code, and put the name from that list into the SQL.',
      },
      {
        id: 'or-and',
        read: 'mixing-and-and-or',
        q: 'You want the paid and the shipped orders of roastery 1. Which other orders do you get as well?',
        sql: `SELECT id, roastery_id, status\nFROM orders\nWHERE roastery_id = 1\n  AND status = 'paid'\n  OR status = 'shipped';`,
        options: [
          { text: 'Shipped orders of other roasteries', ok: true },
          {
            text: 'Paid orders of other roasteries',
            hint: 'Postgres combines the two lines with `AND` first. Does a paid order of roastery 2 get past them?',
          },
          {
            text: 'None, the list is right',
            hint: '`AND` is evaluated before `OR`. Does the last line still ask for roastery 1?',
          },
        ],
        why: "Postgres reads this as \"(roastery 1 and paid) or shipped\". Use `status IN ('paid', 'shipped')`, or put parentheses around the two statuses.",
        proof: {
          sql: `SELECT id, roastery_id FROM orders WHERE (roastery_id = 1 AND status = 'paid' OR status = 'shipped') AND roastery_id <> 1`,
          is: '5009, 4',
        },
      },
    ),
    yourTurn,
    drill({
      id: 'apostrophe',
      title: 'A name with an apostrophe',
      prompt: `**Ma'ruf Hidayat** signs up with the email \`maruf@shop.id\` and the handle \`mhidayat\`. Add this customer to \`customers\`, with the \`full_name\` spelled correctly.`,
      starter: `INSERT INTO customers (email, handle, full_name)\nVALUES ();`,
      solution: `INSERT INTO customers (email, handle, full_name)\nVALUES ('maruf@shop.id', 'mhidayat', 'Ma''ruf Hidayat');`,
      probe: `SELECT email, handle, full_name FROM customers WHERE id > 108 ORDER BY id`,
      hidden: `INSERT INTO customers (email, handle, full_name) VALUES ('nuraini@shop.id', 'nrahman', 'Nur''aini Rahman');`,
      hiddenNote: 'It has one more customer with an apostrophe in the name.',
      hints: [
        'All three values are texts, so they go between single quotes.',
        "Inside a text, write the apostrophe twice: `''`.",
      ],
      debrief:
        'Postgres stores a single apostrophe. You only double it when you type the text into SQL yourself. A bind parameter takes the name exactly as it is.',
      accept: [
        `INSERT INTO customers (handle, email, full_name) VALUES ('mhidayat', 'maruf@shop.id', $$Ma'ruf Hidayat$$)`,
        `INSERT INTO customers (email, handle, full_name) VALUES ('maruf@shop.id', 'mhidayat', E'Ma\\'ruf Hidayat')`,
      ],
      reject: [
        `INSERT INTO customers (email, handle, full_name) VALUES ('maruf@shop.id', 'mhidayat', 'Ma"ruf Hidayat')`,
        `INSERT INTO customers (email, handle, full_name) VALUES ('maruf@shop.id', 'mhidayat', 'Maruf Hidayat')`,
        `INSERT INTO customers (email, handle) VALUES ('maruf@shop.id', 'mhidayat')`,
      ],
    }),
    drill({
      id: 'search',
      title: 'Search the customers',
      prompt: `Support types \`NA\` to find a customer. Return \`id\`, \`email\` and \`full_name\` where the **email or the full name** contains "na" in any case, but only for customers on the \`pro\` plan.`,
      starter: `SELECT id, email, full_name\nFROM customers\nWHERE `,
      solution: `SELECT id, email, full_name\nFROM customers\nWHERE plan = 'pro'\n  AND (email ILIKE '%na%' OR full_name ILIKE '%na%');`,
      hidden: `INSERT INTO customers (email, full_name, handle, plan) VALUES ('hana@brew.jp', 'HANA ITO', 'hana', 'pro'), ('x@y.z', 'NATE', 'nate', 'pro'), ('banana@y.z', 'Bob', 'bob', 'starter');`,
      hiddenNote: 'It has more customers, on both plans, with matches in only one of the two columns.',
      hints: [
        'You need one `AND` and one `OR`. Which of the two has to be evaluated first?',
        'Put the two `ILIKE` tests in parentheses.',
      ],
      debrief:
        'Without the parentheses, a customer whose name matches skips the plan check, so support would see starter customers too.',
      accept: [
        `select id, email, full_name from customers where (lower(email) like '%na%' or lower(full_name) like '%na%') and plan <> 'starter'`,
        `SELECT id, email, full_name FROM customers WHERE plan = 'pro' AND concat(email, ' ', full_name) ILIKE '%na%'`,
      ],
      reject: [
        `SELECT id, email, full_name FROM customers WHERE plan = 'pro' AND email ILIKE '%na%' OR full_name ILIKE '%na%'`,
        `SELECT id, email, full_name FROM customers WHERE plan = 'pro' AND email ILIKE '%na%'`,
        `SELECT id, email, full_name FROM customers WHERE plan = 'pro' AND (email LIKE '%NA%' OR full_name LIKE '%NA%')`,
      ],
    }),
    docs(
      ['Pattern matching', 'https://www.postgresql.org/docs/current/functions-matching.html'],
      ['node-postgres: parameterized queries', 'https://node-postgres.com/features/queries'],
      [
        'OWASP: SQL injection prevention',
        'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html',
      ],
    ),
  ],
})
