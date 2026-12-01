# The result

The change is to a check and to documents, so the result is a transcript before and after, then the change that a reader of PR #4225 sees.

## 1. Before: the spike branch at `ccd8f4f69`

```text
$ pnpm check
> svelte-check --tsconfig ./tsconfig.json --tsgo --incremental

../../packages/io/src/badge-status/index.ts:1:10
Error: Module '"*.svelte"' has no exported member 'BadgeStatusValue'.
...
svelte-check found 27 errors and 65 warnings in 14 files
 ELIFECYCLE  Command failed with exit code 1.
```

## 2. After: the spike branch at the fix commit

```text
$ pnpm install && pnpm check
> pnpm -r check

packages/io  check$ svelte-check --tsconfig ./tsconfig.json --tsgo-experimental-api
packages/io  check: svelte-check found 0 errors and 0 warnings
apps/ui      check$ svelte-check --tsconfig ./tsconfig.json --tsgo-experimental-api
apps/ui      check: svelte-check found 0 errors and 67 warnings
```

One check for each package, Io first, both with the experimental `tsgo` API mode of `svelte-check` 4.7.8, both with 0 errors. The mode cannot use `--incremental` (decision below).

## 3. A type error in Io still fails

A test edit gives `BadgeStatus` a wrong prop type. The check of the app fails at the Io file, not at the `*.svelte` shim. Each Io error shows twice, under the workspace link and under `packages/io` (decision below):

```text
$ pnpm check
node_modules/@temporalio/io/src/badge-status/badge-status.svelte:123:9
../../packages/io/src/badge-status/badge-status.svelte:123:9
Error: Type 'string' is not assignable to type 'number'.
src/lib/catalog/browser/catalog-latest-run.svelte:32:20
Error: Type 'string' is not assignable to type 'number'.
svelte-check found 14 errors
```

The test edit is not committed.

## 4. The time of the check

`spike-results.md` gets a new table:

| Check                                 | Median of 3 runs |
| ------------------------------------- | ---------------- |
| `main` at `051de464a`, `pnpm check`   | (measured)       |
| spike at the fix commit, `pnpm check` | (measured)       |

## 5. What a reader of PR #4225 sees

- `spike-results.md`: check 1 changes from **Partial** to **Pass** (or keeps **Partial** with the fallback). A new section "S1: the cause and the fix" gives the `svelte-check` source that skips files outside the workspace, each fix that the spike tried, and its result.
- `risks-and-open-questions.md`: S1 is closed with the fix and the commit, or it names the fallback and its cost.
- `migration-plan.md`: step 1.3 lists the fix as a task, with its estimate. The Stage 1 total changes if the estimate changes.
- `meeting-summary.md`: the "Partial" line and the cons of Stage 1 no longer name S1 as open, if the fix works. It stays one page.
- `verify-citations.mjs` passes.

## What does not change

- `main`: no file changes.
- The five votes and their recommendations.
- The open items S2, S3 and S4.
- The spike branch stays disposable, with its banner and no PR.

## Decisions

### Where do the new commits go?

- Options: doc changes on the branch of PR #4225, spike changes on `spike/workspace-design`; a new PR stacked on #4225.
- Recommended: doc changes on the branch of PR #4225, spike changes on `spike/workspace-design`, because the description says to continue on that PR.
- Answer: doc changes on the branch of PR #4225, spike changes on `spike/workspace-design` (from the description: "continue on this PR").

### If no fix keeps `--tsgo` and still catches errors in Io, which fallback goes into the design?

- Options: check each package on its own, and the app reads the Io types that `svelte-package` generates; drop `--tsgo` for the app check only; keep S1 open and record only the evidence.
- Recommended: check each package on its own, and the app reads the Io types that `svelte-package` generates, because it keeps `--tsgo` fast for both packages and matches how `cloud-ui` will consume Io.
- Answer: check each package on its own, and the app reads the Io types that `svelte-package` generates.

### The fix uses `--tsgo-experimental-api`, not `--tsgo --incremental`, and the check takes about 12 s instead of 2 s with a warm cache. Keep it?

- Options: keep `--tsgo-experimental-api`; switch to the fallback (one check for each package, the app reads the Io declarations from `dist`, keeps `--tsgo --incremental`).
- Recommended: keep `--tsgo-experimental-api`, because it is tested with 0 errors and still catches Io errors, while the fallback is untested and makes Io build before every check.
- Answer: keep `--tsgo-experimental-api`.

### The app check reports each Io error twice, under two paths. Keep it?

- Options: keep it and record it in the documents; investigate a fix for the double load first.
- Recommended: keep it and record it in the documents, because the errors are still correct and the investigation belongs to step 1.3.
- Answer: keep it and record it in the documents.
