<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import type { PageProps } from './$types';

  import PageTitle from '$lib/components/page-title.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkerDeploymentVersionCreatePage from '$lib/pages/worker-deployment-version-create.svelte';
  import { routeForWorkerDeployment } from '$lib/utilities/route-for';

  let { params }: PageProps = $props();

  const namespace = $derived(params.namespace);
  const deployment = $derived(params.deployment);
  const backHref = $derived(
    routeForWorkerDeployment({ namespace, deployment }),
  );
</script>

<PageTitle
  title={translate('workers.create-version-title')}
  url={page.url.href}
/>
<WorkerDeploymentVersionCreatePage
  {namespace}
  {deployment}
  onSuccess={() => goto(backHref)}
/>
