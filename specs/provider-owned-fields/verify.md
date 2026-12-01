# Check: Let each compute provider draw its own fields

Checked at 80d7e7f6c (temporalio/ui#4083, `rossnelson/provider-owned-fields`) on 2026-12-01. The scenarios were proven at 1c1d22194; 80d7e7f6c changes comments only, and the checks below ran on it.

## Checks

- ui: build (`pnpm check`) PASS (0 errors), tests PASS (332 files, 4,510 tests, no unhandled errors), lint PASS (0 errors)
- Self review: round 1 (standard, with UAT) at 28341172f, round 2 (standard, with UAT) at a3ebae30f, round 3 (backoff, correctness) at 1c1d22194. Round 2's three findings are fixed in 1c1d22194; round 3 found no issues. 80d7e7f6c removes and trims comments only, so the backoff review did not run another round.

## Scenarios

- R1.S1 PASS: `compute-provider-pages.svelte.test.ts` "create Deployment shows only 'cloud-run'" (each Namespace shape). Screenshot from the round 2 walk at a3ebae30f: design/result/r1-s1-create-cloud-run.png (project, region, worker pool, service account).
- R2.S1 PASS: the round 2 UAT walk at a3ebae30f submitted the create, create version and edit version forms for Lambda, AgentCore and Cloud Run; the requests are byte-identical to origin/main. 1c1d22194 changes only how a saved group is read and the edit page's provider check, not the create path.
- R2.S2 PASS: design/result/r2-s2-agentcore-validation.png shows "Agent Runtime Endpoint ARN is required" under the field, pixel-identical to origin/main in the round 2 walk.
- R3.S1 PASS: `compute-fields.test.ts` "reuses the Lambda Access fields, since both assume an IAM role", "offers the IAM setup helper, as Lambda does" and "ships Terraform that points at the AgentCore module"; design/result/r3-s1-agentcore-terraform.png shows the AgentCore module source. The round 2 walk downloaded the CloudFormation file as `temporal-agentcore-role.yaml`.
- R4.S1 PASS: at 1c1d22194, a temporary test mounted the per-region form (Lambda primary in us-east-1, replica on in us-west-2), typed `…:function:replica-custom` into the replica ARN, and read what the form saves: `{"aws-us-east-1":"arn:aws:lambda:us-east-1:123456789012:function:primary-fn","aws-us-west-2":"arn:aws:lambda:us-west-2:123456789012:function:replica-custom"}`. The test was deleted after the run.
- R4.S2 PASS: the same temporary test, replica not edited: before, the replica saved `arn:aws:lambda:us-west-2:123456789012:function:primary-fn`; after the primary changed to `…:function:renamed`, the replica saved `arn:aws:lambda:us-west-2:123456789012:function:renamed`.
- R5.S1 PASS: at 1c1d22194, `'modal'` added to `COMPUTE_PROVIDER_VALUES` with no entry: `pnpm check` fails with "Property 'modal' is missing" on `COMPUTE_PROVIDERS` (compute-providers.ts:120) and on the default template map (compute-providers.ts:187). File restored.
- R5.S2 PASS: at 1c1d22194, `'modal'` added with a full registry entry (fields and scaling): `pnpm check` fails with 20 errors that name validation and the saved config (`unhandledProvider`, shared.ts:141 and :378), reading a saved group (shared.ts:624), the release stage, the default templates, the preview labels, the resource region and access value, the replica's override and suggestion, the CloudFormation stack parameter and the render test. File restored.
- R6.S1 PASS: `shared.test.ts` "reads a provider type this UI does not know as no provider" and the `savedComputeProvider` tests; `compute-provider-pages.svelte.test.ts` "edit Version says so when the saved provider is unknown" and "edit Version says so when the saved provider of one region is unknown" (fails without 1c1d22194, passes with it). Screenshot: design/result/scene-7-edit-unknown-provider.png.
- R6.S2 PASS: `compute-provider-pages.svelte.test.ts` "create Deployment says so when no provider is offered"; the round 2 walk showed the alert on the create page and the create version page. Screenshot: design/result/scene-7-create-no-provider.png.
- R6.S3 PASS: `compute-provider-pages.svelte.test.ts`, 51 tests over every value of `COMPUTE_PROVIDER_VALUES`, every Namespace shape, and the create, create version and edit version pages and the Deployments row. The saved values are checked for Namespaces without regions only: with regions, jsdom renders the inputs empty, on origin/main too. A real browser shows the saved values on the PR and on origin/main (round 2 walk: pr-edit-multi-lambda-both.png, pr-edit-single-cloud-run-default.png).
