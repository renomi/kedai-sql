# Delete tests and read the coverage

[`AGENTS.md`](../AGENTS.md) says which tests to write. This file explains how to find out whether a test can go, and what to do with the lines that `bun run coverage` lists.

## Before you delete a test

A test can only go when another test catches the same bug. To find out:

1. Make a copy of the project and work there. In the project itself, a dev server that is running would show the broken code at once.
2. In the copy, replace port 4180 in `playwright.config.ts` with another one. If a site is already running on port 4180, the browser tests open that site, which doesn't have the broken code.
3. Break the code that the test is about.
4. Build the copy, because the browser tests open the last build. Then run all other tests.

If none of them fails, keep the test, or write a browser test that does fail.

## Coverage

`bun run coverage` runs the unit tests and shows which lines and branches they have not run. It only looks at the code that unit tests are for. `coverage.include` in `vitest.config.ts` lists those files, so add a file there when it gets its first unit test.

The command fails when less than 90% of the lines or 85% of the branches have run. Never write a test only to raise these numbers. Instead, ask about each line that has not run:

- Can a reader get there in the browser? Then look for the journey in `e2e/`, and write it if it is missing.
- Can nobody get there? Then delete the line.
- Is it for an old browser, or for a moment that can't be repeated? Then leave it as it is.

There are two things that the report can't tell you:

- **Whether a line is tested.** It only shows that the line has run, not that a test has checked what it does.
- **What the browser tests reach.** It leaves out the components, the worker and every other file that has no unit tests. A journey that is missing in `e2e/` never shows up there.
