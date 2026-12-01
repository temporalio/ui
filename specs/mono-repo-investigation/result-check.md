# The build beside the result: Solve S1: type-check Io across packages with `svelte-check --tsgo`

Checked at spike `a44b8523a` and PR #4225 `468178f6f` on 2026-12-01.

## Scenes

### 1. Before: the spike branch at `ccd8f4f69`

`pnpm check` fails with 27 errors, among them `Module '"*.svelte"' has no exported member 'BadgeStatusValue'`.

```text
$ VITE_TEMPORAL_UI_BUILD_TARGET=local svelte-check --tsconfig ./tsconfig.json --tsgo --incremental
ERROR "../../packages/io/src/badge-status/index.ts" 8:3 "Module '\"*.svelte\"' has no exported member 'BadgeStatusValue'. ..."
ERROR "src/lib/catalog/browser/session-presentation.ts" 1:15 "Module '\"*.svelte\"' has no exported member 'BadgeStatusValue'. ..."
...
COMPLETED 717 FILES 27 ERRORS 67 WARNINGS 30 FILES_WITH_PROBLEMS
```

SAME

### 2. After: the spike branch at the fix commit

The result showed one check for each package, both with `--tsgo --incremental`, both with 0 errors, and said that the exact commands depend on the fix.

```text
$ pnpm install && pnpm check            # after a fresh install with pnpm 12.23.0
$ pnpm -r check
packages/io  $ svelte-check --tsconfig ./tsconfig.json --tsgo-experimental-api
             COMPLETED 258 FILES 0 ERRORS 0 WARNINGS 0 FILES_WITH_PROBLEMS
apps/ui      $ VITE_TEMPORAL_UI_BUILD_TARGET=local svelte-check --tsconfig ./tsconfig.json --tsgo-experimental-api
             COMPLETED 1156 FILES 0 ERRORS 67 WARNINGS 16 FILES_WITH_PROBLEMS
```

DIFFERENT

### 3. A type error in Io still fails

The result showed the app check failing at the Io file, with one error.

```text
ERROR "node_modules/@temporalio/io/src/badge-status/badge-status.svelte" 123:9 "Type 'string' is not assignable to type 'number'."
ERROR "../../packages/io/src/badge-status/badge-status.svelte" 123:9 "Type 'string' is not assignable to type 'number'."
ERROR "src/lib/catalog/browser/catalog-latest-run.svelte" 32:20 "Type 'string' is not assignable to type 'number'. ..."
...
COMPLETED 1167 FILES 14 ERRORS 67 WARNINGS
```

DIFFERENT

### 4. The time of the check

The result showed a table with the median of three runs for `main` and the spike.

```text
main 051de464a, --tsgo --incremental, warm cache   2.0 s
main 051de464a, cache removed each run             7.6 s
main 051de464a, svelte-check 4.7.8 experimental    8.7 s
spike a44b8523a, root pnpm check (Io, then app)   12.1 s
spike a44b8523a, apps/ui only                      11.0 s
spike a44b8523a, packages/io only                   3.1 s
```

SAME

### 5. What a reader of PR #4225 sees

The result listed the changes to `spike-results.md`, `risks-and-open-questions.md`, `migration-plan.md`, `meeting-summary.md` and the passing citation check.

```text
$ node specs/monorepo-workspace-design-for-temporalio/design/verify-citations.mjs
10 documents, 175 citations checked, 0 host:port tokens skipped, 0 failures
```

- `spike-results.md`: check 1 is "Pass with the S1 fix", with a new section "S1. The cause and the fix".
- `risks-and-open-questions.md`: S1 is "(closed)", with the fix, its cost and the fallback.
- `migration-plan.md`: step 1.3 names the new mode, 4 to 5 days. Stage 1 is 17 to 20 days.
- `meeting-summary.md`: S1 is under "Fixed", and the cons name the slower check. 67 lines.
- Also changed: `target-layout.md` (catalog and Io devDependencies), `config-strategy.md`, `decisions.md`, `README.md`, and the "Spike" part of the PR body.

SAME

## Differences

- 2. After: the build uses `--tsgo-experimental-api` with no `--incremental`, not `--tsgo --incremental`; the check takes about 12 s, not 2 s with a warm cache. The user kept the build; the result changed.
- 3. A type error in Io still fails: 14 errors, and each Io error shows twice under two paths, not 1 error. The user kept the build; the result changed.
