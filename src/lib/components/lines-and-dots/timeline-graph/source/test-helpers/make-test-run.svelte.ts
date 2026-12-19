import { onTestFinished } from 'vitest';

import { createGroupedEventBuffer } from '$lib/services/grouped-event-buffer';
import { EventBufferView } from '$lib/services/grouped-event-buffer.svelte';
import {
  makeActivityGroup,
  makeActivityScheduled,
  makeTimerGroup,
  makeTimerStarted,
  makeWorkflowStarted,
  makeWorkflowTaskGroup,
} from '$lib/services/test-helpers/synthetic-events';
import type { HistoryEvent } from '$lib/types/events';
import type { WorkflowExecution } from '$lib/types/workflows';

import { iso } from '../../test-helpers/time';
import type { RowFilters, SelectedEventGroup } from '../timeline-rows';
import type { TimelineRun, TimelineRunStatus } from '../timeline-run';
import { TimelineSource } from '../timeline-source.svelte';

/** Groups 5 (activity) and 8 (timer), both closed. */
export const closedRunEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  ...makeActivityGroup(5),
  ...makeTimerGroup(8),
];

/** Groups 5 (activity, no pending metadata), 6 (timer) and 8 (open timer). */
export const openRunEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  makeActivityScheduled(5),
  ...makeTimerGroup(6),
  makeTimerStarted(8),
];

/**
 * A Run loaded from both ends: group 5 from the ascending cursor, timer groups
 * 100 and 102 from the descending cursor.
 */
export const splitLoadEvents = (): HistoryEvent[] => [
  makeWorkflowStarted(1),
  ...makeWorkflowTaskGroup(2),
  ...makeActivityGroup(5),
  ...makeTimerGroup(100),
  ...makeTimerGroup(102),
];

const inEventGroup = (event: HistoryEvent, id: string): HistoryEvent =>
  ({ ...event, eventGroupMarkers: [{ label: { id } }] }) as HistoryEvent;

/** Activity 5, timer 8 and pending timer 11, all in event group A. */
export const pendingEventGroupEvents = (): HistoryEvent[] => {
  const [activityScheduled, ...activityRest] = makeActivityGroup(5);
  const [timerStarted, timerFired] = makeTimerGroup(8);
  return [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    inEventGroup(activityScheduled, 'A'),
    ...activityRest,
    inEventGroup(timerStarted, 'A'),
    timerFired,
    inEventGroup(makeTimerStarted(11), 'A'),
  ];
};

/** Activity 5 in `activityGroup` and timer 8 in `timerGroup`, when given. */
export const groupedRunEvents = ({
  activityGroup,
  timerGroup,
}: {
  activityGroup?: string;
  timerGroup?: string;
}): HistoryEvent[] => {
  const [activityScheduled, ...activityRest] = makeActivityGroup(5);
  const [timerStarted, timerFired] = makeTimerGroup(8);
  return [
    makeWorkflowStarted(1),
    ...makeWorkflowTaskGroup(2),
    activityGroup
      ? inEventGroup(activityScheduled, activityGroup)
      : activityScheduled,
    ...activityRest,
    timerGroup ? inEventGroup(timerStarted, timerGroup) : timerStarted,
    timerFired,
  ];
};

export const withEventTime = (
  event: HistoryEvent,
  offsetMs: number,
): HistoryEvent => ({ ...event, eventTime: iso(offsetMs) }) as HistoryEvent;

/** Spaces the events one second apart, starting at `startOffsetMs`. */
export const eventsFrom = (
  startOffsetMs: number,
  events: HistoryEvent[],
): HistoryEvent[] =>
  events.map((event, index) =>
    withEventTime(event, startOffsetMs + index * 1_000),
  );

export const loading = (
  descMinId: number,
  totalExpectedEvents: number,
): TimelineRunStatus => ({ kind: 'loading', descMinId, totalExpectedEvents });

/** A TimelineRun over a real GroupedEventBuffer, disposed after the test. */
export function makeTestRun(
  runId: string,
  events: HistoryEvent[],
  initialStatus: TimelineRunStatus = { kind: 'loaded' },
) {
  const buffer = createGroupedEventBuffer();
  buffer.reset(events.length);
  for (const event of events) {
    buffer.ingestHistoryEvent(event);
  }
  const history = new EventBufferView(buffer);
  onTestFinished(() => history.dispose());

  let status = $state.raw(initialStatus);
  const run: TimelineRun = {
    runId,
    workflow: { id: 'workflow', runId } as unknown as WorkflowExecution,
    identity: { namespace: 'default', workflowId: 'workflow', runId },
    get status() {
      return status;
    },
    history,
    resume: () => {},
  };

  return {
    run,
    buffer,
    setStatus: (next: TimelineRunStatus) => {
      status = next;
    },
  };
}

type SourceSettings = {
  reverseSort?: boolean;
  filters?: Partial<RowFilters>;
  eventGroupsVisible?: boolean;
  selection?: SelectedEventGroup;
};

/** A TimelineSource whose inputs the test can change, disposed after it. */
export function makeSource(
  initialRuns: TimelineRun[],
  initial: SourceSettings = {},
) {
  let runs = $state.raw(initialRuns);
  let reverseSort = $state(initial.reverseSort ?? false);
  const filters: RowFilters = {
    eventTypes: undefined,
    failedOrPendingOnly: false,
    eventGroupKeys: [],
    ...initial.filters,
  };
  let eventGroupsVisible = $state(initial.eventGroupsVisible ?? false);
  let selection = $state.raw(initial.selection);

  let source!: TimelineSource;
  onTestFinished(
    $effect.root(() => {
      source = new TimelineSource({
        getRuns: () => runs,
        getFilters: () => filters,
        getReverseSort: () => reverseSort,
        getEventGroupsVisible: () => eventGroupsVisible,
        getEventGroupSelection: () => selection,
      });
    }),
  );

  return {
    source,
    setRuns: (next: TimelineRun[]) => {
      runs = next;
    },
    setReverseSort: (next: boolean) => {
      reverseSort = next;
    },
    setEventGroupsVisible: (next: boolean) => {
      eventGroupsVisible = next;
    },
    setSelection: (next: SelectedEventGroup | undefined) => {
      selection = next;
    },
  };
}

export const rowIds = (source: TimelineSource): string[] =>
  source.rows.map((row) => row.id);

export const gapsOf = (source: TimelineSource) =>
  source.runSections.flatMap(({ runId, gap }) =>
    gap ? [{ runId, ...gap }] : [],
  );
