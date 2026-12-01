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
> pnpm -r --filter @temporalio/io --filter @temporalio/ui check

packages/io  check$ svelte-check --tsconfig ./tsconfig.json --tsgo --incremental
packages/io  check: svelte-check found 0 errors and 0 warnings
apps/ui      check$ svelte-check --tsconfig ./tsconfig.json --tsgo --incremental
apps/ui      check: svelte-check found 0 errors and 65 warnings
```

The exact commands depend on the fix that works. The transcript shows the shape: one check for each package, both with `--tsgo`, both with 0 errors.

## 3. A type error in Io still fails

A test edit gives `BadgeStatus` a wrong prop type. The check of the app fails at the Io file, not at the `*.svelte` shim:

```text
$ pnpm check
packages/io/src/badge-status/badge-status.svelte:12:5
Error: Type 'number' is not assignable to type 'BadgeStatusValue'.
svelte-check found 1 error
```

The test edit is not committed.

## 4. The time of the check

`spike-results.md` gets a new table:

| Check                                  | Median of 3 runs |
| -------------------------------------- | ---------------- |
| `main` at `051de464a`, `pnpm check`    | (measured)       |
| spike at the fix commit, `pnpm check`  | (measured)       |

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
