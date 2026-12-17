import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type { LazyGroup } from '$lib/services/grouped-event-buffer';

declare const rowIdBrand: unique symbol;

/** Event IDs restart in every Run, so rows are keyed by Run and group ID. */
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

export function createRowFactory(runId: string) {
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
    groupRow: (group: LazyGroup): GroupRow =>
      cached(group, () => ({
        kind: 'group',
        id: rowId(runId, group.id),
        runId,
        group,
      })),
    eventGroupRow: (eventGroup: TimelineEventGroup<LazyGroup>): EventGroupRow =>
      cached(eventGroup, () => ({
        kind: 'eventGroup',
        id: rowId(runId, eventGroup.id),
        runId,
        group: eventGroup,
      })),
  };
}
