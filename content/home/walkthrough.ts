import { walkthrough } from '#content/blocks.ts'

/** The walkthrough at the top of the home page. In it, a question from the shop becomes a query. */
export const homeWalkthrough = walkthrough({
  id: 'home',
  title: 'Which coffee runs out first?',
  steps: [
    {
      label: 'FROM',
      sql: `SELECT name\nFROM products;`,
      note: 'Maya wants to call the roasteries, but where should she start? This is everything the shop sells.',
    },
    {
      label: 'JOIN',
      sql: `SELECT name, bags\nFROM products\nJOIN inventory ON product_id = id;`,
      focus: ['bags', 'JOIN inventory ON product_id = id'],
      columns: ['bags'],
      note: 'Another table knows how many bags are left. `JOIN` puts that number next to each name.',
    },
    {
      label: 'WHERE',
      sql: `SELECT name, bags\nFROM products\nJOIN inventory ON product_id = id\nWHERE bags < 10;`,
      note: 'Twelve bags will last a while. `WHERE` only keeps what is running low.',
    },
    {
      label: 'ORDER BY',
      sql: `SELECT name, bags\nFROM products\nJOIN inventory ON product_id = id\nWHERE bags < 10\nORDER BY bags;`,
      note: 'Sort by the number of bags, and the most urgent coffee comes first.',
    },
    {
      label: 'LIMIT',
      sql: `SELECT name, bags\nFROM products\nJOIN inventory ON product_id = id\nWHERE bags < 10\nORDER BY bags\nLIMIT 3;`,
      note: 'Maya has time for three calls today, so three rows are enough. That is a whole query, and it answers her question.',
    },
  ],
})
