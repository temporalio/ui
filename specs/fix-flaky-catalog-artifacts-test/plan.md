# Plan: Fix the flaky catalog artifacts test

## Approach

The catalog script tests are slow because each `pnpm catalog ...` or `pnpm exec esno ...` call is a cold start: pnpm, then esno, which transpiles and loads the catalog module graph and Prettier. Measured on an idle Mac: 3.3 s for the first `pnpm catalog generate`, 1.6 s for each later call. CI under full-suite load is several times slower, so a test that makes four calls in 30 s can time out.

Two changes:

1. **Do less real work.** The two tests that end with `pnpm catalog generate` in `finally` use it only to put repository files back. They save the bytes after the first generate (and the source before the edit) and write those bytes back in `finally`. This removes one cold process from each test, and the restore no longer depends on a process that can itself be slow or fail. Every other process stays, because each one proves a command's wiring, exit status or message.

2. **Timeouts that match the work.** A new helper `scripts/catalog/test-timeouts.ts` exports `catalogProcessBudgetMs` (15 000 ms) and `catalogProcessTimeoutMs(processCount)`, which returns `processCount * catalogProcessBudgetMs`. The constant carries a short comment with the measured times and why the budget is that size. 15 s for one process is about 5x the slowest idle measurement, and above the ~7.5 s per process that the CI failure implies (4 processes passed 30 s). Each process-spawning test, and each `ui-authoring` test that copies and formats the full catalog in process, passes `catalogProcessTimeoutMs(n)` with its real process count (an in-process copy and format counts as one). Tests that start no process and do no full-catalog work keep the vitest default.

Why not a global timeout, retries or `--pool` changes: a global change hides slow tests elsewhere, and a retry hides real flakes. The spec rules these out. A per-test timeout from one named rule keeps the reason in one place. A hung command still fails at its budget.

Why not run generate in process in the command test: the test exists to prove that the `pnpm catalog generate` and `pnpm catalog verify` scripts are wired and return the right exit status. Keeping the first generate as a real process keeps that proof.

## Repos

| Repo | Why it changes                                        | Merge order |
| ---- | ----------------------------------------------------- | ----------- |
| ui   | Catalog script tests and a shared test timeout helper | 1           |

## Steps

1. ui: add `scripts/catalog/test-timeouts.ts` with `catalogProcessBudgetMs` and `catalogProcessTimeoutMs`, and a unit test for the arithmetic in `scripts/catalog/test-timeouts.test.ts`. Covers R3.
2. ui: in `scripts/catalog/catalog-artifacts.test.ts`, change "exposes generate and verify pnpm commands with correct exit status" to save the shared artifact bytes after the first generate and restore them in `finally`; remove the last generate; use `catalogProcessTimeoutMs(3)`. Change "rejects stale artifacts before development can load or rewrite them" to restore the source and the shared artifact from saved bytes and remove the last generate; use `catalogProcessTimeoutMs(2)`. The two preflight tests use `catalogProcessTimeoutMs(1)`. Remove `catalogCommandTestTimeoutMs`. Covers R1, R2, R3, R4.
3. ui: in `scripts/catalog/catalog-cli.test.ts`, give the four entrypoint tests that start `pnpm exec esno` `catalogProcessTimeoutMs(1)`. Covers R3, R4.
4. ui: in `scripts/catalog/ui-authoring.test.ts`, give the three in-process tests that copy and generate the full catalog `catalogProcessTimeoutMs(1)`, and the cross-process round trip `catalogProcessTimeoutMs(4)` in place of `30_000`. Covers R3, R4.

## Tests

- R1.S1: the existing `toMatchObject({ stderr: '' })` assertion on the first `pnpm catalog verify` in `catalog-artifacts.test.ts` stays.
- R1.S2: the existing `{ code: 1 }` and "has generated output drift" assertions stay.
- R1.S3: after the change, run the file and then `git status --short src/lib/catalog` shows nothing; reading the test shows no `execFileAsync` in `finally`.
- R2.S1: the existing exit code, "is stale because registration sources changed" and unchanged-artifact assertions stay.
- R2.S2: same `git status` check after a run; the `finally` block writes the saved bytes only.
- R3.S1: `scripts/catalog/test-timeouts.test.ts` checks `catalogProcessTimeoutMs(3)` is 45 000 and the budget is at least 10 000. CI on the draft PR runs the full suite under load.
- R3.S2: run `pnpm test -- --run` in full on the worktree and then the three catalog files alone; none times out.
- R3.S3: one manual check: temporarily make the command test spawn `sleep` past its budget and see vitest report "Test timed out in 45000ms"; not committed.
- R4.S1: one manual check: temporarily make the drift edit a no-op and see the `{ code: 1 }` assertion fail; not committed.
- R4.S2: `git diff origin/main -- scripts/catalog | grep -E '\.(skip|todo)|retry'` prints nothing new.

## Risks

- The real repository's generated files can stay dirty if a test dies mid-way. Vitest does not stop a test body when the test times out, so a hung command would keep `finally` waiting. The two tests that write to the repository therefore run each `pnpm catalog` command with an `execFile` timeout of one process budget: a hung command is killed, its promise rejects, and `finally` writes the saved bytes back inside the test timeout. A killed vitest worker is out of reach, as before.
- A local `catalog.local/` overlay: the first generate refreshes its artifacts too, and the test does not restore them. That matches the current behavior, where the last generate leaves them fresh.
- 15 s for one process can still be too short on a much slower runner. The budget is one constant, so a later change is one line.
