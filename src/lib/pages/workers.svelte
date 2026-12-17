<script lang="ts">
  import { onMount } from 'svelte';

  import { page } from '$app/state';

  import SavedQueryViews from '$lib/components/saved-query-views/saved-views.svelte';
  import FilterBar from '$lib/components/search-attribute-filter/filter-bar.svelte';
  import WorkerHeartbeatsDisabled from '$lib/components/workers/worker-heartbeats-disabled.svelte';
  import WorkersTable from '$lib/components/workers/workers-table/workers-table.svelte';
  import MaximizableTableView from '$lib/holocene/table/paginated-table/maximizable-view.svelte';
  import { workerStatusFilter } from '$lib/models/status-filter';
  import { createTableSort } from '$lib/runes/table-sort-state.svelte';
  import { fetchPaginatedWorkers } from '$lib/services/worker-service';
  import { workerFilters } from '$lib/stores/filters';
  import {
    DEFAULT_WORKER_SYSTEM_VIEW,
    savedWorkerQueries,
    systemWorkerViews,
  } from '$lib/stores/saved-queries';
  import {
    workerSearchAttributeOptions,
    workerSearchAttributes,
  } from '$lib/stores/search-attributes';
  import { refresh, workerCount } from '$lib/stores/workers';
  import { toListWorkflowFilters } from '$lib/utilities/query/to-list-workflow-filters';
  import { requiredParam } from '$lib/utilities/route-params';

  const namespace = $derived(requiredParam('namespace'));
  const query = $derived(page.url.searchParams.get('query') || '');

  const tableSort = createTableSort(() => [namespace, query]);

  onMount(() => {
    const query = page.url.searchParams.get('query') ?? '';
    if (query) {
      $workerFilters = toListWorkflowFilters(query, $workerSearchAttributes);
    }
  });

  const workerHeartbeatsEnabled = $derived(
    !!page.data.namespace.namespaceInfo?.capabilities?.workerHeartbeats,
  );
</script>

{#if workerHeartbeatsEnabled}
  <MaximizableTableView>
    <SavedQueryViews
      {namespace}
      filters={workerFilters}
      savedQueries={savedWorkerQueries}
      systemViews={systemWorkerViews}
      defaultView={DEFAULT_WORKER_SYSTEM_VIEW}
      searchAttributes={workerSearchAttributes}
      id="worker"
    />
    <FilterBar
      filters={workerFilters}
      options={$workerSearchAttributeOptions}
      searchAttributes={$workerSearchAttributes}
      id="worker"
      statusFilter={workerStatusFilter}
    />
    {#key [namespace, query, $refresh]}
      <WorkersTable
        bind:sort={tableSort.value}
        {namespace}
        onFetch={() => fetchPaginatedWorkers({ namespace, query })}
        total={$workerCount.count}
        filterable
      />
    {/key}
  </MaximizableTableView>
{:else}
  <WorkerHeartbeatsDisabled />
{/if}
