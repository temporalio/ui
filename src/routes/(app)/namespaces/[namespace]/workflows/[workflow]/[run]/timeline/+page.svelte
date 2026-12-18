<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkflowTimelineLayout from '$lib/layouts/workflow-timeline-layout.svelte';

  let { params }: PageProps = $props();

  const workflow = $derived(params.workflow);
</script>

<PageTitle
  title={`${translate('workflows.timeline-tab')} | ${workflow}`}
  url={page.url.href}
/>
<WorkflowTimelineLayout />
