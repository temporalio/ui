<script lang="ts">
  import { page } from '$app/state';

  import DownloadJsonButton from '$lib/components/download-json-button.svelte';
  import {
    getNamespaceSortColumn,
    namespaceColumnLabel,
  } from '$lib/components/namespaces/namespace-columns';
  import NamespacesTableRow from '$lib/components/namespaces/namespaces-table-row.svelte';
  import PageTitle from '$lib/components/page-title.svelte';
  import ConfigurableTableHeadersDrawer from '$lib/components/table/configurable-table-headers-drawer.svelte';
  import ResetColumnWidthsButton from '$lib/components/table/reset-column-widths-button.svelte';
  import Alert from '$lib/holocene/alert.svelte';
  import Button from '$lib/holocene/button.svelte';
  import EmptyState from '$lib/holocene/empty-state.svelte';
  import ColumnResizeHandle from '$lib/holocene/table/column-resize-handle.svelte';
  import PaginatedTable from '$lib/holocene/table/paginated-table/api-paginated.svelte';
  import MaximizableTableView from '$lib/holocene/table/paginated-table/maximizable-view.svelte';
  import SortableTableHeader from '$lib/holocene/table/sortable-table-header.svelte';
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconTemporalSettings, IconWarning } from '$lib/io/icon';
  import { createTableSort } from '$lib/runes/table-sort-state.svelte';
  import { fetchPaginatedNamespaces } from '$lib/services/namespaces-service';
  import {
    availableNamespaceColumns,
    configurableTableColumns,
    DEFAULT_NAMESPACES_COLUMNS,
    NAMESPACES_TABLE_KEY,
    resizeColumn,
    TABLE_TYPE,
  } from '$lib/stores/configurable-table-columns';
  import { namespaces } from '$lib/stores/namespaces';
  import type { DescribeNamespaceResponse } from '$lib/types';
  import {
    columnWidthStyle,
    MIN_COLUMN_WIDTH,
  } from '$lib/utilities/column-width';
  import type { APIErrorResponse } from '$lib/utilities/request-from-api';
  import type { TableSortColumn } from '$lib/utilities/table-sort';

  let error = $state('');
  let customizationDrawerOpen = $state(false);

  const tableSort = createTableSort(() => NAMESPACES_TABLE_KEY);

  const columns = $derived(
    $configurableTableColumns?.[NAMESPACES_TABLE_KEY]?.namespaces ??
      DEFAULT_NAMESPACES_COLUMNS,
  );

  const sortColumns = $derived(
    Object.fromEntries(
      columns
        .map(({ label }) => [
          namespaceColumnLabel(label),
          getNamespaceSortColumn(label),
        ])
        .filter(
          (
            entry,
          ): entry is [string, TableSortColumn<DescribeNamespaceResponse>] =>
            !!entry[1],
        ),
    ),
  );

  const onError = (err: unknown) => {
    error =
      (err as APIErrorResponse)?.body?.message ||
      translate('namespaces.error-message-fetching');
  };

  const onFetch = () => {
    error = '';
    return fetchPaginatedNamespaces(page.data.settings, onError);
  };
</script>

<PageTitle title={translate('common.namespaces')} url={page.url.href} />
<header>
  <h1 data-testid="namespace-selector-title" class="leading-7">
    {translate('common.namespaces')}
  </h1>
</header>

<MaximizableTableView>
  <PaginatedTable
    bind:sort={tableSort.value}
    {sortColumns}
    {onFetch}
    {onError}
    total={$namespaces?.length || undefined}
    aria-label={translate('common.namespaces')}
    pageSizeSelectLabel={translate('common.per-page')}
    nextButtonLabel={translate('common.next')}
    previousButtonLabel={translate('common.previous')}
    errorMessage={translate('namespaces.error-message-fetching')}
  >
    {#snippet caption()}
      <caption class="sr-only">{translate('common.namespaces')}</caption>
    {/snippet}
    {#snippet headers()}
      <tr class="text-left">
        {#each columns as { label, width } (label)}
          <SortableTableHeader
            column={namespaceColumnLabel(label)}
            style={columnWidthStyle(width)}
          >
            <ColumnResizeHandle
              label={namespaceColumnLabel(label)}
              {width}
              min={MIN_COLUMN_WIDTH}
              onResize={(newWidth) =>
                resizeColumn(
                  label,
                  newWidth,
                  NAMESPACES_TABLE_KEY,
                  TABLE_TYPE.NAMESPACES,
                )}
            />
          </SortableTableHeader>
        {/each}
        <th class="w-12"
          ><span class="sr-only"
            >{translate('namespaces.namespace-actions')}</span
          ></th
        >
      </tr>
    {/snippet}
    {#snippet rows({ visibleItems })}
      {#each visibleItems as namespace (namespace.namespaceInfo?.name)}
        <NamespacesTableRow {namespace} {columns} />
      {/each}
    {/snippet}
    {#snippet empty()}
      {#if error}
        <EmptyState
          title={translate('namespaces.namespaces-empty-state-title')}
        >
          <Alert intent="warning" Icon={IconWarning} class="mx-12">
            {error}
          </Alert>
        </EmptyState>
      {:else}
        <EmptyState
          title={translate('namespaces.namespaces-empty-state-title')}
          content={translate('namespaces.namespaces-empty-state-content')}
        />
      {/if}
    {/snippet}
    {#snippet actionsEndAdditional({ visibleItems, page: currentPage })}
      <ResetColumnWidthsButton
        {columns}
        namespace={NAMESPACES_TABLE_KEY}
        table={TABLE_TYPE.NAMESPACES}
      />
      <DownloadJsonButton
        items={visibleItems}
        page={currentPage}
        filePrefix="namespaces"
        testId="namespaces-download-json-button"
      />
      <Tooltip text={translate('common.configure-columns')} top>
        <Button
          onclick={() => (customizationDrawerOpen = true)}
          data-testid="namespaces-table-configuration-button"
          size="xs"
          variant="ghost"
          aria-label={translate('common.configure-columns')}
          data-track-name="configure-columns-table-control"
          data-track-intent="action"
          data-track-text={translate('common.configure-columns')}
        >
          <IconTemporalSettings />
        </Button>
      </Tooltip>
    {/snippet}
  </PaginatedTable>
</MaximizableTableView>

<ConfigurableTableHeadersDrawer
  availableColumns={availableNamespaceColumns}
  namespace={NAMESPACES_TABLE_KEY}
  bind:open={customizationDrawerOpen}
  table={TABLE_TYPE.NAMESPACES}
  title={translate('namespaces.namespaces-table')}
/>
