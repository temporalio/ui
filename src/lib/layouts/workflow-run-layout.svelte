<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount, setContext, untrack } from 'svelte';

  import { page } from '$app/state';

  import WorkflowError from '$lib/components/workflow/workflow-error.svelte';
  import {
    HISTORY_CTX,
    type HistoryContext,
  } from '$lib/contexts/history-context';
  import CopyButton from '$lib/holocene/copyable/button.svelte';
  import SkeletonWorkflow from '$lib/holocene/skeleton/workflow.svelte';
  import { translate } from '$lib/i18n/translate';
  import WorkflowHeader from '$lib/layouts/workflow-header.svelte';
  import { throttleRefresh } from '$lib/services/events-service';
  import type { PauseHandle } from '$lib/services/fetch-bidirectional';
  import { fetchBidirectional } from '$lib/services/fetch-bidirectional';
  import {
    ingestHistoryEvent,
    reset as resetBuffer,
    setPendingMetadata,
  } from '$lib/services/grouped-event-buffer';
  import { eventBuffer } from '$lib/services/grouped-event-buffer.svelte';
  import { runLivePoll } from '$lib/services/live-poll';
  import { getPollers } from '$lib/services/pollers-service';
  import { getWorkflowMetadata } from '$lib/services/query-service';
  import { fetchWorkerCount } from '$lib/services/worker-service';
  import { fetchWorkflowWithRetry } from '$lib/services/workflow-service';
  import { resetLastDataEncoderSuccess } from '$lib/stores/data-encoder-config';
  import { eventFilterSort, type EventSortOrder } from '$lib/stores/event-view';
  import {
    fullEventHistory,
    pauseLiveUpdates,
    timelineEvents,
  } from '$lib/stores/events';
  import { workerCountEnabled } from '$lib/stores/workers';
  import {
    initialWorkflowRun,
    refresh,
    type RefreshAction,
    workflowRun,
  } from '$lib/stores/workflow-run';
  import type { NetworkError } from '$lib/types/global';
  import type { WorkflowExecution } from '$lib/types/workflows';
  import { copyToClipboard } from '$lib/utilities/copy-to-clipboard';
  import { decodePayloadAndParseDataToJSON } from '$lib/utilities/decode-payload';
  import { isRetryableError } from '$lib/utilities/is-retryable-error';
  import { stringifyWithBigInt } from '$lib/utilities/parse-with-big-int';
  import { routeForApi } from '$lib/utilities/route-for-api';
  import { shouldRefetchWorkflowRun } from '$lib/utilities/should-refetch-workflow-run';

  interface Props {
    children: Snippet;
    headerSnippet?: Snippet;
  }

  let { children, headerSnippet = undefined }: Props = $props();

  let namespace = $derived(page.params.namespace);
  let workflowId = $derived(page.params.workflow);
  let runId = $derived(page.params.run);
  let showJson = $derived(page.url.searchParams.has('json'));
  let workerHeartbeatsEnabled = $derived(
    !!page.data?.namespace?.namespaceInfo?.capabilities?.workerHeartbeats,
  );
  let workerCountEnabledForNamespace = $derived(
    workerHeartbeatsEnabled && $workerCountEnabled,
  );
  let fullJson = $derived({
    ...$workflowRun,
    eventHistory: eventBuffer.events,
  });

  let workflowError: NetworkError | null = $state(null);
  let refreshFailed = $state(false);
  let workflowRunController: AbortController;
  let workflowFetchAbortController: AbortController | null = null;
  let workflowRefreshAbortController: AbortController | null = null;
  let refreshInterval: ReturnType<typeof setInterval> | null = null;
  let livePollingController: AbortController | null = null;

  let fetchComplete = $state(false);
  let latestEventId = $state(0);
  let totalExpectedEvents = $state(0);
  let descMinId = $state(0);

  let _pauseHandle: PauseHandle | null = null;
  let _resumeRequested = false;
  let _lastPollToken = '';
  let _pollPaused = false;
  let _refetchSeq = 0;

  const ctx: HistoryContext = {
    get fetchComplete() {
      return fetchComplete;
    },
    get latestEventId() {
      return latestEventId;
    },
    get totalExpectedEvents() {
      return totalExpectedEvents;
    },
    get descMinId() {
      return descMinId;
    },
    resume() {
      if (_pauseHandle) {
        const h = _pauseHandle;
        _pauseHandle = null;
        _resumeRequested = false;
        h.resume();
      } else {
        _resumeRequested = true;
      }
    },
  };

  setContext(HISTORY_CTX, ctx);

  const { copy, copied } = copyToClipboard();

  const handleCopy = (e: Event) => {
    copy(e, stringifyWithBigInt(fullJson));
  };

  const decodeWorkflowUserMetadata = async (
    workflow: WorkflowExecution,
    ns: string,
    wfId: string,
    rId: string,
  ) => {
    const userMetadata = { summary: '', details: '' };
    try {
      if (workflow?.summary) {
        const decodedSummary = await decodePayloadAndParseDataToJSON(
          workflow.summary,
        );
        if (typeof decodedSummary === 'string') {
          userMetadata.summary = decodedSummary;
        }
      }
      if (workflow?.details) {
        const decodedDetails = await decodePayloadAndParseDataToJSON(
          workflow.details,
        );
        if (typeof decodedDetails === 'string') {
          userMetadata.details = decodedDetails;
        }
      }

      if (ns === namespace && wfId === workflowId && rId === runId) {
        $workflowRun = { ...$workflowRun, userMetadata };
      }
    } catch (e) {
      console.error('Error decoding user metadata', e);
    } finally {
      if (ns === namespace && wfId === workflowId && rId === runId) {
        $workflowRun = { ...$workflowRun, userMetadataLoading: false };
      }
    }
  };

  const startLivePoll = (
    ns: string,
    wfId: string,
    rId: string,
    startToken: string,
  ) => {
    livePollingController?.abort();
    const controller = new AbortController();
    livePollingController = controller;
    runLivePoll({
      route: routeForApi('events.ascending', {
        namespace: ns,
        workflowId: wfId,
      }),
      runId: rId,
      startToken,
      signal: controller.signal,
      onEvent: (ev) => {
        const isNew = ingestHistoryEvent(ev);
        if (isNew)
          latestEventId = Math.max(latestEventId, parseInt(ev.eventId));
        return isNew;
      },
    }).then((lastToken) => {
      _lastPollToken = lastToken;
      if (!controller.signal.aborted) livePollingController = null;
    });
  };

  const getWorkflowAndEventHistory = async (
    ns: string,
    wfId: string,
    rId: string,
  ) => {
    workflowFetchAbortController?.abort();
    const fetchAbortController = new AbortController();
    workflowFetchAbortController = fetchAbortController;

    const { workflow, error } = await fetchWorkflowWithRetry(
      { namespace: ns, workflowId: wfId, runId: rId },
      { signal: fetchAbortController.signal },
    );

    if (fetchAbortController.signal.aborted) {
      return;
    }

    if (error) {
      workflowError = error;
      return;
    }

    if (!workflow) return;

    // Render the workflow immediately and decode user metadata in the
    // background, so a slow codec server doesn't block the whole page.
    // The User Metadata tab shows a loader until decoding finishes.
    $workflowRun = { ...$workflowRun, workflow, userMetadataLoading: true };
    void decodeWorkflowUserMetadata(workflow, ns, wfId, rId);

    const { taskQueue } = workflow;
    const workers = await getPollers({ queue: taskQueue!, namespace: ns });

    $workflowRun = { ...$workflowRun, workers, workersLoaded: true };

    workflowRunController = new AbortController();

    const onWorkersRoute = page.url.pathname.endsWith('/workers');

    if (workerCountEnabledForNamespace && taskQueue && !onWorkersRoute) {
      const countController = workflowRunController;
      fetchWorkerCount(
        { namespace: ns, query: `TaskQueue="${taskQueue}"` },
        (input, init) =>
          fetch(input, { ...init, signal: countController.signal }),
      ).then(({ count }) => {
        if (!countController.signal.aborted && count !== undefined)
          $workflowRun.workerCount = count;
      });
    }

    if (workflow.isRunning && workers?.pollers?.length) {
      getWorkflowMetadata(
        { namespace: ns, workflow: { id: wfId, runId: rId } },
        workflowRunController.signal,
      ).then((metadata) => {
        $workflowRun.metadata = metadata;
      });
    }

    const historySize = parseInt(workflow.historyEvents ?? '0') || 0;
    resetBuffer(historySize);
    fetchComplete = false;
    _pauseHandle = null;

    // Start live poll immediately — concurrent with the bidirectional fetch.
    // Any events that arrive while the fetch is in progress are captured right
    // away rather than waiting for the full history to load first.
    // ingestHistoryEvent deduplicates events the bidirectional fetch also
    // delivers, so the two producers can write into the same store concurrently.
    // Skip if the user has already paused auto-refresh — the pause $effect
    // will restart from _lastPollToken when they unpause.
    if (workflow.isRunning && !$pauseLiveUpdates) {
      startLivePoll(ns, wfId, rId, '');
    }

    fetchBidirectional({
      namespace: ns,
      workflowId: wfId,
      runId: rId,
      signal: workflowRunController.signal,
      maximumPageSize: 1000,
      pauseAfterPages: 2,
      onProgress: (p) => {
        if (p.totalEstimated) totalExpectedEvents = p.totalEstimated;
        if (p.descMinId) descMinId = p.descMinId;
      },
      onPause: (handle) => {
        if (_resumeRequested) {
          _resumeRequested = false;
          handle.resume();
        } else {
          _pauseHandle = handle;
        }
      },
      onRawPage: (events) => {
        for (const event of events) {
          ingestHistoryEvent(event);
          const id = parseInt(event.eventId);
          if (id > latestEventId) latestEventId = id;
        }
      },
    })
      .then(() => {
        fetchComplete = true;
      })
      .catch((e: unknown) => {
        if (e instanceof Error && e.name !== 'AbortError') {
          workflowError = { message: e.message } as NetworkError;
        }
      });
  };

  const getOnlyWorkflowWithPendingActivities = async (
    refreshAction: RefreshAction,
    pause: boolean,
  ) => {
    const shouldFetch = shouldRefetchWorkflowRun({
      refresh: refreshAction,
      pauseLiveUpdates: pause,
      isRunning: $workflowRun?.workflow?.isRunning,
    });
    if (!shouldFetch) return;

    // The 10s poll and an action's refetch overlap, so a poll that started
    // before a mutation can resolve after it and write back a pre-mutation
    // snapshot. Only the newest request for the current run may land.
    const seq = ++_refetchSeq;
    const ns = namespace;
    const wfId = workflowId;
    const rId = runId;

    workflowRefreshAbortController?.abort();
    const refreshAbortController = new AbortController();
    workflowRefreshAbortController = refreshAbortController;

    const { workflow, error } = await fetchWorkflowWithRetry(
      { namespace: ns, workflowId: wfId, runId: rId },
      { signal: refreshAbortController.signal },
    );

    if (seq !== _refetchSeq) return;
    if (ns !== namespace || wfId !== workflowId || rId !== runId) return;

    if (error) {
      if ($workflowRun.workflow && isRetryableError(error)) {
        console.error('Failed to refresh workflow', error);
        refreshFailed = true;
        return;
      }
      workflowError = error;
      return;
    }
    refreshFailed = false;
    $workflowRun.workflow = workflow ?? null;
  };

  const abortAll = () => {
    if (workflowRunController) workflowRunController.abort();
    workflowFetchAbortController?.abort();
    workflowFetchAbortController = null;
    workflowRefreshAbortController?.abort();
    workflowRefreshAbortController = null;
    livePollingController?.abort();
    livePollingController = null;
  };

  // Pending metadata comes from the workflow run, not the history. The buffer
  // holds it and applies it as heads arrive, so this only pushes on a refresh.
  $effect(() => {
    setPendingMetadata(
      $workflowRun.workflow?.pendingActivities ?? [],
      $workflowRun.workflow?.pendingNexusOperations ?? [],
    );
  });

  $effect(() => {
    $fullEventHistory = eventBuffer.events;
  });

  const clearWorkflowData = () => {
    $timelineEvents = null;
    $workflowRun = initialWorkflowRun;
    $fullEventHistory = [];
    workflowError = null;
    fetchComplete = false;
    latestEventId = 0;
    totalExpectedEvents = 0;
    descMinId = 0;
    _pauseHandle = null;
    _resumeRequested = false;
    _lastPollToken = '';
    _pollPaused = false;
    _refetchSeq++;
    refreshFailed = false;
    abortAll();
    resetLastDataEncoderSuccess();
    if (refreshInterval) clearInterval(refreshInterval);
    refreshInterval = null;
  };

  // Clearing and refetching were separate effects on the same trigger, so
  // clear-before-fetch held only because Svelte runs effects in creation order
  // — reordering the declarations would have wiped each fetch.
  $effect(() => {
    const ns = namespace;
    const wfId = workflowId;
    const rId = runId;
    untrack(() => {
      clearWorkflowData();
      getWorkflowAndEventHistory(ns, wfId, rId);
    });
  });

  $effect(() => {
    const refreshValue = $refresh;
    const pause = $pauseLiveUpdates;
    untrack(() => {
      getOnlyWorkflowWithPendingActivities(refreshValue, pause);
    });
  });

  // Stop the live poll when the user pauses auto-refresh, and resume it from
  // the last cursor when they unpause. This avoids holding an open server
  // connection and accumulating events in liveGroups during a pause.
  $effect(() => {
    const paused = $pauseLiveUpdates;
    untrack(() => {
      if (paused && livePollingController) {
        _pollPaused = true;
        livePollingController.abort();
        livePollingController = null;
      } else if (!paused && _pollPaused && $workflowRun.workflow?.isRunning) {
        _pollPaused = false;
        startLivePoll(namespace, workflowId, runId, _lastPollToken);
      }
    });
  });

  onMount(() => {
    const sort = page.url.searchParams.get('sort');
    if (sort) $eventFilterSort = sort as EventSortOrder;
    refreshInterval = setInterval(() => {
      throttleRefresh();
    }, 10000);

    return () => {
      clearWorkflowData();
    };
  });
</script>

{#if showJson}
  <div
    class="relative h-auto whitespace-break-spaces break-words bg-surface-primary p-4"
  >
    <CopyButton
      copyIconTitle={translate('common.copy-icon-title')}
      copySuccessIconTitle={translate('common.copy-success-icon-title')}
      class="absolute right-1 top-1"
      onclick={handleCopy}
      copied={$copied}
    />
    {stringifyWithBigInt(fullJson, undefined, 2)}
  </div>
{:else if workflowError}
  <WorkflowError error={workflowError} />
{:else if !$workflowRun.workflow}
  <SkeletonWorkflow />
{:else}
  <WorkflowHeader {headerSnippet} {refreshFailed} />
  {@render children()}
{/if}
