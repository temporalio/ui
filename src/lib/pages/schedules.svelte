<script lang="ts">
  import { onMount } from 'svelte';

  import { page } from '$app/state';

  import CountRefreshButton from '$lib/components/count-refresh-button.svelte';
  import SavedQueryViews from '$lib/components/saved-query-views/saved-views.svelte';
  import { scheduledActionPresentations } from '$lib/components/schedule/scheduled-action-types/presentation-registry';
  import { resolveScheduledActionListEntry } from '$lib/components/schedule/scheduled-action-types/resolve-scheduled-action-list-entry';
  import { getScheduleColumnFilter } from '$lib/components/schedule/schedules-list/column-search-attributes';
  import SchedulesTableRow from '$lib/components/schedule/schedules-list/schedules-table-row.svelte';
  import ColumnHeaderFilter from '$lib/components/search-attribute-filter/column-header-filter.svelte';
  import FilterBar from '$lib/components/search-attribute-filter/filter-bar.svelte';
  import ConfigurableTableHeadersDrawer from '$lib/components/table/configurable-table-headers-drawer.svelte';
  import ResetColumnWidthsButton from '$lib/components/table/reset-column-widths-button.svelte';
  import { timestamp } from '$lib/components/timestamp.svelte';
  import Alert from '$lib/holocene/alert.svelte';
  import Button from '$lib/holocene/button.svelte';
  import EmptyState from '$lib/holocene/empty-state.svelte';
  import Link from '$lib/holocene/link.svelte';
  import ColumnResizeHandle from '$lib/holocene/table/column-resize-handle.svelte';
  import PaginatedTable from '$lib/holocene/table/paginated-table/api-paginated.svelte';
  import MaximizableTableView from '$lib/holocene/table/paginated-table/maximizable-view.svelte';
  import SortableTableHeader from '$lib/holocene/table/sortable-table-header.svelte';
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconTemporalSettings, IconWarning } from '$lib/io/icon';
  import { createCountPoller } from '$lib/runes/count-poller.svelte';
  import { createTableSort } from '$lib/runes/table-sort-state.svelte';
  import { fetchPaginatedSchedules } from '$lib/services/schedule-service';
  import { fetchScheduleCount } from '$lib/services/workflow-counts';
  import {
    availableScheduleColumns,
    configurableTableColumns,
    resizeColumn,
    TABLE_TYPE,
  } from '$lib/stores/configurable-table-columns';
  import { coreUserStore } from '$lib/stores/core-user';
  import { scheduleFilters } from '$lib/stores/filters';
  import {
    DEFAULT_SCHEDULE_SYSTEM_VIEW,
    savedScheduleQueries,
    systemScheduleViews,
  } from '$lib/stores/saved-queries';
  import { schedulesCount, schedulesRefresh } from '$lib/stores/schedules';
  import {
    scheduleSearchAttributeOptions,
    scheduleSearchAttributes,
  } from '$lib/stores/search-attributes';
  import {
    columnWidthStyle,
    MIN_COLUMN_WIDTH,
  } from '$lib/utilities/column-width';
  import { parseSearchAttributes } from '$lib/utilities/decode-payload';
  import { isTimestamp, timestampToDate } from '$lib/utilities/format-time';
  import { toListWorkflowFilters } from '$lib/utilities/query/to-list-workflow-filters';
  import type { APIErrorResponse } from '$lib/utilities/request-from-api';
  import { routeForScheduleCreate } from '$lib/utilities/route-for';
  import { requiredParam } from '$lib/utilities/route-params';
  import { searchAttributeSortType } from '$lib/utilities/search-attribute-table-sort';
  import type { TableSortColumn } from '$lib/utilities/table-sort';
  import { writeActionsAreAllowed } from '$lib/utilities/write-actions-are-allowed';

  import type { ScheduleListEntry } from '$types';

  const namespace = $derived(requiredParam('namespace'));
  const query = $derived(page.url.searchParams.get('query') ?? '');

  const tableSort = createTableSort(() => [namespace, query]);

  const countPoller = createCountPoller({
    getStore: () => schedulesCount,
    fetch: () => fetchScheduleCount({ namespace, query }),
    transform: (countStr) => parseInt(countStr ?? '0', 10),
    watch: () => {
      void namespace;
      void query;
      void $schedulesRefresh;
    },
  });

  const refreshTime = $derived(new Date(countPoller.refreshTime));
  const refreshTimeFormatted = $derived($timestamp(refreshTime));

  const coreUser = coreUserStore();
  let customizationDrawerOpen = $state(false);
  let error = $state('');

  const openCustomizationDrawer = () => {
    customizationDrawerOpen = true;
  };

  const columns = $derived(
    $configurableTableColumns?.[namespace]?.schedules ?? [],
  );
  const createDisabled = $derived($coreUser.namespaceWriteDisabled(namespace));
  const onFetch = $derived(() => {
    error = '';
    return fetchPaginatedSchedules(namespace, query, onError);
  });
  const availableColumns = $derived(availableScheduleColumns(namespace));

  const sortColumns = $derived.by(() => {
    const builtIn: Record<string, TableSortColumn<ScheduleListEntry>> = {
      [translate('common.status')]: {
        getValue: (schedule) => (schedule.info?.paused ? 'Paused' : 'Running'),
        type: 'string',
      },
      [translate('schedules.id')]: {
        getValue: (schedule) => schedule.scheduleId,
        type: 'string',
      },
      [translate('common.workflow-type')]: {
        getValue: (schedule) => {
          const action = resolveScheduledActionListEntry(schedule);
          if (action.type === 'unknown') {
            return undefined;
          }

          return scheduledActionPresentations[
            action.type
          ].schedulesList.getTypeSortValue(action.schedule);
        },
        type: 'string',
      },
      [translate('schedules.recent-runs')]: {
        getValue: (schedule) => {
          const times = (schedule.info?.recentActions ?? [])
            .map(({ actualTime }) =>
              isTimestamp(actualTime)
                ? timestampToDate(actualTime).getTime()
                : new Date(actualTime ?? '').getTime(),
            )
            .filter(Number.isFinite);
          return times.length ? Math.max(...times) : undefined;
        },
        type: 'datetime',
      },
      [translate('schedules.upcoming-runs')]: {
        getValue: (schedule) => schedule.info?.futureActionTimes?.[0],
        type: 'datetime',
      },
    };
    return Object.fromEntries(
      columns
        .filter(({ label }) => label !== translate('schedules.schedule-spec'))
        .map(({ label }) => [
          label,
          builtIn[label] ?? {
            getValue: (schedule: ScheduleListEntry) =>
              parseSearchAttributes(schedule.searchAttributes ?? {})
                .indexedFields?.[label],
            type: searchAttributeSortType($scheduleSearchAttributes[label]),
          },
        ]),
    );
  });

  onMount(() => {
    if (query) {
      $scheduleFilters = toListWorkflowFilters(
        query,
        $scheduleSearchAttributes,
      );
    }
  });

  const onError = (err: unknown) => {
    error =
      (err as APIErrorResponse)?.body?.message ||
      translate('schedules.error-message-fetching');
  };
