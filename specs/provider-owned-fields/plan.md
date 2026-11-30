# Plan: Let each compute provider draw its own fields

This plan was written after the build. It describes the code of temporalio/ui#4083 (branch `rossnelson/provider-owned-fields`), so that the Check stage can review the PR against the spec.

## Approach

The compute provider registry, `COMPUTE_PROVIDERS` in `src/lib/components/workers/serverless-worker-form/compute-providers.ts`, already holds a provider's icon, labels, templates and wire name. Each entry gets a `fields` object with two components: `resource` and `access`. `compute-fields.svelte` reads the selected provider's entry with `computeProviderFromType` and renders its two components. The resource and access sections then have no provider check. The scaling section keeps its two checks.

All field components get the same props, `ComputeSectionProps` in `fields/types.ts`: the values, the errors, a `fieldId` function, an optional resource placeholder, the deploy regions, the selected provider, its templates and its Terraform module link. One shape lets the registry hold any provider's components in one slot.

A field cannot move into its own component while each value is a separate `bind:`. So the values go in as one object, `ComputeFieldValues` in `shared.ts`, and the errors as `ComputeFieldErrors`. Each caller already has such an object: a superforms store, or a per-region entry. In the high availability form, three replica fields come from the primary. The helper `fieldValuesWith` in `shared.ts` gives a values object that reads and writes the replica, except for the fields that it gets a getter and setter for.

The registry now imports the field components, and the components import from the folder. This made an import cycle. To break it, three values moved into their own modules: `terraform-modules.ts` (`TERRAFORM_MODULES`), `terraform-template.ts` (the Terraform interpolation) and `fields/setup-help-accordion.svelte` (the accordion styling).

### Exhaustive provider checks (added in Check)

The registry alone does not stop a half-implemented provider: eight places outside it fall back to Lambda or render nothing. This part ports commit `2ae6667b4` ("Fail the type check when a provider has no fields", on `origin/provider-render-matrix`) onto the registry. That commit was written against the old `compute-fields.svelte`, so its approach is ported, not cherry-picked. Each place that differs by provider becomes a `Record<ComputeProviderValue, …>` or a switch that ends in `unhandledProvider(provider: never)`. The provider is a required `ComputeProviderValue` with no `'lambda'` default. At the API boundary, `computeProviderFromType` is the only parser: an unknown `providerType` gives no provider, and the page shows an error alert in place of the form. The API types the provider as a string and the UI does not own it, so this boundary cannot be a type error.

## Repos

| Repo               | Why it changes                                               | Merge order |
| ------------------ | ------------------------------------------------------------ | ----------- |
| ui (temporalio/ui) | The serverless worker form and the compute provider registry | 1           |

## Steps

1. ui: Add `fields/types.ts` with `ComputeSectionProps`, and add `ComputeFieldValues`, `ComputeFieldErrors` and `fieldValuesWith` to `shared.ts`. Covers R1, R4.
2. ui: Move the provider fields out of `compute-fields.svelte` into `fields/lambda-resource.svelte`, `fields/agentcore-resource.svelte`, `fields/cloud-run-resource.svelte`, `fields/aws-role-access.svelte` and `fields/cloud-run-access.svelte`, with the same markup, labels and validation. Covers R2, R3.
3. ui: Add `fields: { resource, access }` to each entry of `COMPUTE_PROVIDERS`, with Lambda and AgentCore on `AwsRoleAccessFields`. Make `compute-fields.svelte` render the selected entry's components, and render no provider fields for a provider that the registry does not know. Covers R1, R3, R5.
4. ui: Move `TERRAFORM_MODULES`, the Terraform interpolation and the setup help accordion into `terraform-modules.ts`, `terraform-template.ts` and `fields/setup-help-accordion.svelte`, to break the import cycle. Covers R1.
5. ui: Change the callers to pass one `values` object: `serverless-worker-create-form.svelte`, `create-version-form.svelte`, `edit-version-form.svelte` and `compute-provider-per-region.svelte`. In the per-region form, use `fieldValuesWith` for the replica's function ARN, endpoint ARN and GCP project. Covers R2, R4.
6. ui: Update `compute-fields.test.ts` to mount `ComputeFields` with the new props. Covers R2, R3.

