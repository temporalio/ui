import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type { LazyGroup } from '$lib/services/grouped-event-buffer';

declare const rowIdBrand: unique symbol;

/** Only `rowId()` makes one, so the compiler keeps it apart from other strings. */
export type RowId = string & { readonly [rowIdBrand]: true };

export const rowId = (runId: string, groupId: string): RowId =>
  `${runId}:${groupId}` as RowId;

export type GroupRow = {
  readonly kind: 'group';
  readonly id: RowId;
  readonly runId: string;
  readonly group: LazyGroup;
};

export type EventGroupRow = {
  readonly kind: 'eventGroup';
  readonly id: RowId;
  readonly runId: string;
  readonly group: TimelineEventGroup<LazyGroup>;
};

export type TimelineRow = GroupRow | EventGroupRow;

export type RowFactory = {
  groupRow: (group: LazyGroup) => GroupRow;
  eventGroupRow: (eventGroup: TimelineEventGroup<LazyGroup>) => EventGroupRow;
};

export function createRowFactory(runId: string): RowFactory {
  const groupRows = new WeakMap<LazyGroup, GroupRow>();
  const eventGroupRows = new WeakMap<
    TimelineEventGroup<LazyGroup>,
    EventGroupRow
  >();

  return {
    groupRow: (group) => {
      let row = groupRows.get(group);
      if (!row) {
        row = { kind: 'group', id: rowId(runId, group.id), runId, group };
        groupRows.set(group, row);
      }
      return row;
    },
    eventGroupRow: (eventGroup) => {
      let row = eventGroupRows.get(eventGroup);
      if (!row) {
        row = {
          kind: 'eventGroup',
          id: rowId(runId, eventGroup.id),
          runId,
          group: eventGroup,
        };
        eventGroupRows.set(eventGroup, row);
      }
      return row;
    },
  };
}
