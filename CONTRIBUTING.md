# Contributing & architecture

[README.md](README.md) explains what Kedai SQL is and how it works at a high level. This file covers the commands, code structure, conventions, authoring episodes, translations and verification.

## Commands

Don't leave out `run`: `bun build` and `bun test` start Bun's own bundler and test runner instead.

| Command | What it does |
| --- | --- |
| `bun run dev` | Starts the dev server. It also compiles the content again when you change it |
| `bun run build` | Runs every example, compiles the content, writes every page to `dist/client` and checks the result |
| `bun run start` | Serves the last build at http://localhost:4180, with the rules for addresses that Cloudflare uses |
| `bun run test` | Runs the unit tests |
| `bun run e2e` | Tests the last build in Chromium. What depends most on the browser is also tested in Firefox and in WebKit, the engine of Safari, on a computer and on an iPhone. Before the first time, run `bunx playwright install`. Afterwards, `playwright-report/index.html` shows every test with a picture of how it ended |
| `bun run coverage` | Runs the unit tests, and lists the lines and branches that they have not run in the code they are for. `coverage/index.html` shows these in the code. It can't tell what the browser tests reach |
| `bun run typecheck`, `bun run lint`, `bun run format` | Check the types, check the rules and the formatting, or format every file. Formatting includes the order of the imports |
| `bun run check` | Everything that has to be right before a commit: all of the checks above except the coverage, a new build, and a short look at every kind of page on the dev server. It takes five to six minutes. While `bun run dev` is running, use `DEV_PORT=5173 bun run check`, because Vite only allows one dev server for each project |
| `bun run content` | Only does the first part of a build: it runs the examples and compiles the content |
| `bun run e2e:dev` | Only does the last part of `bun run check`: the short look at the dev server. `DEV_PORT` works here too |
| `bun run build:release` | Makes the same build as `bun run build`, but fails when `VITE_SITE_URL` isn't the real address of the site |
| `bun run e2e:live` | Tests what only the host can break, on the site at `BASE_URL`. It is for a site that is already online |
| `bun run translations` | Lists English texts without an Indonesian one, and the other way around |

Git runs `bun run lint` before every commit and stops the commit when something is wrong. The hook is in [`.githooks/`](.githooks/pre-commit), and `bun install` tells Git to look there. It takes three to four seconds and checks all files, also the ones that are not part of the commit. `git commit --no-verify` skips it.

On GitHub, [`ci.yml`](.github/workflows/ci.yml) runs the checks, release build, Chromium desktop/mobile suites and `e2e:dev` on every pull request and push to `main`, then deploys that exact tested build to Cloudflare Workers on `main` when `SITE_URL` is configured. [`cross-browser.yml`](.github/workflows/cross-browser.yml) runs Firefox and WebKit weekly and on demand. On your computer, `scripts/record.ts` only runs examples that changed since the last run; in CI, it runs all of them.

## Where things are

```text
content/                 # episodes, glossary, cheat sheet, Indonesian .po files
database/                # Kedai schema/seeds + 10M-row recorded plans & lock traces
engine/                  # PGlite worker client/runtime and drill grader
scripts/                 # build, record, compile, policy, verify, translations
src/
├── routes/              # pages: load data and compose features only
├── layouts/             # chrome shared around every page (header, drawer, columns, footer)
├── features/            # vertical slices (examples, drills, episode/blocks, widget, …)
├── components/
│   ├── sql/             # shared domain components (editor, result, copy button, glossary links, bean)
│   └── ui/              # pure app-agnostic primitives (button, card, popup, slider — no stores, i18n or sound)
├── stores/              # Zustand stores (progress, drafts, settings) — only created here
├── lib/                 # shared non-component helpers (sound, Postgres bridge, review rules)
├── styles/              # fonts, colours and custom Tailwind tokens
└── i18n/                # locale setup and UI copy in messages/{en,id}.json
e2e/                     # Playwright browser tests against the built site
public/                  # icons, manifests and Cloudflare _headers
docs/                    # GLOSSARY.md, indonesian.md, testing.md and README screenshots
licenses/                # third-party notices for Postgres, pgvector and Flexoki
.github/workflows/       # CI, weekly cross-browser and live smoke checks
```