7. ui: Add `unhandledProvider` to `compute-providers.ts`. Make `validateProviderFields`, `buildComputeConfigFromForm` and `formValuesFromGroup` in `shared.ts`, `resourceRegion` and `accessValue` in `multi-region.ts`, and the access label in `failover-preview.svelte` exhaustive. `formValuesFromGroup` reads the provider from the group's `providerType`, then `provider.type`, with `computeProviderFromType`, and gives no provider for an unknown type. Covers R5, R6.
8. ui: Make `provider` a required `ComputeProviderValue` in `compute-fields.svelte`, `compute-provider-per-region.svelte` and the field components. Read the scaling kind from a new `scaling` member of each registry entry. Remove the provider checks around the setup help in `fields/aws-role-access.svelte` and `fields/cloud-run-access.svelte`, because the registry renders each component only for its own providers, and make the CloudFormation stack parameter a `Record` over every provider. Make the replica's derived fields exhaustive. Remove the `'lambda'` defaults in `compute-fields.svelte`, `compute-provider-per-region.svelte`, `edit-version-form.svelte` and `worker-deployment-version-edit.svelte`. Covers R1, R5, R6.
9. ui: Show `workers.provider-unknown` in an error `Alert` on `worker-deployment-version-edit.svelte` for a version with no known provider, and `workers.provider-none-available` on `serverless-worker-create.svelte` and `worker-deployment-version-create.svelte` when the Namespace offers no provider. Add both strings to `src/lib/i18n/locales/en/workers.ts`. Covers R6.
10. ui: Add `compute-provider-pages.svelte.test.ts`, which renders every value of `COMPUTE_PROVIDER_VALUES` in the create, create version, edit version and per-region forms, and a `formValuesFromGroup` test for an unknown and a missing provider type. Covers R6.

## Tests

- R1.S1: `compute-fields.test.ts`, "isolates Cloud Run guidance and templates from Lambda", renders Cloud Run's fields. Check: in the browser, select Cloud Run in the create form and see the project, region, worker pool and service account fields.
- R2.S1: The serverless worker form tests in `serverless-worker-form/` pass. Check: in the browser, submit the Lambda create form and compare the request with `main`.
- R2.S2: Check: in the browser, submit the AgentCore form with an empty endpoint ARN, and compare the message with `main`.
- R3.S1: `compute-fields.test.ts`, "offers the IAM setup helper, as Lambda does" and "ships Terraform that points at the AgentCore module", and "reuses the Lambda Access fields, since both assume an IAM role".
- R4.S1: No test in the PR. Check: a unit test in `shared.test.ts` for `fieldValuesWith`, which writes through a setter and leaves the other object unchanged; and in the browser, edit a replica's function ARN in the high availability form.
- R4.S2: Check: in the browser, change the primary's function ARN with an unedited replica, and see the regional ARN in the replica.
- R5.S1: Check: add a value to `COMPUTE_PROVIDER_VALUES` with no entry, run `pnpm check`, and see the error on `COMPUTE_PROVIDERS`.

- R5.S2: Check: add `'modal'` and a registry entry with fields, run `pnpm check`, and see an error for each place with no Modal case.
- R6.S1: `shared.test.ts`, `formValuesFromGroup` gives no provider for an unknown type; and in the browser, the edit page of a mocked `acme-compute` version shows the alert and no form.
- R6.S2: Check: in the browser, a Namespace with no provider shows the alert on the create page and the create version page.
- R6.S3: `compute-provider-pages.svelte.test.ts`.

## Risks

- The import cycle can come back if a field component imports from `compute-providers.ts`. It shows as `Cannot read properties of undefined (reading 'lambda')`. The Check stage looks for such an import.
- `fieldValuesWith` must keep reactivity in Svelte 5: a getter that reads `$derived` state, and writes that land on the replica's `$state`. The Check stage tests a replica edit in the browser.
- The 130 `bind:` lines became 37. A caller that lost a binding would drop a value from the request. The Check stage compares the submitted values with `main` for each provider.
- `fieldValuesWith` and the unknown-provider path have no unit test. The Check stage adds them or records them as findings.
- A saved group with no `providerType` used to read as Lambda. `formValuesFromGroup` now reads `group.providerType`, then `group.provider.type`, as `2ae6667b4` does, and gives no provider when both are missing or unknown. The edit page then shows the alert. The UAT check confirms that a Lambda, AgentCore and Cloud Run version saved by this UI still opens.