</script>

<header class="flex flex-col gap-2">
  <div class="flex flex-col items-start justify-between gap-2 md:flex-row">
    <div class="flex flex-row flex-wrap items-start gap-2">
      <div>
        <div class="flex flex-row flex-wrap items-start gap-2">
          <h1
            class="flex items-center gap-2 leading-7"
            data-cy="schedules-title"
          >
            <span
              role="status"
              aria-atomic="true"
              class="flex items-center gap-2"
            >
              <span data-testid="schedule-count"
                >{$schedulesCount.count.toLocaleString()}</span
              >
              {translate('common.schedules-plural', {
                count: $schedulesCount.count,
              })}
            </span>
          </h1>
          <CountRefreshButton
            count={$schedulesCount.newCount}
            refresh={schedulesRefresh}
          />
        </div>
        <p class="mt-2 text-xs text-secondary">
          {refreshTimeFormatted}
        </p>
      </div>
    </div>
    {#if !createDisabled}
      <div class="flex items-center gap-4">
        <Button
          data-testid="create-schedule"
          href={routeForScheduleCreate({ namespace })}
          disabled={!writeActionsAreAllowed()}
        >
          {translate('schedules.create')}
        </Button>
      </div>
    {/if}
  </div>
</header>

<MaximizableTableView>
  <SavedQueryViews
    {namespace}
    filters={scheduleFilters}
    savedQueries={savedScheduleQueries}
    systemViews={systemScheduleViews}
    defaultView={DEFAULT_SCHEDULE_SYSTEM_VIEW}
    searchAttributes={scheduleSearchAttributes}
    id="schedule"
  />
  <FilterBar
    filters={scheduleFilters}
    options={$scheduleSearchAttributeOptions}
    searchAttributes={$scheduleSearchAttributes}
    id="schedules"
  />
  {#key [namespace, query, $schedulesRefresh]}
    <PaginatedTable
      bind:sort={tableSort.value}
      {sortColumns}
      {onFetch}
      {onError}
      total={$schedulesCount.count}
      aria-label={translate('common.schedules')}
      pageSizeSelectLabel={translate('common.per-page')}
      nextButtonLabel={translate('common.next')}
      previousButtonLabel={translate('common.previous')}
      emptyStateMessage={translate('schedules.empty-state-title')}
      errorMessage={translate('schedules.error-message-fetching')}
    >
      {#snippet caption()}
        <caption class="sr-only">{translate('common.schedules')}</caption>
      {/snippet}
      {#snippet headers()}
        <tr class="text-left">
          {#each columns as { label, width }, i (`${label}:${i}`)}
            {@const columnFilter = getScheduleColumnFilter(
              label,
              $scheduleSearchAttributes,
            )}
            {#snippet filter()}
              {#if columnFilter}
                <ColumnHeaderFilter
                  attribute={columnFilter.attribute}
                  type={columnFilter.type}
                  {label}
                  filters={scheduleFilters}
                />
              {/if}
            {/snippet}
            <SortableTableHeader
              column={label}
              leading={columnFilter ? filter : undefined}
              style={columnWidthStyle(width)}
            >
              <ColumnResizeHandle
                {label}
                {width}
                min={MIN_COLUMN_WIDTH}
                onResize={(newWidth) =>
                  resizeColumn(
                    label,
                    newWidth,
                    namespace,
                    TABLE_TYPE.SCHEDULES,
                  )}
              />
            </SortableTableHeader>
          {/each}
        </tr>
      {/snippet}
      {#snippet rows({ visibleItems })}
        <!-- IDs can repeat in visibility results; entry identity stays unique when sorting. -->
        {#each visibleItems as schedule (schedule)}
          <SchedulesTableRow {namespace} {schedule} {columns} />
        {/each}
      {/snippet}

      {#snippet empty()}
        <div class="flex h-full flex-col items-center justify-center">
          {#if error}
            <EmptyState title={translate('schedules.empty-state-title')}>
              <Alert intent="warning" Icon={IconWarning} class="mx-12">
                {error}
              </Alert>
            </EmptyState>
          {:else if query}
            <EmptyState
              title={translate('schedules.empty-state-title')}
              content={translate('schedules.empty-state-description')}
            />
          {:else}
            <EmptyState title={translate('schedules.empty-state-title')}>
              <p>
                {translate('schedules.getting-started-docs-link-preface')}
                <Link newTab href="https://docs.temporal.io/schedule"
                  >{translate('schedules.getting-started-docs-link')}</Link
                >
                {translate('schedules.getting-started-cli-link-preface')}
                <Link newTab href="https://docs.temporal.io/cli/schedule"
                  >Temporal CLI</Link
                >.
              </p>
            </EmptyState>
          {/if}
        </div>
      {/snippet}
      {#snippet actionsEndAdditional()}
        <ResetColumnWidthsButton
          {columns}
          {namespace}
          table={TABLE_TYPE.SCHEDULES}
        />
        <Tooltip text={translate('common.configure-columns')} top>
          <Button
            onclick={openCustomizationDrawer}
            data-testid="schedules-summary-table-configuration-button"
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
  {/key}
</MaximizableTableView>

<ConfigurableTableHeadersDrawer
  {availableColumns}
  {namespace}
  bind:open={customizationDrawerOpen}
  table={TABLE_TYPE.SCHEDULES}
  title={translate('common.schedules-table')}
/>
