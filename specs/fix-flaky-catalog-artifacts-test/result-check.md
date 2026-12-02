# The build beside the result

The result is a before-and-after table of processes and timeouts. This file compares each row with the code at the PR head (944c36973).

| Result says                                                                            | Build                                                                                                                    | Same? |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----- |
| Command test: 3 processes, 3 x budget, restore from saved bytes                        | `catalogProcessTimeoutMs(3)`; generate, verify, verify; `finally` writes `generatedArtifactContent` back                 | Yes   |
| Stale-artifact test: 2 processes, 2 x budget, restore from saved bytes                 | `catalogProcessTimeoutMs(2)`; generate, worker; `finally` writes the saved source and artifact back                      | Yes   |
| Preflight and unknown workspace tests: 1 x budget                                      | `catalogProcessTimeoutMs(1)`                                                                                             | Yes   |
| catalog-cli entrypoint tests (help, unknown, invalid args, invalid demote): 1 x budget | `catalogProcessTimeoutMs(1)` on all four                                                                                 | Yes   |
| ui-authoring in-process tests: 1 x budget                                              | `catalogProcessTimeoutMs(1)` on the three tests                                                                          | Yes   |
| ui-authoring round trip: 4 x budget                                                    | `catalogProcessTimeoutMs(4)` in place of `30_000`                                                                        | Yes   |
| One named budget with its reason in a comment                                          | `catalogProcessBudgetMs` in `scripts/catalog/test-timeouts.ts`, with the measured times                                  | Yes   |
| A broken command still fails                                                           | A manual check with the drift edit made a no-op: the test fails on `{ code: 1 }`                                         | Yes   |
| No skip, no retry, no vitest config change                                             | `git diff origin/main...HEAD -- scripts/catalog` adds no `.skip`, `.todo` or `retry`; `vitest.config.ts` does not change | Yes   |
| `git status` shows no change in `src/lib/catalog` after a run                          | Empty after a run of the four catalog test files (44 passed, 1 skipped)                                                  | Yes   |

## One addition that the result does not show

The two tests that write to the repository run each `pnpm catalog` command with a limit of one budget (15 s). If a command hangs, the helper stops it and fails with "pnpm catalog <command> did not exit within 15000 ms". The `finally` block then writes the saved bytes back before the test timeout. The helper uses an `AbortController`, so a stopped command fails with this message even when it exits 0 (the worker does). This makes the "a command that hangs still fails, with a clear message" part of the spec (R3.S3, R4) true. It changes no output that a user sees.

## Differences

None.
