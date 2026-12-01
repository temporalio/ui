# The build beside the result: Let each compute provider draw its own fields

Checked at 1c1d22194 on 2026-12-01.

## Scenes

### 1. A provider's entry names its fields

The registry entry in `compute-providers.ts` names the fields, and `compute-fields.svelte` (346 lines) shows whichever the selected provider names.

```ts
lambda: {
  …
  fields: { resource: LambdaResourceFields, access: AwsRoleAccessFields },
  scaling: 'invoke',
},
```

`compute-fields.svelte` is 319 lines. Each entry also has a required `scaling` member.

DIFFERENT

### 2. Lambda and AgentCore share one access component

`aws-role-access.svelte` collects the IAM role ARN and the external ID for both. The setup help follows the selected provider.

![AgentCore setup help, Terraform tab](design/result/r3-s1-agentcore-terraform.png)

SAME

### 3. The values go in as one object

Each call site passes one object. The form folder has 37 `bind:` lines, not 130.

```text
$ grep -c "bind:" (every .svelte file in serverless-worker-form) | sum
bind lines: 38
```

DIFFERENT

### 4. A high availability replica edits its own value

The user edits the replica's function ARN. The replica's override changes, and the primary's ARN does not.

```json
{
  "aws-us-east-1": "arn:aws:lambda:us-east-1:123456789012:function:primary-fn",
  "aws-us-west-2": "arn:aws:lambda:us-west-2:123456789012:function:replica-custom"
}
```

SAME

### 5. A new provider is an entry and its components

If the entry is missing, `pnpm check` fails and names it.

```text
compute-providers.ts:120  Property 'modal' is missing in type '{ lambda: …; agentcore: …; 'cloud-run': … }'
compute-providers.ts:187  Property 'modal' is missing in type '{ lambda: ComputeProviderTemplates; … }'
```

SAME

### 6. A provider that is not fully implemented fails the type check

You add `'modal'` and its registry entry, and run `pnpm check`. It names each place with no case for Modal: `buildComputeConfigFromForm`, `validateProviderFields`, `formValuesFromGroup`, the scaling section, the access label in the preview, and the replica's derived fields.

```text
shared.ts:141                            unhandledProvider (validateProviderFields)
shared.ts:378                            unhandledProvider (buildComputeConfigFromForm)
shared.ts:433                            defaultReleaseStage
shared.ts:624                            unhandledProvider (reading a saved group)
compute-providers.ts:194                 defaultComputeProviderTemplates
failover-preview.svelte:65, :70          resource and access labels
multi-region.ts:134, :145, :212          resource value, access value, resource region
compute-provider-per-region.svelte:269, :279   replica override and suggestion
fields/aws-role-access.svelte:39         CloudFormation stack parameter
compute-provider-pages.svelte.test.ts    six Records in the render test
```

The scaling section is not in the list: the scaling kind is a required member of the registry entry, so an entry without it fails at the entry.

DIFFERENT

### 7. The UI says when it cannot show a provider

The edit page of a version whose provider type this UI does not know shows an error alert and no form. The create page in a Namespace that offers no provider shows an error alert and no form.

![Edit page, unknown provider type](design/result/scene-7-edit-unknown-provider.png)

![Create page, no provider offered](design/result/scene-7-create-no-provider.png)

SAME

## Differences

- 1. A provider's entry names its fields: `compute-fields.svelte` is 319 lines, not 346, and each entry has a required `scaling` member. The user kept the build; the result changed.
- 3. The values go in as one object: the form folder has 38 `bind:` lines, not 37. The user kept the build; the result changed.
- 6. A provider that is not fully implemented fails the type check: the scaling kind is forced by the registry entry, not named as "the scaling section"; the list also names the release stage, the templates, the resource region, the access value, the stack parameter and the render test. The user kept the build; the result changed.