`generated/`, `dist/` and `src/routeTree.gen.ts` are build outputs — don't edit them (`routeTree.gen.ts` stays in Git because [TanStack Router expects it](https://tanstack.com/router/latest/docs/faq) for types).

### Import boundaries and style rules

Imports flow strictly downward, enforced by [`.oxlintrc.json`](.oxlintrc.json) (outside tests):

```text
src/routes/
  → src/layouts/
    → src/features/            # via index.ts only · no cross-feature imports
      → src/components/sql/
        → src/components/ui/   # pure primitives · no stores, i18n, sound or @generated
          → src/stores/ ↔ src/lib/
            → engine/          # imports nothing above · features import types only
```

Nothing in `src/` reads `content/`, `database/` or `scripts/` — only build outputs in `generated/`. One intentional exception to the `index.ts` rule: pages may import `@/features/walkthrough/on-demand` to lazy-load walkthrough code. No tool checks that a feature's `index.ts` only re-exports, so keep it that way.

```text
src/ & e2e/ (Vite / Playwright)       @/components/ui/button · @/features/home · ./menu
                                      extensions only for CSS & data (@generated/en/guide.json)
                                      aliases in tsconfig.app.json · intra-feature uses ./ or ../

content/, engine/ & scripts/ (Node)   #content/blocks.ts · #database/… · #engine/… · ./record.ts
                                      always include full file extensions · aliases in package.json
```

- **TypeScript environments.** The code runs in three places: on a page (`tsconfig.app.json`), in the worker with Postgres (`tsconfig.worker.json`), and in Node (`tsconfig.node.json`). Each config only knows the globals that exist there, so TypeScript catches a `document` in a script or a `node:fs` in a component. Page tests need both sides and use `tsconfig.tests.json`.
- **Colocation.** Inside a feature, files live next to what uses them. When a second feature needs a helper too, move it to one of the shared folders. A component with several files of its own gets a folder with its name, such as [`widget/table-map/`](src/features/widget/table-map). You won't find folders called `components`, `hooks` or `utils` inside a feature.
- **Blank lines.** Groups of statements have a blank line between them, for example between state, effects and the `return` of a component. The linter checks this (`bunx oxlint --fix` adds missing ones). Only the `snippets.ts` files of the episodes are exempt, because a comment there may belong to the line above it.
- **Types and non-null assertions.** Types are written with `type`, not `interface` (enforced by the linter; the only exception is [`src/router.tsx`](src/router.tsx), where we augment a TanStack Router interface). In `src/` and `engine/`, the linter also forbids `!` after a value.
- **Tailwind classes.** Use the shortest name Tailwind has for a value, for example `leading-tight` instead of `leading-[1.25]` (`bunx oxlint --fix` replaces them). Our own tokens, such as `text-caption` or `gap-apart`, live in [`src/styles/app.css`](src/styles/app.css); when adding a shared token there, register it in [`cn()`](src/lib/cn.ts) too. One-off values stay in square brackets, for example `h-[1.4875rem]`.
- **Unit tests.** Unit tests live in a `__tests__` folder next to the files they test, or in the closest folder covering multiple modules. Browser tests live in `e2e/`. [`AGENTS.md`](AGENTS.md) explains when to write which kind.

## Change or add an episode

An episode is a file such as [`content/episodes/09-nulls/episode.ts`](content/episodes/09-nulls/episode.ts). It calls `episode()` with a title, goals and a list of blocks, using helpers from [`content/blocks.ts`](content/blocks.ts):

| Helper | What it makes |
| --- | --- |
| `message` | A message from a colleague |
| `text` | Text. A line that starts with `## ` becomes a heading |
| `idea` | A box with the main idea |
| `example` | An example that readers can edit and run |
| `comparison` | A weaker and a better way to write the same thing |
| `walkthrough` | A query that is built up in steps |
| `checkYourself` | The questions at the end |
| `yourTurn`, `drill` | The heading above the drills, and a drill |
| `debt` | A shortcut that the shop takes now, or the episode where it pays for it |
| `docs` | Links to the documentation |

