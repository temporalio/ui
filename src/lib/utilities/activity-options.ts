import type { ActivityOptions } from '$lib/types';

export type DurationLike =
  | string
  | { seconds?: string | number | null; nanos?: number | null }
  | null
  | undefined;

export type TaskQueueLike =
  | string
  | { name?: string | null }
  | null
  | undefined;

/**
 * The HTTP API sends durations as protojson seconds strings ('10s'); the proto
 * types describe them as `{seconds, nanos}`. Accept both.
 */
export const durationSeconds = (duration: DurationLike): number | undefined => {
  if (duration === null || duration === undefined || duration === '') {
    return undefined;
  }

  if (typeof duration === 'object') {
    const seconds = Number(duration.seconds ?? 0);
    const nanos = Number(duration.nanos ?? 0);
    if (!Number.isFinite(seconds) || !Number.isFinite(nanos)) return undefined;
    return seconds + nanos / 1e9;
  }

  const seconds = Number(String(duration).replace(/s$/, ''));
  return Number.isFinite(seconds) ? seconds : undefined;
};

/**
 * Options carry `{name}`, the scheduled event carries `{name, kind}`, and
 * `simplifyAttributes` collapses a name-only queue to a bare string. Accept all
 * three so a caller passing either shape compares correctly.
 */
export const normalizeTaskQueue = (
  taskQueue: TaskQueueLike,
): string | undefined => {
  const name = typeof taskQueue === 'string' ? taskQueue : taskQueue?.name;
  return name ? String(name) : undefined;
};

/**
 * Whether an ActivityOptions blob carries real values. The server returns the
 * complete current options, so an options blob with no task queue is an
 * unpopulated stub.
 */
export const hasPopulatedActivityOptions = (
  options: ActivityOptions | null | undefined,
): boolean =>
  Boolean(options && normalizeTaskQueue(options.taskQueue as TaskQueueLike));
