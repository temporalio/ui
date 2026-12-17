<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import ActivityExecutionMetadata from '$lib/pages/standalone-activity-metadata.svelte';

  let { params }: PageProps = $props();

  const activityId = $derived(params.activityId);
</script>

<PageTitle
  title="Activity Execution User Metadata | {activityId}"
  url={page.url.href}
/>

<ActivityExecutionMetadata />