Less common blocks, such as a plan or a lock trace, are plain objects described in [`content/types.ts`](content/types.ts).

The text uses a small markup language:

| You write | You get |
| --- | --- |
| `` `code` ``, `**bold**`, `*emphasis*`, `[text](https://…)` | The same as in Markdown |
| `- ` or `1. ` at the start of a line | A list |
| `[[index]]` or `[[index\|indexes]]` | A word from the glossary, with its explanation |
| `{ep:nulls}` | A link to that episode |

To add an episode:

1. Create `content/episodes/NN-id/episode.ts`. The easiest way is to copy one that is already there.
2. Add it to the list in [`content/episodes/index.ts`](content/episodes/index.ts). The numbers have to be consecutive.
3. Look at it with `bun run dev`.
4. Add the Indonesian text, as described below.
5. Run `bun run check`.

The ids of episodes, questions and drills are the keys of the saved progress, and episode ids are also part of the address. Changing one loses the progress that readers have on it.

## Translate

English is written first. The Indonesian text of an episode is in the `id.po` file next to it, with one entry for each paragraph, keyed by the English paragraph. When you change an English paragraph, its translation no longer matches, and the page falls back to English until it is updated.

1. `bun run translations` lists what is missing. For a paragraph that has only changed a little, it also shows the old version.
2. `bun run translations --write` adds the missing paragraphs to the files, with an empty translation for you to fill in.
3. `bun run dev` shows the result. The Indonesian pages are under `/id/`.

UI copy lives in `en.json` and `id.json` in [`src/i18n/messages/`](src/i18n/messages). Shared messages come first, followed by feature-prefixed groups such as `drill_`. Add new messages in the same place in both files.

SQL and table/column names are never translated. [`docs/indonesian.md`](docs/indonesian.md) describes the voice and lists which database words stay English.

## How it stays correct

- **Examples.** The build and tests fail when an example throws an unannounced error, or when an announced error does not happen.
- **Drills.** Every drill has a solution plus lists of other valid answers and plausible wrong ones; tests verify the first pass and the second fail.
- **Questions.** Every wrong option needs a hint, every question links to the section that explains it, and Postgres-dependent questions carry a `proof` query verified by tests.
- **Snippets.** The TypeScript in episodes is type-checked and tested, with database calls running against PGlite.
- **SQL formatting.** All SQL uses two-space indentation and at most 80 characters per line, enforced by test. Syntax highlighting uses [Flexoki](https://stephango.com/flexoki) light and dark, configured at the top of [`scripts/compile/code.ts`](scripts/compile/code.ts).
- **Cheat sheet.** Tests run every card and require at least one returned row; the syntax table may only show SQL covered by a card or tested statement.
- **Translations.** Tests verify that links, code and glossary words survive translation and that identical English sentences share one Indonesian translation.
- **Browser & accessibility.** Playwright exercises the built site with mouse, keyboard and mobile viewports. Any console error or [axe](https://github.com/dequelabs/axe-core) violation fails the suite, alongside checks for focus order, Windows forced-colours and 200% zoom.
- **Prices.** Follow Indonesian marketplace listings checked in December 2026 (coffee per 200 g, Hario 02 filters per 40-pack, Timemore C2 grinder). Kedai, its customers and roasteries are fictional.

## Record the plans and lock traces again

The Postgres in the browser is too small to show a slow query on ten million rows, and it has only one session, so nothing can wait for a lock. Those parts were recorded on a real server and stored in `database/plans.json`, `database/lock-traces.json` and `database/measurements.json`.

To record them again, you need a Postgres server with the `pg_trgm` extension and an **empty** database that you can throw away. The script fills it with 10 million orders:

```sh
DATABASE_URL=postgres://postgres@localhost:5432/scratch node scripts/record-plans.ts
```

Pass `--reuse` to keep the existing orders on a second run. Episodes 15 and 16 cite some of the measured times in prose, so compare those with the new recording.
