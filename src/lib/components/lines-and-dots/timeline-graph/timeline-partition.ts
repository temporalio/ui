/** Satisfied by both EventGroup and LazyGroup, so neither needs building. */
type PartitionableGroup = {
  isPending: boolean;
  initialEvent: { id: string };
};

export type TimelineGroupPartition<T> = { pending: T[]; rest: T[] };

/**
 * Splits groups into the pending ones the timeline lifts to one end and the
 * rest, each side keeping event-ID order.
 *
 * Once loaded, every open group is pending. While loading, only an open group
 * at or after `descMinId` (the part the descending cursor has covered) is
 * pending: one before it may just be missing its later events, and lifting it
 * would make it jump once they arrive. With no descending page yet
 * (`descMinId` 0) nothing is pending.
 */
export const partitionTimelineGroups = <T extends PartitionableGroup>(
  groups: T[],
  loaded: boolean,
  descMinId: number,
): TimelineGroupPartition<T> => {
  if (!loaded && !descMinId) {
    return { pending: [], rest: groups };
  }

  const pending: T[] = [];
  const rest: T[] = [];
  for (const group of groups) {
    const isActivePending =
      group.isPending && (loaded || Number(group.initialEvent.id) >= descMinId);
    (isActivePending ? pending : rest).push(group);
  }
  return { pending, rest };
};

/**
 * Pending groups go at the top of the screen: first in ascending order, last in
 * descending order, which the timeline draws bottom-up.
 */
export const joinTimelineGroupPartition = <T>(
  { pending, rest }: TimelineGroupPartition<T>,
  reverseSort: boolean,
): T[] => (reverseSort ? [...rest, ...pending] : [...pending, ...rest]);

export const getTimelineGroups = <T extends PartitionableGroup>(
  groups: T[],
  reverseSort: boolean,
  loaded: boolean,
  descMinId: number,
): T[] =>
  joinTimelineGroupPartition(
    partitionTimelineGroups(groups, loaded, descMinId),
    reverseSort,
  );
