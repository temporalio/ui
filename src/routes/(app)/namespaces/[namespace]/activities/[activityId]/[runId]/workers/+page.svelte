<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import ActivityExecutionWorkers from '$lib/pages/standalone-activity-workers.svelte';

  let { params }: PageProps = $props();

  const namespace = $derived(params.namespace);
  const activityId = $derived(params.activityId);
</script>

<PageTitle
  title="Activity Execution Workers | {activityId}"
  url={page.url.href}
/>
<ActivityExecutionWorkers {namespace} />
