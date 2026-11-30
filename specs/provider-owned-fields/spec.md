# Let each compute provider draw its own fields

Imported after the fact from temporalio/ui#4083.

The serverless worker form decides which fields to show by checking the compute provider in ten places in `compute-fields.svelte`, and other modules fall back to Lambda when they meet a provider that they do not handle. To add a provider, a developer must find each check, and a missed one shows Lambda's fields or saves a Lambda config with no error. After this change, each provider's entry in the compute provider registry names its own resource and access fields, and every other place that differs by provider is exhaustive over the providers. A new provider that is not fully implemented fails `pnpm check`. The form looks and works the same as before for Lambda, AgentCore and Cloud Run.

## Scope

### In scope

- The resource and access sections of the serverless worker form, for Lambda, AgentCore and Cloud Run.
- The four places that show these fields: the create form, the create version form, the edit version form and the per-region (high availability) form.
- One access component for Lambda and AgentCore, which both use an assumed IAM role.
- The field values go into the fields as one object, not as one binding for each field.
- Every place that differs by provider (validation, the saved config, reading a saved config, the scaling section, the setup help, the high availability replica and preview, the defaults) is a `Record` over the providers or a switch that ends in a check for a missing case. No place falls back to Lambda.
- The edit version page shows an error for a stored version whose provider type this UI does not know. The create pages show a message when the Namespace offers no provider.

### Out of scope

- The scaling section. It keeps its two provider checks.
- New providers. Modal (#4079) comes after this change.
- A way for a consumer (for example Temporal Cloud) to replace a provider's fields. This change makes it possible, but does not add it.
- Any change to labels, validation, templates or the values sent to the API for Lambda, AgentCore and Cloud Run.
- A change to the API. The API types the provider as a string, and the UI does not own it.

## Requirements

### R1 The registry names each provider's fields

Each provider entry in the compute provider registry names a resource component and an access component. The form shows the components of the selected provider, and has no provider check in the resource and access sections. The provider is a required value of the registry's provider type, with no default.

#### R1.S1 The form shows the selected provider's fields

- Given the create form
- When the user selects Cloud Run
- Then the resource section shows the GCP project, region and worker pool fields
- And the access section shows the service account field

### R2 The forms look and work as before

For each provider and in each of the four forms, the fields, labels, help text, validation messages and submitted values are the same as before the change.

#### R2.S1 Lambda in the create form

- Given the create form with Lambda selected
- When the user enters a function ARN, an IAM role ARN and an external ID, and submits
- Then the request has the same values as before the change

#### R2.S2 A validation error shows under its field

- Given the create form with AgentCore selected
- When the user submits with an empty endpoint ARN
- Then the endpoint ARN field shows the same error message as before the change

### R3 Lambda and AgentCore share one access component

Lambda and AgentCore collect the same access fields and validate them the same way. The setup help (the CloudFormation and Terraform templates) follows the selected provider.

#### R3.S1 The templates follow the provider

- Given the create form with AgentCore selected
- When the user opens the setup help in the access section
- Then the CloudFormation template downloads as `temporal-agentcore-role.yaml`
- And the Terraform link goes to the AgentCore module

### R4 The high availability form edits the right replica value

In the per-region form, a replica uses the primary's resource until the user edits it. Three replica fields come from the primary: the function ARN, the endpoint ARN and the GCP project. An edit to one of them changes only that replica's value.

#### R4.S1 A replica edit does not change the primary

- Given the per-region form with a Lambda primary and one replica
- When the user changes the replica's function ARN
- Then the replica sends the new ARN
- And the primary's function ARN does not change

#### R4.S2 An unedited replica follows the primary

- Given the per-region form with a Lambda primary and one replica that the user did not edit
- And the replica's region has a provider region name
- When the user changes the primary's function ARN
- Then the replica's function ARN field shows the regional form of the new ARN

### R5 A new provider needs an entry and its components

To add a provider, a developer adds a registry entry and its field components. The resource and access sections need no change.

#### R5.S1 The compiler names a missing entry

- Given a new value in the list of provider values
- When the developer runs `pnpm check` without a registry entry for it
- Then the type check fails and names the missing entry

#### R5.S2 A new provider with no validation or saved config fails the type check

- Given a new value in the list of provider values, and a registry entry with its fields
- When the developer runs `pnpm check` without adding the provider to validation, to the saved config, to reading a saved config, to the scaling section and to the high availability preview
- Then the type check fails and names each place that has no case for the new provider

### R6 No provider falls back to another provider

A value that is not a known provider is never read as Lambda. Where the UI meets a provider type at run time that it does not know, it says so and saves nothing.

#### R6.S1 A stored version with an unknown provider type shows an error

- Given a stored version whose provider type this UI does not know
- When the user opens the edit version page
- Then the page shows the error "This Version uses a compute provider that this page cannot show."
- And the page shows no form, so the user cannot save over the stored provider type

#### R6.S2 A Namespace with no provider says so on the create pages

- Given a Namespace that offers no compute provider
- When the user opens the create page or the create version page
- Then the page shows the error "No compute provider is available for this Namespace." in place of the form
- And the page does not pick Lambda

#### R6.S3 Every provider renders its fields in every form

- Given each value in the list of provider values
- When a test renders the create, create version, edit version and per-region forms with that provider
- Then each form shows that provider's resource and access fields, and no other provider's fields
