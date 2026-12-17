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
  const rows = new WeakMap<object, TimelineRow>();
  const cached = <Row extends TimelineRow>(
    group: Row['group'],
    create: () => Row,
  ): Row => {
    let row = rows.get(group) as Row | undefined;
    if (!row) {
      row = create();
      rows.set(group, row);
    }
    return row;
  };

  return {
    groupRow: (group) =>
      cached(group, () => ({
        kind: 'group',
        id: rowId(runId, group.id),
        runId,
        group,
      })),
    eventGroupRow: (eventGroup) =>
      cached(eventGroup, () => ({
        kind: 'eventGroup',
        id: rowId(runId, eventGroup.id),
        runId,
        group: eventGroup,
      })),
  };
}
