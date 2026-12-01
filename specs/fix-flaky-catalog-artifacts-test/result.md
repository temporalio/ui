# The result

This change is to tests only. The catalog commands and the app do not change. The result is before and after: the processes each test starts, and its timeout.

## Before and after

```text
Test                                                         Before                      After
-----------------------------------------------------------  --------------------------  --------------------------
catalog-artifacts: exposes generate and verify pnpm commands 4 processes, 30 s           3 processes, 3 x budget
  (generate, verify, verify, generate to restore)            restore by a process        restore from saved bytes
catalog-artifacts: rejects stale artifacts                   3 processes, 30 s           2 processes, 2 x budget
  (generate, worker, generate to restore)                    restore by a process        restore from saved bytes
catalog-artifacts: preflight failure / unknown workspace     1 process each, 30 s        1 process each, 1 x budget
catalog-cli: help / unknown / invalid args / invalid demote  1 process each, 5 s         1 process each, 1 x budget
ui-authoring: in-process copy + generate + verify tests      copy + Prettier, 5 s        copy + Prettier, 1 x budget
ui-authoring: scaffold, promote, demote across processes     4 processes, 30 s           4 processes, 4 x budget
```

The budget for one process is a single named constant in a shared test helper, with a comment that gives the reason: one cold `pnpm` + esno start that loads the catalog modules and Prettier takes about 1.6 to 3.3 s on an idle Mac, and CI under full-suite load is several times slower.

## A run in CI

```text
$ pnpm test -- --run
 ✓ scripts/catalog/catalog-artifacts.test.ts (24 tests | 1 skipped)
 ✓ scripts/catalog/catalog-cli.test.ts
 ✓ scripts/catalog/ui-authoring.test.ts
 ...
 Test Files  passed
```

A broken command still fails. If `pnpm catalog verify` exits 0 on a drifted artifact:

```text
 FAIL  scripts/catalog/catalog-artifacts.test.ts > catalog artifacts > exposes generate and verify pnpm commands with correct exit status
AssertionError: expected undefined to match object { code: 1 }
```

## What does not change

- The `pnpm catalog` commands, their output and their exit codes.
- The assertions of each test: the same exit codes and the same messages.
- No test is skipped or retried.
- The package consumer test and the vitest configuration.
- After a run, `git status` shows no change in `src/lib/catalog`.

## Decisions

No decision.
