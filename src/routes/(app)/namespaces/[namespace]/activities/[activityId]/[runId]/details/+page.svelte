<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import StandaloneActivityDetails from '$lib/pages/standalone-activity-details.svelte';

  let { params }: PageProps = $props();

  const namespace = $derived(params.namespace);
  const activityId = $derived(params.activityId);
</script>

<PageTitle
  title="Activity Execution Details | {activityId}"
  url={page.url.href}
/>

<StandaloneActivityDetails {namespace} />
