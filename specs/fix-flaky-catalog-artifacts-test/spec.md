# Fix the flaky catalog artifacts test

The unit test "catalog artifacts > exposes generate and verify pnpm commands with correct exit status" in `scripts/catalog/catalog-artifacts.test.ts` sometimes times out in CI at its 30000 ms timeout. It is not tied to any one change.

Evidence:

- temporalio/ui#4079, run 46729432820, job 142936388174 (2026-12-01): 1 failed, 4,552 passed. The only failure was this timeout.
- Run 46475156196 on chore/consolidate-dependabot-bumps-codefreeze (2026-11-30): the same test timed out.
- Locally the file passes (23 passed, 1 skipped). On 2026-11-30, two other catalog script tests (`scripts/catalog/catalog-cli.test.ts` and `scripts/catalog/ui-authoring.test.ts`) also timed out at 5000 ms in a local full run under load, and passed alone.

Why it is slow: each `pnpm catalog ...` call starts a new pnpm process, which starts esno, which compiles and loads the catalog module graph and Prettier before it does any work. On an idle Mac one call takes 1.6 s (verify) to 3.3 s (a cold generate). The flaky test makes four calls in sequence (generate, verify, verify, generate). The last generate only puts the shared artifact back. Under the load of a full CI run (4,500+ tests on all workers), four cold starts can pass 30 s. The sibling tests have the same pattern: "rejects stale artifacts" makes three calls in 30 s, and the `catalog-cli` entrypoint tests make one call each in the default 5000 ms. The `ui-authoring` tests copy the full catalog and format it with Prettier in process, in the default 5000 ms.

The result: the catalog script tests start fewer processes, put repository files back without a process, and have timeouts that match the number of processes they start. A real failure (a wrong exit status, a wrong message, a command that hangs) still fails the test, with a clear message.

## Scope

### In scope

- The four process-spawning tests at the end of `scripts/catalog/catalog-artifacts.test.ts`.
- The entrypoint tests in `scripts/catalog/catalog-cli.test.ts` that start `pnpm exec esno`.
- The tests in `scripts/catalog/ui-authoring.test.ts` that copy the catalog or start the CLI.
- One shared rule for the timeout of a catalog test that starts processes, with its reason in the code.

### Out of scope

- The speed of `pnpm catalog` itself (esno start-up, Prettier load).
- The catalog CLI behavior, its output and its exit codes.
- The package consumer test (`CATALOG_PACKAGE_TEST=1`), which is skipped in CI and already has 120 s.
- The vitest pool, worker count or global timeouts for the full suite.
- Other flaky tests outside `scripts/catalog`.

## Requirements

### R1 The command test starts only the processes it proves

The test of the `pnpm catalog generate` and `pnpm catalog verify` commands starts a process only for a command whose wiring or exit status it checks. It puts the shared artifact back from the bytes it saved, not with another `pnpm catalog generate`.

#### R1.S1 Verify passes on fresh artifacts

- Given the shared artifact `src/lib/catalog/browser/catalog.generated.json` is fresh after `pnpm catalog generate`
- When the test runs `pnpm catalog verify`
- Then the command exits with status 0 and writes nothing to stderr

#### R1.S2 Verify fails on drift

- Given the test adds a manually edited descriptor to the shared artifact
- When the test runs `pnpm catalog verify`
- Then the command exits with status 1
- And its output contains "has generated output drift"

#### R1.S3 The artifact comes back without a process

- Given the test changed the shared artifact
- When the test ends, passed or failed
- Then the shared artifact has the same bytes as after the first generate
- And the test started no process to put it back

### R2 The stale-artifact test restores files without a process

The test "rejects stale artifacts before development can load or rewrite them" puts the example source and the shared artifact back from saved bytes, not with `pnpm catalog generate`.

#### R2.S1 Worker refuses stale artifacts

- Given the test appends a line to `src/lib/catalog/worker/examples/hello/example.ts` after a generate
- When the test runs `pnpm catalog worker` with no Temporal address
- Then the command exits with status 1 and reports the stale artifact, as before

#### R2.S2 Files come back from saved bytes

- Given the test changed the example source
- When the test ends, passed or failed
- Then the example source and the shared artifact have their bytes from before the change
- And `git status` shows no change to them

### R3 Timeouts match the processes a test starts

Each catalog script test that starts `pnpm` processes, or copies and formats the full catalog, has a timeout from one shared rule: a fixed budget for each process it starts. The code says why the budget is that size. A test that does neither keeps the vitest default.

#### R3.S1 Command test under CI load

- Given a CI runner under full-suite load where one cold `pnpm catalog` call takes up to 10 s
- When the command test runs its processes
- Then it finishes inside its timeout

#### R3.S2 Entrypoint tests under load

- Given a full local `pnpm test -- --run` under load
- When the `catalog-cli` entrypoint tests and the `ui-authoring` copy tests run
- Then none of them times out at 5000 ms

#### R3.S3 A hung command still fails

- Given a `pnpm catalog` call that does not exit
- When its budget runs out
- Then the test fails with a timeout that names the test, not a pass

### R4 Real failures stay visible

The change does not skip, retry or loosen an assertion. Each test checks the same exit codes and messages as before.

#### R4.S1 A wrong exit status fails

- Given `pnpm catalog verify` exits with status 0 on a drifted artifact
- When the command test runs
- Then the test fails on its exit-status assertion

#### R4.S2 No retry hides a flake

- Given the changed test files
- When a reviewer reads them
- Then no test uses `retry`, `skip` or `todo` that it did not use before

## Edge cases

- A developer has a local catalog overlay (`catalog.local/`). The first `pnpm catalog generate` still makes all artifacts fresh, so verify passes; the test saves and restores only the shared artifact it edits.
- The test fails between the edit and the restore. The `finally` block writes the saved bytes back, so the repository is not left dirty.
- Two catalog test files run at the same time in different workers. Only `catalog-artifacts.test.ts` writes to the real repository; the others use isolated copies, so the `.catalog.lock` in the repository is not shared.
