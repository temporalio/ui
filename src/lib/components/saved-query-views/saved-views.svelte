<script lang="ts">
  import type { Readable, Writable } from 'svelte/store';

  import { onMount } from 'svelte';
  import { type ClassNameValue, twMerge as merge } from 'tailwind-merge';

  import { goto } from '$app/navigation';
  import { page } from '$app/state';

  import Button from '$lib/holocene/button.svelte';
  import Tooltip from '$lib/holocene/tooltip.svelte';
  import { translate } from '$lib/i18n/translate';
  import { IconBookmark, IconCheckmark, IconLink } from '$lib/io/icon';
  import type { SearchAttributeFilter } from '$lib/models/search-attribute-filters';
  import { lastViewedSavedQueryIds } from '$lib/stores/last-viewed-saved-query';
  import { currentPageKey } from '$lib/stores/pagination';
  import {
    MAX_SAVED_QUERIES,
    type SavedQuery,
  } from '$lib/stores/saved-queries';
  import type { SearchAttributes } from '$lib/types/workflows';
  import { copyToClipboard } from '$lib/utilities/copy-to-clipboard';
  import { isModifiedClick } from '$lib/utilities/is-modified-click';
  import { combineQueries } from '$lib/utilities/query/combine-queries';
  import { toListWorkflowFilters } from '$lib/utilities/query/to-list-workflow-filters';
  import { sortAlphabetically } from '$lib/utilities/sort-alphabetically';
  import { updateQueryParameters } from '$lib/utilities/update-query-parameters';

  import SavedViewsMenu from './saved-views-menu.svelte';
  import ViewModal from './view-modal.svelte';

  interface Props {
    filters: Writable<SearchAttributeFilter[]>;
    savedQueries: Writable<Record<string, SavedQuery[]>>;
    systemViews: SavedQuery[];
    defaultView: SavedQuery;
    maxQueries?: number;
    searchAttributes: Readable<SearchAttributes>;
    id: string;
  }

  let {
    filters,
    savedQueries,
    systemViews,
    defaultView,
    maxQueries = MAX_SAVED_QUERIES,
    searchAttributes,
    id,
  }: Props = $props();

  let activeQueryView: SavedQuery | undefined = $state();
  let addedSystemViewId: string | undefined = $state();
  let addedSystemViewBase = $state('');
  let addedSystemViewQuery = $state('');
  let saveViewModalOpen = $state(false);
  let editViewModalOpen = $state(false);
  let pendingQueryTarget: string | undefined = $state();

  const query = $derived(page.url.searchParams.get('query') || '');
  const savedQueryParam = page.url.searchParams.get('savedQuery');
  const namespace = $derived(page.params.namespace);

  const maxViewsReached = $derived(
    $savedQueries?.[namespace]?.length >= maxQueries,
  );

  const namespaceSavedQueries = $derived(
    sortAlphabetically($savedQueries?.[namespace] || [], (q) => q.name),
  );
  const lastViewedSavedQueryId = $derived(
    $lastViewedSavedQueryIds[id]?.[namespace],
  );
  const lastViewedSavedQuery = $derived(
    namespaceSavedQueries.find((view) => view.id === lastViewedSavedQueryId),
  );
  const systemQueryView = $derived(
    (query && systemViews.find((q) => q.query === query)) ||
      (!query && defaultView),
  );
  const savedQueryView = $derived(
    query && namespaceSavedQueries.find((q) => q.query === query),
  );
  const savedQueryViewWithSystemView = $derived(
    query &&
      namespaceSavedQueries.find(
        (saved) =>
          saved.query &&
          systemViews.some(
            (system) =>
              system.query &&
              query === combineQueries(saved.query, system.query),
          ),
      ),
  );
  const unsavedView: SavedQuery = $derived({
    id: 'unsaved',
    name: translate('common.unsaved-view'),
    query,
    Icon: IconBookmark,
    badge: translate('common.unsaved'),
    type: 'system',
    active: true,
  });
  const unsavedQuery = $derived(query && activeQueryView?.id === 'unsaved');
  const activeUserView = $derived(
    activeQueryView?.type === 'user' ? activeQueryView : undefined,
  );
  const systemViewBaseQuery = $derived(activeUserView?.query ?? '');
  const onCustomView = $derived(
    Boolean(activeUserView) || Boolean(unsavedQuery),
  );
  const addedSystemView = $derived(
    addedSystemViewId && addedSystemViewQuery === query
      ? addedSystemViewId
      : undefined,
  );
  const narrowsActiveView = (view: SavedQuery) =>
    view.type === 'system' && view.id !== defaultView.id;
  const isSystemViewActive = (view: SavedQuery) =>
    narrowsActiveView(view)
      ? addedSystemView === view.id ||
        query === combineQueries(systemViewBaseQuery, view.query)
      : query === view.query;
  const activeUserViewDirty = $derived(
    Boolean(activeUserView) &&
      Boolean(query) &&
      activeUserView?.query !== query,
  );
  const lastViewedSavedQueryDirty = $derived(
    activeUserViewDirty && activeUserView?.id === lastViewedSavedQuery?.id,
  );

  const rememberLastViewedSavedQuery = (view: SavedQuery) => {
    if (view.type !== 'user') return;

    const savedQueryIds = $lastViewedSavedQueryIds[id] ?? {};
    if (savedQueryIds[namespace] === view.id) return;

    $lastViewedSavedQueryIds = {
      ...$lastViewedSavedQueryIds,
      [id]: {
        ...savedQueryIds,
        [namespace]: view.id,
      },
    };
  };

  const forgetLastViewedSavedQuery = () => {
    const savedQueryIds = $lastViewedSavedQueryIds[id];
    if (!savedQueryIds?.[namespace]) return;

    const remainingSavedQueryIds = { ...savedQueryIds };
    delete remainingSavedQueryIds[namespace];

    const nextLastViewedSavedQueryIds = { ...$lastViewedSavedQueryIds };
    if (Object.keys(remainingSavedQueryIds).length) {
      nextLastViewedSavedQueryIds[id] = remainingSavedQueryIds;
    } else {
      delete nextLastViewedSavedQueryIds[id];
    }

    $lastViewedSavedQueryIds = nextLastViewedSavedQueryIds;
  };

  const setSavedQueryView = (view: SavedQuery) => {
    activeQueryView = view;
    rememberLastViewedSavedQuery(view);
  };

  onMount(() => {
    if (savedQueryParam) {
      const queryToSave = {
        name: savedQueryParam,
        query,
        id: Date.now().toString(),
        type: 'user',
      };

      if (!$savedQueries[namespace]) $savedQueries[namespace] = [];

      if (!maxViewsReached) {
        $savedQueries[namespace] = [...$savedQueries[namespace], queryToSave];
        rememberLastViewedSavedQuery(queryToSave);
      }

      activeQueryView = queryToSave;
      const url = new URL(page.url);
      url.searchParams.delete('savedQuery');
      goto(url);
    } else if (savedQueryView) {
      setSavedQueryView(savedQueryView);
    } else if (savedQueryViewWithSystemView) {
      setSavedQueryView(savedQueryViewWithSystemView);
    } else if (systemQueryView) {
      activeQueryView = systemQueryView;
    } else if (query) {
      activeQueryView = unsavedView;
    }
  });

  $effect(() => {
    if (pendingQueryTarget !== undefined) {
      if (query === pendingQueryTarget) pendingQueryTarget = undefined;
      return;
    }

    if (!query && activeQueryView?.id !== defaultView.id) {
      activeQueryView = defaultView;
      return;
    }

    if (activeQueryView?.type === 'system') {
      if (query && activeQueryView.query !== query) {
        if (savedQueryView) {
          setSavedQueryView(savedQueryView);
        } else if (savedQueryViewWithSystemView) {
          setSavedQueryView(savedQueryViewWithSystemView);
        } else if (systemQueryView) {
          activeQueryView = systemQueryView;
        } else {
          activeQueryView = unsavedView;
        }
      }
    }
  });

  $effect(() => {
    if (
      namespaceSavedQueries.length &&
      lastViewedSavedQueryId &&
      !lastViewedSavedQuery
    ) {
      forgetLastViewedSavedQuery();
    }
  });

  const viewHref = (view: SavedQuery) => {
    const url = new URL(page.url);
    if (view.query) {
      url.searchParams.set('query', view.query);
    } else {
      url.searchParams.delete('query');
    }
    url.searchParams.delete(currentPageKey);
    return `${url.pathname}${url.search}`;
  };

  const setActiveQueryView = (view: SavedQuery, event?: MouseEvent) => {
    if (isModifiedClick(event)) return;
    event?.preventDefault();

    rememberLastViewedSavedQuery(view);

    const removesActiveView =
      narrowsActiveView(view) && isSystemViewActive(view);
    const addsToActiveView =
      narrowsActiveView(view) && onCustomView && !removesActiveView;
    const baseQuery = addedSystemView ? addedSystemViewBase : query;
    const nextQuery = removesActiveView
      ? addedSystemView === view.id
        ? addedSystemViewBase
        : systemViewBaseQuery
      : addsToActiveView
        ? combineQueries(baseQuery, view.query)
        : view.query;
    const nextView = removesActiveView
      ? nextQuery
        ? activeQueryView
        : defaultView
      : addsToActiveView
        ? activeQueryView
        : view;

    if (nextView?.id === activeQueryView?.id && nextQuery === query) return;

    addedSystemViewId = addsToActiveView ? view.id : undefined;
    addedSystemViewBase = addsToActiveView ? baseQuery : '';
    addedSystemViewQuery = addsToActiveView ? nextQuery : '';

    activeQueryView = nextView;
    pendingQueryTarget = nextQuery || '';

    $filters = nextQuery
      ? toListWorkflowFilters(nextQuery, $searchAttributes)
      : [];

    updateQueryParameters({
      url: page.url,
      parameter: 'query',
      value: nextQuery,
      allowEmpty: true,
      clearParameters: [currentPageKey],
    });
  };

  const { copy, copied } = copyToClipboard();

  const handleCopy = (e: Event) => {
    if (activeQueryView) {
      const sharableViewUrl = new URL(page.url.href);
      sharableViewUrl.searchParams.set('savedQuery', activeQueryView.name);
      copy(e, sharableViewUrl.href);
    }
  };

  const onCreateView = (view: SavedQuery) => {
    if (!$savedQueries[namespace]) {
      $savedQueries[namespace] = [];
    }

    $savedQueries[namespace] = [...$savedQueries[namespace], view];
    setSavedQueryView(view);
  };

  const onSaveView = (view: SavedQuery) => {
    if (!$savedQueries[namespace]) {
      $savedQueries[namespace] = [];
    }

    if (view.id === activeQueryView?.id) {
      $savedQueries[namespace] = $savedQueries[namespace].map((q) =>
        q.id === view.id ? view : q,
      );
    } else {
      $savedQueries[namespace] = [...$savedQueries[namespace], view];
    }
    setSavedQueryView(view);
  };

  const onDuplicateView = () => {
    if (!activeUserView) return;

    const base = activeUserView.name.trim();
    const exists = (n: string) =>
      namespaceSavedQueries.some(
        (q) => q.type === 'user' && q.name.toLowerCase() === n.toLowerCase(),
      );

    let candidate = `${base}-copy`;
    let i = 2;
    while (exists(candidate)) {
      candidate = `${base}-copy-${i++}`;
    }

    onCreateView({
      id: Date.now().toString(),
      name: candidate,
      query,
      type: 'user',
    });
  };

  const onDeleteView = (view: SavedQuery) => {
    if (lastViewedSavedQueryId === view.id) {
      forgetLastViewedSavedQuery();
    }
    $savedQueries[namespace] = $savedQueries[namespace].filter(
      (q) => q?.id !== view.id,
    );
    $filters = [];
    activeQueryView = undefined;
    updateQueryParameters({
      url: page.url,
      parameter: 'query',
      value: '',
      allowEmpty: true,
      clearParameters: [currentPageKey],
    });
  };
