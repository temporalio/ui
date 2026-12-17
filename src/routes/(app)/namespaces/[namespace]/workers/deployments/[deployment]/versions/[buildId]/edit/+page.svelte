<script lang="ts">
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkerDeploymentVersionEdit from '$lib/pages/worker-deployment-version-edit.svelte';

  let { params }: PageProps = $props();

  const namespace = $derived(params.namespace);
  const deployment = $derived(params.deployment);
  const buildId = $derived(params.buildId);
</script>

<PageTitle
  title={translate('workers.edit-version-title')}
  url={page.url.href}
/>
<WorkerDeploymentVersionEdit {namespace} {deployment} {buildId} />
