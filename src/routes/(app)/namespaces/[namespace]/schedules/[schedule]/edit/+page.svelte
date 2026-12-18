<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import ScheduleEdit from '$lib/pages/schedule-edit.svelte';

  let { params }: PageProps = $props();
</script>

<PageTitle title={`Schedule Edit | ${params.schedule}`} url={page.url.href} />
<ScheduleEdit />
