<script lang="ts">
  import { page } from '$app/stores';

  import PageTitle from '$lib/components/page-title.svelte';
  import Button from '$lib/holocene/button.svelte';
  import EmptyState from '$lib/holocene/empty-state.svelte';
  import Link from '$lib/holocene/link.svelte';
  import PaginatedTable from '$lib/holocene/table/paginated-table/paginated.svelte';
  import TableHeaderRow from '$lib/holocene/table/table-header-row.svelte';
  import TableRow from '$lib/holocene/table/table-row.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconRetry } from '$lib/io/icon';
  import { fetchNamespaces } from '$lib/services/namespaces-service';
  import { namespaces, namespacesLoading } from '$lib/stores/namespaces';
  import { fromSecondsToDaysOrHours } from '$lib/utilities/format-time';
  import { routeForNamespace } from '$lib/utilities/route-for';
  import { sortAlphabetically } from '$lib/utilities/sort-alphabetically';

  const refresh = () => fetchNamespaces($page.data.settings);

  const sortedNamespaces = $derived(
    sortAlphabetically($namespaces, (ns) => ns.namespaceInfo?.name ?? ''),
  );
</script>

<PageTitle title="Namespaces" url={$page.url.href} />
<header class="flex flex-row flex-wrap items-center gap-2">
  <h1
    data-testid="namespace-selector-title"
    class="flex items-center gap-2 leading-7"
  >
    <span role="status" aria-atomic="true" class="flex items-center gap-2">
      <span data-testid="namespace-count"
        >{sortedNamespaces.length.toLocaleString()}</span
      >
      {translate('common.namespaces-plural', {
        count: sortedNamespaces.length,
      })}
    </span>
  </h1>
  <Button
    size="xs"
    variant="ghost"
    loading={$namespacesLoading}
    LeadingIcon={IconRetry}
    onclick={refresh}
  >
    {translate('common.refresh')}
  </Button>
</header>
<PaginatedTable
  items={sortedNamespaces}
  loading={$namespacesLoading}
  aria-label={translate('common.namespaces')}
  perPageLabel={translate('common.per-page')}
  nextPageButtonLabel={translate('common.next-page')}
  previousPageButtonLabel={translate('common.previous-page')}
  pageButtonLabel={(page) => translate('common.go-to-page', { page })}
>
  {#snippet caption()}
    <caption class="sr-only">{translate('common.namespaces')}</caption>
  {/snippet}
  {#snippet headers()}
    <TableHeaderRow>
      <th>{translate('common.name')}</th>
      <th>{translate('common.description')}</th>
      <th>{translate('namespaces.owner')}</th>
      <th>{translate('namespaces.retention-period')}</th>
    </TableHeaderRow>
  {/snippet}
  {#snippet rows({ visibleItems })}
    {#each visibleItems as namespace (namespace.namespaceInfo?.name)}
      <TableRow>
        <td>
          <Link
            href={routeForNamespace({
              namespace: namespace.namespaceInfo?.name ?? '',
            })}>{namespace.namespaceInfo?.name}</Link
          >
        </td>
        <td>
          {#if namespace.namespaceInfo?.description}
            <span
              class="block max-w-xs truncate"
              title={namespace.namespaceInfo.description}
            >
              {namespace.namespaceInfo.description}
            </span>
          {/if}
        </td>
        <td>
          {#if namespace.namespaceInfo?.ownerEmail}
            {namespace.namespaceInfo.ownerEmail}
          {:else}
            <span class="text-secondary">—</span>
          {/if}
        </td>
        <td>
          {#if namespace.config?.workflowExecutionRetentionTtl}
            {fromSecondsToDaysOrHours(
              namespace.config.workflowExecutionRetentionTtl.toString(),
            )}
          {:else}
            <span class="text-secondary">—</span>
          {/if}
        </td>
      </TableRow>
    {/each}
  {/snippet}
  {#snippet empty()}
    <EmptyState
      title={translate('namespaces.namespaces-empty-state-title')}
      content={translate('namespaces.namespaces-empty-state-content')}
    />
  {/snippet}
</PaginatedTable>
