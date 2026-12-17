<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';

  let { params }: PageProps = $props();
</script>

<PageTitle
  title={`${translate('workers.task-queues')} | ${params.namespace}`}
  url={page.url.href}
/>
