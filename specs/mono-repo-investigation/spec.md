# Solve S1: type-check Io across packages with `svelte-check --tsgo`

PR #4225 (the monorepo workspace design) leaves one large risk open: S1. On the spike branch `spike/workspace-design`, `pnpm check` (`svelte-check --tsgo`) gives 27 errors after Io moves to `packages/io`, for example `Module '"*.svelte"' has no exported member 'BadgeStatusValue'`. Without `--tsgo` the same check gives 0 errors. This work finds a fix on the spike branch, proves it, and updates the design documents in PR #4225, so that the go/no-go meeting sees S1 closed or sees a measured fallback.

## Background

`svelte-check --tsgo` writes the TypeScript form of each `.svelte` file to disk and gives these files to `tsgo`. It does this only for the files in its workspace (the folder of its tsconfig). It does not rewrite an import that points out of the workspace. So when `apps/ui` imports `packages/io/src/**/*.svelte`, `tsgo` sees only the ambient `*.svelte` module, which has no named exports. Possible fixes include: a workspace that holds both packages, a check for each package where the app reads the declaration files of Io, TypeScript project references, a newer `svelte-check`, or the experimental `tsgo` API mode.

## Scope

### In scope
- Find why `svelte-check --tsgo` fails for the Io files that the app imports, with evidence from the `svelte-check` source or its output.
- Try the possible fixes on the spike branch, and record the result of each one.
- Commit the fix, or the best fallback, on `spike/workspace-design`.
- Measure the time of `pnpm check` on `main` and on the spike branch with the fix.
- Update the design documents in PR #4225: `spike-results.md`, `risks-and-open-questions.md`, `migration-plan.md` (step 1.3), `meeting-summary.md` and `README.md` (the claims ledger).

### Out of scope
- A change to `main`. Nothing from the spike reaches `main`.
- The other open items: S2 (Io Chromatic), S3 (`pnpm peers check`) and S4 (the two tests that fail only in the full run).
- The catalog and dev-tools packages (steps 1.4 and 1.5).
- A change to the five votes of the meeting summary, other than the S1 lines.

## Requirements

### R1 The app type check passes with `--tsgo` across packages
On the spike branch, `pnpm check` uses `svelte-check --tsgo` and reports 0 errors while `apps/ui` imports Io from `packages/io`.

#### R1.S1 The check of the app passes
- Given the spike branch at the fix commit, with a fresh `pnpm install`
- When a person runs `pnpm check` at the repo root
- Then the output has `0 errors`
- And the command still passes `--tsgo` to `svelte-check`

#### R1.S2 A type error in an Io component still fails the check
- Given the spike branch at the fix commit
- And a deliberate type error in the props of `packages/io/src/badge-status/badge-status.svelte`, where the app uses that component
- When a person runs `pnpm check`
- Then the check fails and names the file and the error
- And the error does not come from the `*.svelte` ambient module

#### R1.S3 A named type export of an Io `.svelte` file resolves in the app
- Given an app file that imports `BadgeStatusValue` from Io
- When `pnpm check` runs
- Then there is no `has no exported member` error

### R2 Io has its own type check
`packages/io` can be type-checked on its own, with `--tsgo`, from its own folder.

#### R2.S1 The Io check passes
- Given the spike branch at the fix commit
- When a person runs the check script of `@temporalio/io`
- Then the output has `0 errors`

### R3 The cost of the check is measured
The design documents give the time of the type check before and after the move, so the team can compare.

#### R3.S1 Times are recorded
- Given `main` at `051de464a` and the spike branch at the fix commit
- When each check runs three times on the same machine, after one warm-up run
- Then `spike-results.md` gives the median time for each, with the command and the machine

### R4 The design documents in PR #4225 show the new state
The documents that name S1 tell the result, with citations that `verify-citations.mjs` accepts.

#### R4.S1 The spike results change
- Given the fix commit on the spike branch
- When a reader opens `spike-results.md`
- Then check 1 shows the new result, the cause, each fix that the spike tried with its outcome, and the commit
- And "Verified at commit" names the new spike commit

#### R4.S2 The risks, the migration plan and the summary agree
- Given the new result of check 1
- When a reader opens `risks-and-open-questions.md`, `migration-plan.md` and `meeting-summary.md`
- Then S1 is closed with the fix, or it names the fallback and its cost
- And the estimate of step 1.3 matches the work that the fix leaves
- And the meeting summary stays one page

#### R4.S3 The citations pass
- Given the updated documents
- When a person runs `node specs/monorepo-workspace-design-for-temporalio/design/verify-citations.mjs`
- Then it reports no broken citation

### R5 A fallback when no fix keeps `--tsgo`
If no tried fix gives 0 errors with `--tsgo` and still reports errors in Io files, the spike commits the best fallback, and the documents say so.

#### R5.S1 No full fix
- Given every tried fix fails R1.S1 or R1.S2
- When the work ends
- Then the spike branch has the fallback that the decision in `result.md` names
- And `risks-and-open-questions.md` keeps S1 open, with each tried fix, its result and the evidence

## Edge cases
- A fix that removes Io from the app check (for example an `exclude`) passes R1.S1 but fails R1.S2. It does not count as a fix.
- A fix that needs a built `packages/io/dist` before the app check must say so, and CI must build Io first. The documents name this order.
- A newer `svelte-check` or `@typescript/native-preview` that fixes S1 is a valid fix. The documents then name the version, and the step that bumps it.
- The spike branch stays disposable: its README banner stays, and it gets no PR.
- The `.svelte-kit` folder of each package holds generated files. They must not be committed.
