# Plan: Solve S1: type-check Io across packages with `svelte-check --tsgo`

## Approach

The cause is in `svelte-check` 4.7.1. With `--tsgo`, it writes the TypeScript form of each `.svelte` file to disk, but only for the files of its workspace. `emitSvelteFiles` in `node_modules/svelte-check/dist/src/index.js` scans only the workspace for `.svelte` files, so it writes no TypeScript copy of an Io `.svelte` file. So `apps/ui` sees each `packages/io/src/**/*.svelte` import only through the ambient `*.svelte` module, which has no named exports. The `exports` map of `packages/io/package.json` points `types` at `./src/*.svelte` and `./src/*/index.ts`, so the app reads Io source, not declarations.

The work is an investigation, so the plan tries the fixes in order of how little they change, and stops at the first one that passes both R1.S1 (0 errors) and R1.S2 (a type error in Io still fails the app check):

1. **One workspace for both packages.** Run the app check with `--workspace ../..` (the repo root) and add `../../packages/io/src/**/*.svelte` to the `include` of `apps/ui/tsconfig.json`, so that `svelte-check` emits the Io files too.
2. **A newer `svelte-check`.** Compare 4.7.1 with the newest release on npm, and read its changelog for `--tsgo` and external imports.
3. **`--tsgo-experimental-api`.** This mode gives `tsgo` the Svelte files through its API, not from disk. It cannot run with `--incremental`.
4. **The fallback that the user chose: one check for each package.** `packages/io` gets its own `svelte-check --tsgo`. `svelte-package` writes `.svelte.d.ts` declarations to `packages/io/dist`, and the `types` condition of the Io `exports` points at them. The root `check` runs `pnpm -r check`, which runs Io first because the app depends on it, after `pnpm --filter @temporalio/io package`.

A fix that passes only by not checking Io files (an `exclude`, a `skipLibCheck` on source) does not count.

**Where the work goes** (decision in `result.md`): the spike changes are commits on `spike/workspace-design`, in a second worktree in the scratch folder. The document changes are commits on `spec/monorepo-workspace-design-for-temporalio`, the branch of PR #4225, in a third worktree in the scratch folder. The spec branch `spec/mono-repo-investigation` keeps only the spec documents. PR #4225 is recorded with `studio pr set 4225`. The spike branch gets no PR. Both pushes go through `git push` with no force, because `studio push` pushes only the spec branch.

**The install.** The spike uses pnpm 12.23.0 (`packageManager` in the root `package.json`). Each install uses `npx -y pnpm@12.23.0 install`, as in spike check B.

## Repos

| Repo                 | Why it changes                                                                                               | Merge order |
| -------------------- | ------------------------------------------------------------------------------------------------------------ | ----------- |
| ui (`temporalio/ui`) | Spike fix on `spike/workspace-design`; design documents on the branch of PR #4225. Nothing merges to `main`. | 1           |

## Steps

1. ui, spike branch: make the worktree at `ccd8f4f69`, install with pnpm 12.23.0, run `pnpm check`, and save the output with the 27 errors. Confirm the cause with the `svelte-check` source and the files in `apps/ui/.svelte-kit`. Covers R1, R5.
2. ui, spike branch: try fixes 1 to 3 from the Approach. For each one, record the command, the error count, and the result of the R1.S2 test edit. Covers R1, R5.
3. ui, spike branch: commit the first fix that passes, or fix 4 (the fallback). Give `packages/io` a check script with `--tsgo`, and make the root `check` run both packages in order. Push `spike/workspace-design`. Covers R1, R2, R5.
4. ui, `main` at `051de464a` and the spike at the fix commit: time `pnpm check`, one warm-up run and three measured runs each, and record the median, the commands and the machine. Covers R3.
5. ui, branch of PR #4225: update `spike-results.md` (check 1, a new section for S1, the times, "Verified at commit"), `risks-and-open-questions.md` (S1), `migration-plan.md` (step 1.3 and the Stage 1 total), `meeting-summary.md` (the "Partial" line, the cons, the effort) and the claims ledger in `README.md`. Run `verify-citations.mjs`. Push the branch. Covers R4, R5.

## Tests

- R1.S1: `pnpm check` at the root of the spike worktree, after a fresh `npx -y pnpm@12.23.0 install`, prints `0 errors`; the app `check` script still has `--tsgo`.
- R1.S2: a test edit gives a wrong type to a prop of `packages/io/src/badge-status/badge-status.svelte` that the app uses; `pnpm check` fails at that file. The edit is reverted, not committed.
- R1.S3: `pnpm check` output has no `has no exported member` line; `apps/ui` imports `BadgeStatusValue` through `$lib/io/badge-status`.
- R2.S1: `pnpm --filter @temporalio/io check` prints `0 errors`.
- R3.S1: `spike-results.md` has the table with the median of three runs for `main` and for the spike, the command and the machine.
- R4.S1: `spike-results.md` check 1 shows the new result, the cause, each tried fix and the commit; "Verified at commit" names the spike fix commit.
- R4.S2: S1 in `risks-and-open-questions.md`, step 1.3 in `migration-plan.md` and the S1 lines in `meeting-summary.md` agree; `meeting-summary.md` stays one page (about 66 lines).
- R4.S3: `node specs/monorepo-workspace-design-for-temporalio/design/verify-citations.mjs` reports no broken citation.
- R5.S1: if fixes 1 to 3 all fail, the spike has fix 4, and S1 in `risks-and-open-questions.md` stays open with each tried fix, its result and its evidence.

## Risks

- The pnpm 12 install can fail on this machine (network, integrity). The plan uses the lockfile of the spike; if the install fails twice, the work stops and asks.
- Fix 4 needs `packages/io/dist` before the app check. A fresh clone without a built Io gives the same errors again. The plan makes the root `check` build Io first, and the documents name this order for CI.
- `svelte-package` may not emit a declaration for a named type export from a `<script module>` block. Step 3 checks `BadgeStatusValue` in `dist` before it commits.
- The spike branch is shared. The pushes do not force, so a newer commit on origin stops the push and the work rebases.
