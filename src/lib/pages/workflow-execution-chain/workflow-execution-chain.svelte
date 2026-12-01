<script lang="ts">
  import { goto } from '$app/navigation';

  import { coreUserStore } from '$lib/stores/core-user';
  import { routeForTimeline } from '$lib/utilities/route-for';

  import WorkflowExecutionChainContent, {
    type WorkflowExecutionChainProps,
  } from './workflow-execution-chain-content.svelte';

  let { namespace, workflowId, firstRunId }: WorkflowExecutionChainProps =
    $props();

  const coreUser = coreUserStore();

  const identityKey = $derived(
    JSON.stringify({ namespace, workflowId, firstRunId }),
  );

  $effect(function redirectWhenChainPageDisabled() {
    if (!$coreUser.isExecutionChainPageDisabled) {
      return;
    }

    void goto(
      routeForTimeline({ namespace, workflow: workflowId, run: firstRunId }),
      { replaceState: true },
    );
  });
</script>

{#if !$coreUser.isExecutionChainPageDisabled}
  {#key identityKey}
    <WorkflowExecutionChainContent {namespace} {workflowId} {firstRunId} />
  {/key}
{/if}
