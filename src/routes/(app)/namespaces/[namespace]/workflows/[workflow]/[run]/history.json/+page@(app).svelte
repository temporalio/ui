<script lang="ts">
  import { page } from '$app/state';

  import type { PageData } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';

  let { data }: { data: PageData } = $props();
</script>

<PageTitle
  title={`${translate('events.view-raw-history')} | ${page.params.workflow}`}
  url={page.url.href}
/>
<pre
  class="whitespace-pre-wrap break-all p-4 font-mono text-sm"
  data-testid="raw-event-history">{data.history}</pre>
