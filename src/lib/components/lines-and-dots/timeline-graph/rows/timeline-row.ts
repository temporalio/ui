import type { TimelineEventGroup } from '$lib/models/event-history/timeline-event-groups';
import type { LazyGroup } from '$lib/services/grouped-event-buffer';

declare const rowIdBrand: unique symbol;

/** Only `rowId()` makes one, so the compiler keeps it apart from other strings. */
export type RowId = string & { readonly [rowIdBrand]: true };

export const rowId = (runId: string, groupId: string): RowId =>
  `${runId}:${groupId}` as RowId;

abstract class TimelineRowBase<Group extends LazyGroup> implements LazyGroup {
  readonly id: RowId;
  readonly runId: string;
  readonly group: Group;

  constructor(runId: string, group: Group) {
    this.runId = runId;
    this.group = group;
    this.id = rowId(runId, group.id);
  }

  get version() {
    return this.group.version;
  }

  get eventCount() {
    return this.group.eventCount;
  }

  get initialEvent() {
    return this.group.initialEvent;
  }

  get lastEvent() {
    return this.group.lastEvent;
  }

  get category() {
    return this.group.category;
  }

  get classification() {
    return this.group.classification;
  }

  get finalClassification() {
    return this.group.finalClassification;
  }

  get isPending() {
    return this.group.isPending;
  }

  get pendingActivity() {
    return this.group.pendingActivity;
  }

  get pendingNexusOperation() {
    return this.group.pendingNexusOperation;
  }
}

export class GroupRow extends TimelineRowBase<LazyGroup> {
  readonly kind = 'group';
}

export class EventGroupRow extends TimelineRowBase<
  TimelineEventGroup<LazyGroup>
> {
  readonly kind = 'eventGroup';
}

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
        row = new GroupRow(runId, group);
        groupRows.set(group, row);
      }
      return row;
    },
    eventGroupRow: (eventGroup) => {
      let row = eventGroupRows.get(eventGroup);
      if (!row) {
        row = new EventGroupRow(runId, eventGroup);
        eventGroupRows.set(eventGroup, row);
      }
      return row;
    },
  };
}
