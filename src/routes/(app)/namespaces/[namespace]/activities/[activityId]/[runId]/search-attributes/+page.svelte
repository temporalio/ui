<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import ActivityExecutionSearchAttributes from '$lib/pages/standalone-activity-search-attributes.svelte';

  let { params }: PageProps = $props();

  const activityId = $derived(params.activityId);
</script>

<PageTitle
  title="Activity Execution Search Attributes | {activityId}"
  url={page.url.href}
/>
<ActivityExecutionSearchAttributes />
