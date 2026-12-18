<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import TaskQueue from '$lib/pages/task-queue.svelte';

  let { params }: PageProps = $props();

  const { namespace, queue } = $derived(params);
</script>

<PageTitle
  title="{translate('workers.task-queue')} | {queue}"
  url={page.url.href}
/>
<TaskQueue {namespace} {queue} />
