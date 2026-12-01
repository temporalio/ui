# The result

[Open the mockup](design/mockup.html)

For Lambda, AgentCore and Cloud Run, the form's users see no change. Two rare states change: a stored version of an unknown provider type, and a Namespace with no provider. The developer who adds or changes a compute provider sees the main change. Before and after:

## 1. A provider's entry names its fields

Before: `compute-fields.svelte` (662 lines) checked the provider in ten places, for example `{#if provider === 'cloud-run'}` around the GCP project field.

After: the registry entry in `compute-providers.ts` names the fields, and `compute-fields.svelte` (319 lines) shows whichever the selected provider names:

```ts
lambda: {
  value: 'lambda',
  providerType: 'aws-lambda',
  …
  fields: { resource: LambdaResourceFields, access: AwsRoleAccessFields },
  scaling: 'invoke',
},
agentcore: {
  …
  fields: { resource: AgentCoreResourceFields, access: AwsRoleAccessFields },
},
'cloud-run': {
  …
  fields: { resource: CloudRunResourceFields, access: CloudRunAccessFields },
},
```

The field components are in `serverless-worker-form/fields/`. Each one gets the same props (`ComputeSectionProps`): the values, the errors, a field id function, and the selected provider's templates and Terraform module link.

## 2. Lambda and AgentCore share one access component

Both use an assumed IAM role, so `aws-role-access.svelte` collects the IAM role ARN and the external ID for both. The setup help follows the selected provider:

| Provider  | CloudFormation file            | Terraform module  |
| --------- | ------------------------------ | ----------------- |
| Lambda    | `temporal-worker-role.yaml`    | `…/aws/lambda`    |
| AgentCore | `temporal-agentcore-role.yaml` | `…/aws/agentcore` |

## 3. The values go in as one object

Before, `ComputeFields` had 17 bindable props, and each call site repeated them:

```svelte
<ComputeFields
  bind:lambdaArn={$form.lambdaArn}
  bind:iamRoleArn={$form.iamRoleArn}
  bind:roleExternalId={$form.roleExternalId}
  …
/>
```

After, each call site passes one object. The form folder has 38 `bind:` lines, not 130.

```svelte
<ComputeFields bind:values={$form} … />
```

## 4. A high availability replica edits its own value

A replica uses the primary's resource until the user edits it. One helper reads and writes the replica, except for the three fields that come from the primary:

```ts
const replicaValues = fieldValuesWith(replica, {
  lambdaArn: {
    get: () => replicaLambdaArn,
    set: (value) => (replica.lambdaArnOverride = value),
  },
  agentCoreEndpointArn: { … },
  gcpProject: { get: () => replicaProject, set: setReplicaProject },
});
```

The user edits the replica's function ARN. The replica's override changes, and the primary's ARN does not.

## 5. A new provider is an entry and its components

To add Modal (#4079), a developer adds a value to `COMPUTE_PROVIDER_VALUES`, an entry to `COMPUTE_PROVIDERS` and its field components. If the entry is missing, `pnpm check` fails and names it. The resource and access sections need no change.

## 6. A provider that is not fully implemented fails the type check

Before: a new value in `COMPUTE_PROVIDER_VALUES` with a registry entry type-checked, and then the form quietly treated it as Lambda in eight places: it built a Lambda config to save, validated nothing, showed no scaling fields, and read a saved group back as Lambda.

After: each of those places is a `Record` over the providers, or a switch that ends in `unhandledProvider`:

```ts
export const unhandledProvider = (provider: never): never => {
  throw new Error(`No case for compute provider: ${String(provider)}`);
};
```

You add `'modal'` and its registry entry, and run `pnpm check`. The entry itself must name Modal's fields and its scaling kind (`invoke` or `replicas`). Then the check names each place with no case for Modal: `validateProviderFields`, `buildComputeConfigFromForm` and reading a saved group (each ends in `unhandledProvider`), the release stage, the default templates, the preview's resource and access labels, the resource region and access value, the replica's override and suggestion, and the CloudFormation stack parameter. A render test goes through every provider in every form, so a provider that type-checks but renders nothing fails too.

## 7. The UI says when it cannot show a provider

You open the edit page of a version whose provider type this UI does not know. Before: you saw empty Lambda fields, and Save sent `aws-lambda` over the stored type. After: the page shows an error alert, "This Version uses a compute provider that this page cannot show.", and no form.

You open the create page in a Namespace that offers no compute provider. Before: the picker chose Lambda. After: the page shows an error alert, "No compute provider is available for this Namespace.", and no form.

## What does not change

- The fields, labels, help text and validation messages of Lambda, AgentCore and Cloud Run, in all four forms.
- The values that the forms send to the API.
- The scaling section, with its two provider checks.
- The templates that each provider offers, and the template map that a consumer can pass.
- There is still no way for a consumer to replace a provider's fields. This change makes that possible later.
- The API: it still types the provider as a string.

## Decisions

### Keep the build where it differs from this result in small details?

- Options: Keep the build and update the result; Change the build to match the result.
- Recommended: Keep the build and update the result, because the differences are line counts and the list of places that `pnpm check` names, which no form user sees.
- Answer: Keep the build and update the result (from the user, in Check).

### What should the edit version form do with a stored version whose provider type the registry does not know?

- Options: Keep the Lambda fallback, and test the unknown provider on ComputeFields; Make the edit form keep the unknown type and show only the section headings.
- Recommended: Keep the Lambda fallback, and test the unknown provider on ComputeFields, because the fallback in `formValuesFromGroup` (`shared.ts`) and on the edit page is older than this PR, and this PR changes no behavior.
- Answer: No fallback. An unknown provider is never read as Lambda: inside the UI it is a type error, and at the API boundary the page says it cannot show the provider (from the user, in Check).
