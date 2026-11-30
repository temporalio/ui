# The result

This change does not change what the form's users see. The developer who adds or changes a compute provider sees the change. Before and after:

## 1. A provider's entry names its fields

Before: `compute-fields.svelte` (662 lines) checked the provider in ten places, for example `{#if provider === 'cloud-run'}` around the GCP project field.

After: the registry entry in `compute-providers.ts` names the fields, and `compute-fields.svelte` (346 lines) shows whichever the selected provider names:

```ts
lambda: {
  value: 'lambda',
  providerType: 'aws-lambda',
  …
  fields: { resource: LambdaResourceFields, access: AwsRoleAccessFields },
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

After, each call site passes one object. The form folder has 37 `bind:` lines, not 130.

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

## What does not change

- The fields, labels, help text and validation messages of Lambda, AgentCore and Cloud Run, in all four forms.
- The values that the forms send to the API.
- The scaling section, with its two provider checks.
- The templates that each provider offers, and the template map that a consumer can pass.
- There is still no way for a consumer to replace a provider's fields. This change makes that possible later.

## Decisions

No decision. The change was built and opened as temporalio/ui#4083 before this spec, and the forms look and work the same as before.
