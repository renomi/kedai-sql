# Rules for agents

[README.md](README.md) explains what Kedai SQL is and how it works. [CONTRIBUTING.md](CONTRIBUTING.md) explains where things are, the import and style rules, and all commands. [`docs/GLOSSARY.md`](docs/GLOSSARY.md) says which words to use for the parts of this project in names, comments and docs, and which to avoid. This file only has the rules for tests, because those are the easiest to get wrong, and one rule about what to say when something slowed you down.

## Tests

Every test has to catch a bug that a reader would notice and that no other test catches. Before you write a test, say which bug that is. If you can't, don't write the test.

### Start in the browser

Write a Playwright test in `e2e/` whenever a reader can reach the behaviour. The test does what a reader does, and it ends with something that anybody can check again: a text on the page, an address, the content of the clipboard, or a result from Postgres. First look for a spec that already makes this journey, and add your check there. When you change a page, also look for the specs that open it, because no report tells you that a journey is missing.

`bun run e2e` writes `playwright-report/index.html`, which shows every test with a picture of how it ended.

### Test code on its own only when a browser can't do it

There are three reasons to write a unit test:

- **The content needs a proof.** The tests in `content/` and `scripts/compile/` run every example, every drill with its right and wrong answers, and every proof in Postgres. They also compare the two languages. Never delete one of these because of coverage: they check the texts and the SQL of the guide, not lines of code.
- **There are too many cases for a browser.** Examples are the grading in `engine/core.ts`, how rows move in `follow.ts`, and what the filter of the cheat sheet finds.
- **A reader rarely gets there, but would lose something.** Examples are saved progress that is damaged, and reviews that come back after weeks.

Write such a test before the code. First list every way in which the code can go wrong, with one test name for each. Then write the code. Never write a unit test for code that already works, because the test would only repeat what the code does, mistakes included.

### What not to write

- A test that builds its expected value in the same way as the code does.
- A test with a fake worker, a fake page or a fake Postgres. The browser tests use the real ones. The only stand-in is the `localStorage` in `stores.test.ts`, because those tests need progress that was saved earlier.
- A test for something that only developers see.
- A helper or an export that only a test uses.

### Before you delete a test or read the coverage

Never delete a test before you have seen another test fail because of the same bug. Never write a test only to raise the coverage.

Read [`docs/testing.md`](docs/testing.md) before you delete a test, and whenever you run `bun run coverage`. It explains how to break the code on purpose while a dev server is running, and what to do with a line that no unit test has run.

## Commands

| Command | When |
| --- | --- |
| `bun run test` | After every change. Don't leave out `run`, because `bun test` starts another test runner |
| `bun run build`, then `bun run e2e` | After every change that a reader can see. The browser tests open the last build, not your source files |
| `node_modules/.bin/playwright test e2e/story.spec.ts --project=chromium` | While you work on one journey, also after a build |
| `bun run coverage` | After you have added or deleted unit tests. [`docs/testing.md`](docs/testing.md) explains the result |
| `bun run check` | Before every commit. While a dev server is running on port 5173, use `DEV_PORT=5173 bun run check`. Otherwise, the last step fails, because Vite only allows one dev server for each project |

Never start two runs of the browser tests at the same time. Every worker has a Postgres in it, so one run needs the whole processor, and each run replaces the report of the one before.

## When something slowed you down

At the end of a task, say what cost you time and will do so again: a flaky test, a script that misleads, a doc or a rule in this file that is wrong, or a tool that gets in the way. Name at most two, the worst first, so that each one gets an answer. For each one, say:

- what happened, and how to see it again
- what it cost, for example a wrong answer or a second run of the browser tests
- how to fix it, in one sentence

Don't fix it before the person you work with has agreed, because it isn't part of the task. If nothing slowed you down, leave this out, and never make something up to fill it.
