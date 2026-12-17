<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkerDetails from '$lib/pages/worker-details.svelte';

  let { params }: PageProps = $props();

  const workerInstanceKey = $derived(params.workerInstanceKey);
</script>

<PageTitle
  title="{translate('workers.workers')} | {workerInstanceKey}"
  url={page.url.href}
/>
<WorkerDetails />
