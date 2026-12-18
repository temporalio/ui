<script lang="ts">
  import UserMetadata from '$lib/components/user-metadata.svelte';
  import WorkflowCurrentDetails from '$lib/components/workflow/metadata/workflow-current-details.svelte';
  import { workflowRun } from '$lib/stores/workflow-run';
  import { requiredParam } from '$lib/utilities/route-params';

  const namespace = $derived(requiredParam('namespace'));
</script>

<div class="flex flex-col bg-background-primary text-primary lg:flex-row">
  <UserMetadata
    summary={$workflowRun.userMetadata.summary}
    details={$workflowRun.userMetadata.details}
  />
  <WorkflowCurrentDetails {namespace} />
</div>
