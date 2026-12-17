<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkflowHistoryLayout from '$lib/layouts/workflow-history-layout.svelte';

  let { params }: PageProps = $props();
</script>

<PageTitle
  title={`${translate('workflows.workflow-history')} | ${params.workflow}`}
  url={page.url.href}
/>
<WorkflowHistoryLayout />
