<script lang="ts">
  import { debounce } from 'es-toolkit';
  import type { Snippet } from 'svelte';

  import { page } from '$app/state';

  import EmptyState from '$lib/holocene/empty-state.svelte';
  import Input from '$lib/holocene/input/input.svelte';
  import ApiPaginatedTable, {
    type PaginatedRequest,
  } from '$lib/holocene/table/paginated-table/api-paginated.svelte';
  import MaximizableTableView from '$lib/holocene/table/paginated-table/maximizable-view.svelte';
  import Table from '$lib/holocene/table/table.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconSearch } from '$lib/io/icon';
  import NexusEmptyState from '$lib/pages/nexus-empty-state.svelte';
  import type { NexusEndpoint } from '$lib/types/nexus';
  import { updateQueryParameters } from '$lib/utilities/update-query-parameters';

  type Props = {
    endpoints?: NexusEndpoint[];
    onFetch?: () => Promise<PaginatedRequest<NexusEndpoint>>;
    searchPlaceholder?: string;
    createDisabled?: boolean;
    createHref?: string;
    headers?: Snippet;
    columns?: Snippet<[NexusEndpoint]>;
    actions?: Snippet;
  };

  let {
    endpoints = [],
    onFetch,
    searchPlaceholder = translate('common.search'),
    headers: headersSnippet,
    columns,
    actions,
  }: Props = $props();

  let search = $state('');
  let searchParam = $derived(page.url.searchParams.get('search') || '');
  let noEndpoints = $state(false);

  const onFetchPage = $derived.by(() => {
    const fetchRequest = onFetch;
    const currentSearch = searchParam;
    if (!fetchRequest) return;
    return async (): Promise<PaginatedRequest<NexusEndpoint>> => {
      const fetchPage = await fetchRequest();
      return async (size, token) => {
        const response = await fetchPage(size, token);
        if (!token && !currentSearch) noEndpoints = !response.items.length;
        return response;
      };
    };
  });

  const searchParamUpdate = debounce((value) => {
    updateQueryParameters({
      parameter: 'search',
      value,
      url: page.url,
    });
  }, 350);

  $effect(() => {
    searchParamUpdate(search);
  });
</script>

{#if (onFetch ? noEndpoints : !endpoints?.length) && !searchParam}
  <NexusEmptyState>
    {#snippet actions()}
      {@render actions?.()}
    {/snippet}
  </NexusEmptyState>
{:else}
  <header>
    <div class="flex flex-col items-start justify-between gap-2 md:flex-row">
      <h1 data-testid="namespace-selector-title" class="leading-7">
        {translate('nexus.endpoints')}
      </h1>
      {@render actions?.()}
    </div>
  </header>
  {#snippet searchInput(borderClass: string)}
    <search
      class="block rounded-t-lg bg-surface-primary {borderClass}"
      aria-label={translate('common.search')}
    >
      <Input
        id="endpoint-search"
        bind:value={search}
        Icon={IconSearch}
        label={searchPlaceholder}
        labelHidden
        autoFocus
        type="search"
        placeholder={searchPlaceholder}
        class="w-full p-2"
        noBorder
        size="xs"
        focusRing="inner"
        inputContainerClass="bg-surface-primary"
      />
    </search>
  {/snippet}
  {#if onFetchPage}
    <MaximizableTableView>
      {@render searchInput('')}
      {#key searchParam}
        <ApiPaginatedTable
          onFetch={onFetchPage}
          aria-label={translate('nexus.endpoints')}
          pageSizeSelectLabel={translate('common.per-page')}
          nextButtonLabel={translate('common.next')}
          previousButtonLabel={translate('common.previous')}
          emptyStateTitle={translate('nexus.empty-state')}
        >
          {#snippet caption()}
            <caption class="sr-only">{translate('nexus.endpoints')}</caption>
          {/snippet}
          {#snippet headers()}
            {@render headersSnippet?.()}
          {/snippet}
          {#snippet rows({ visibleItems })}
            {#each visibleItems as endpoint (endpoint.id)}
              {@render columns?.(endpoint)}
            {/each}
          {/snippet}
        </ApiPaginatedTable>
      {/key}
    </MaximizableTableView>
  {:else}
    <div class="flex flex-col rounded-lg border border-primary">
      {@render searchInput('border-b border-primary')}
      {#if endpoints.length}
        <Table
          class="w-full"
          bordered={false}
          rounded={false}
          containerClass="rounded-b-lg"
        >
          {#snippet caption()}
            <caption class="sr-only">
              {translate('nexus.endpoints')}
            </caption>
          {/snippet}
          {#snippet headers()}
            {@render headersSnippet?.()}
          {/snippet}
          {#each endpoints as endpoint (endpoint.id)}
            {@render columns?.(endpoint)}
          {/each}
        </Table>
      {:else}
        <div class="flex w-full justify-center">
          <EmptyState title={translate('nexus.empty-state')} />
        </div>
      {/if}
    </div>
  {/if}
{/if}