</script>

<div
  class="flex flex-wrap items-center gap-x-3 gap-y-1 bg-surface-primary p-1.5 text-primary lg:flex-nowrap"
  role="group"
  aria-label={translate('common.saved-views')}
  data-testid="saved-views-bar"
>
  <div class="flex max-w-full shrink-0 flex-wrap items-center gap-1">
    {#each systemViews as view (view.id)}
      {@render queryButton({
        ...view,
        active: isSystemViewActive(view),
      })}
    {/each}
  </div>

  <div class="hidden h-6 shrink-0 border-l border-primary lg:block"></div>

  <div class="flex min-w-0 grow flex-wrap items-center gap-1 lg:flex-nowrap">
    <SavedViewsMenu
      {id}
      views={namespaceSavedQueries}
      activeView={activeQueryView}
      draftView={unsavedQuery ? unsavedView : undefined}
      {maxQueries}
      {viewHref}
      onSelect={setActiveQueryView}
    />

    {#if unsavedQuery}
      <div class="flex shrink-0 items-center gap-1">
        <Button
          size="xs"
          variant="ghost"
          disabled={maxViewsReached}
          data-testid="create-view-button"
          data-track-name="create-view-button"
          data-track-intent="action"
          data-track-text="create"
          onclick={() => {
            saveViewModalOpen = true;
          }}>{translate('common.save-as-new')}</Button
        >
      </div>
    {/if}

    {#if lastViewedSavedQuery}
      <Button
        variant="ghost"
        aria-label={translate('common.last-viewed-saved-view', {
          name: lastViewedSavedQuery.name,
        })}
        title={lastViewedSavedQuery.name}
        data-testid="last-viewed-saved-view"
        data-track-name="last-viewed-saved-view"
        data-track-intent="action"
        data-track-text={lastViewedSavedQuery.name}
        href={viewHref(lastViewedSavedQuery)}
        onclick={(event) => setActiveQueryView(lastViewedSavedQuery, event)}
        class={merge(
          'max-w-[240px]',
          lastViewedSavedQueryDirty && 'border-dashed border-tertiary',
        )}
        active={activeUserView?.id === lastViewedSavedQuery.id &&
          !lastViewedSavedQueryDirty}
        size="xs"
      >
        {@const Glyph = lastViewedSavedQuery.Icon || IconBookmark}
        <Glyph class="h-4 w-4 flex-shrink-0" />
        <span class="min-w-0 truncate font-normal"
          >{lastViewedSavedQuery.name}</span
        >
        {#if lastViewedSavedQueryDirty}
          {@render queryBadge({
            className: 'italic',
            content: translate('common.unsaved'),
          })}
        {/if}
      </Button>
    {/if}

    {#if activeUserView}
      <div class="flex shrink-0 items-center gap-1">
        {#if activeUserViewDirty}
          <Button
            size="xs"
            variant="primary"
            data-testid="save-view-button"
            data-track-name="save-view-button"
            data-track-intent="action"
            data-track-text="save"
            onclick={() => {
              onSaveView({
                ...activeUserView,
                query,
              });
            }}>{translate('common.save')}</Button
          >
        {/if}
        <Button
          size="xs"
          variant="ghost"
          data-testid="edit-view-button"
          data-track-name="edit-view-button"
          data-track-intent="action"
          data-track-text="edit"
          onclick={() => {
            editViewModalOpen = true;
          }}>{translate('common.edit')}</Button
        >
        <Button
          size="xs"
          variant="ghost"
          disabled={maxViewsReached}
          data-testid="duplicate-view-button"
          data-track-name="duplicate-view-button"
          data-track-intent="action"
          data-track-text="duplicate"
          onclick={onDuplicateView}>{translate('common.duplicate')}</Button
        >
        <Button
          LeadingIcon={$copied ? IconCheckmark : IconLink}
          aria-label={translate('common.share')}
          size="xs"
          variant="ghost"
          class="opacity-80"
          data-testid="share-view-button"
          data-track-name="share-view-button"
          data-track-intent="action"
          data-track-text="share"
          onclick={handleCopy}
          >{$copied
            ? translate('common.copied')
            : translate('common.share')}</Button
        >
      </div>
    {/if}
  </div>
</div>
<ViewModal
  id="{id}-save-view-modal"
  bind:open={saveViewModalOpen}
  {onCreateView}
  {savedQueries}
  {maxQueries}
/>
<ViewModal
  id="{id}-edit-view-modal"
  view={activeQueryView}
  bind:open={editViewModalOpen}
  {onSaveView}
  {onCreateView}
  {onDeleteView}
  {savedQueries}
  {maxQueries}
/>

{#snippet queryButton(view: SavedQuery)}
  {@const label =
    view.count != undefined ? `${view.name} • ${view.count}` : view.name}
  <Tooltip
    text={view.tooltip ? `${label} — ${view.tooltip}` : label}
    top
    usePortal
    tooltipClass={view.tooltip ? 'max-w-[280px]' : 'max-w-[280px] xl:hidden'}
  >
    <Button
      variant="ghost"
      data-testid={view.type === 'system'
        ? view.id
        : view.name.toLowerCase().replace(/\s+/g, '-')}
      data-track-name={view.type === 'system'
        ? 'system-query-button'
        : 'user-query-button'}
      data-track-intent="action"
      data-track-text={view.name}
      href={viewHref(view)}
      onclick={(event) => setActiveQueryView(view, event)}
      class="max-w-[240px]"
      active={view.active}
      disabled={view.disabled}
      size="xs"
    >
      {@const Glyph = view.Icon || IconBookmark}
      <Glyph class="h-4 w-4 flex-shrink-0" />
      <span class="truncate font-normal max-xl:sr-only xl:inline-block"
        >{view.name}</span
      >
      {#if view.badge}
        {@render queryBadge({
          className: 'italic',
          content: view.badge,
        })}
      {/if}
      {#if view.count != undefined}
        {@render queryBadge({
          className: `font-mono ${view.count > 0 ? 'bg-surface-danger text-danger' : 'bg-surface-information text-information'}`,
          content: view.count,
        })}
      {/if}
    </Button>
  </Tooltip>
{/snippet}

{#snippet queryBadge({
  className,
  content,
}: {
  className?: ClassNameValue;
  content: string | number;
})}
  <span
    class={merge(
      'flex shrink-0 items-center rounded-full bg-surface-tertiary px-2 py-0.5 text-xs font-medium text-primary',
      className,
    )}
  >
    <span class="max-w-16 truncate">{content}</span>
  </span>
{/snippet}
