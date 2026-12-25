# Kedai SQL

**Try it live:** [kedai-sql.dhanarenomi.workers.dev](https://kedai-sql.dhanarenomi.workers.dev) ([Bahasa Indonesia](https://kedai-sql.dhanarenomi.workers.dev/id))

Kedai SQL is an interactive guide to SQL and PostgreSQL for frontend developers who know some TypeScript. You look after the database of Kedai, a small online coffee shop, while Rafi, the backend developer, is on leave. For one year your colleagues send you messages about things that are missing, wrong or slow, and you fix them.

You don't need to know any SQL, because the first two episodes start from zero. A real Postgres 19 runs in the browser tab, so every example can be changed and run. The whole guide exists in English and in casual Indonesian.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/home-dark.webp">
  <img src="docs/home-light.webp" alt="The home page: a list of episodes on the left, the headline “Rafi is on leave, so the database is yours now” with a start button, and under it a query that is built up in five steps next to the rows it returns">
</picture>

## What is in it

**21 episodes across six parts** take you from your first `SELECT` and `JOIN` through window functions, `NULL`, CTEs, transactions, locks, `JSONB`, functions, triggers, stored procedures, 10-million-row indexes, `EXPLAIN`/MVCC, zero-downtime migrations and row-level security — taught with editable SQL examples, TypeScript comparisons, step-by-step query walkthroughs, 117 questions and 43 graded drills (ending in a three-ticket exam).

Around the episodes sit four reference pages:

- **Cheat sheet** — everyday SQL syntax plus 53 runnable query cards.
- **Playground** — your own copy of the Kedai tables to try anything.
- **Practice** — spaced reviews for solved drills and missed questions (after 1, 3, 7, 21 and 60 days).
- **Glossary** — 47 database terms, also clickable inline throughout the text.

## How it works

There are no accounts and no backend server at runtime. Everything is prebuilt as static files for Cloudflare Workers with React, [TanStack Start](https://tanstack.com/start), Tailwind CSS, Zustand, Paraglide and [PGlite](https://pglite.dev):

- **Build pipeline (`record → compile → prerender → verify`):** [`scripts/record.ts`](scripts/record.ts) captures every example's output on fresh Kedai data via PGlite; [`scripts/compile/`](scripts/compile/) validates links, glossary terms and syntax highlighting per language; TanStack Start prerenders all 140 HTML pages plus [`sitemap.xml`](scripts/sitemap.ts) and [`llms.txt`](scripts/llms.ts); [`scripts/policy.ts`](scripts/policy.ts), [`public/_headers`](public/_headers) and [`scripts/verify.ts`](scripts/verify.ts) enforce CSP, language and page weight.
- **In the browser:** examples show recorded results until you press Run, when PGlite boots in a Web Worker with isolated schemas for examples, drills and the playground (8-second query limit). Drills are graded in [`engine/core.ts`](engine/core.ts) on visible + hidden datasets, plus query text, query plans or mid-transaction crashes where needed.
- **Local-only progress:** stamps, answers, solved drills, drafts and settings stay in `localStorage` (shared across both languages), export/restore as a file on the practice page, and never leave your browser. After your first stamp, the stamp card queries your progress as a `my_year` SQL table to print a [year receipt](src/features/progress/year-button/year.ts).

## Start it

Requires [Bun](https://bun.com) and [Node](https://nodejs.org) 24 or newer, and targets the two latest versions of Chrome, Edge, Firefox and Safari (desktop and mobile).

```sh
bun install
bun run build
bun run start    # http://localhost:4180
```

Common commands (don't omit `run`, as `bun build` and `bun test` invoke Bun's built-ins instead):

| Command | What it does |
| --- | --- |
| `bun run dev` | Starts the dev server and recompiles content on change |
| `bun run test` | Runs unit, content, drill and translation tests in Vitest |
| `bun run e2e` | Runs the Playwright suite across Chromium, Firefox, WebKit and mobile |
| `bun run check` | Runs all checks, build and browser suites before a commit |

## Architecture & contributing

- [CONTRIBUTING.md](CONTRIBUTING.md) — folder layout, import boundaries, all commands, editing episodes, translations and how the content stays verified.
- [`docs/GLOSSARY.md`](docs/GLOSSARY.md) — project terminology (and words to avoid).
- [`docs/indonesian.md`](docs/indonesian.md) — voice, spelling and term guide for Indonesian translations.
- [`docs/testing.md`](docs/testing.md) & [`AGENTS.md`](AGENTS.md) — testing rules and coverage guide.

## License

The code and text of Kedai SQL are under the [MIT License](LICENSE). You may use, change and share them, also commercially, as long as you keep the copyright notice.

The site also ships third-party works — [PGlite](https://pglite.dev) with [pgvector](https://github.com/pgvector/pgvector), Postgres, three fonts (Patrick Hand, Plus Jakarta Sans and JetBrains Mono), [Flexoki](https://stephango.com/flexoki) code colours and the packages in [`package.json`](package.json). Every build writes their full notices to `licenses.txt`.
