import type { I18nKey } from '$lib/i18n';
import type {
  ActivityOptions,
  ActivityTaskScheduledEventAttributes,
} from '$lib/types';

import { type DurationLike, durationSeconds } from './activity-options';
import { formatDuration } from './format-time';

export type PendingActivityTimeout = {
  field:
    | 'scheduleToCloseTimeout'
    | 'scheduleToStartTimeout'
    | 'startToCloseTimeout'
    | 'heartbeatTimeout';
  label: I18nKey;
  /** Formatted duration, or '' when the timeout is not set. */
  formatted: string;
};

type TimeoutSource =
  | ActivityOptions
  | ActivityTaskScheduledEventAttributes
  | null
  | undefined;

/** A zero duration is the proto default, indistinguishable from unset. */
const formatTimeout = (duration: DurationLike): string => {
  const seconds = durationSeconds(duration);
  if (!seconds) return '';
  return formatDuration(`${seconds}s`);
};

const TIMEOUT_FIELDS: {
  field: PendingActivityTimeout['field'];
  label: I18nKey;
}[] = [
  {
    field: 'scheduleToCloseTimeout',
    label: 'workflows.schedule-to-close-timeout',
  },
  {
    field: 'scheduleToStartTimeout',
    label: 'workflows.schedule-to-start-timeout',
  },
  { field: 'startToCloseTimeout', label: 'workflows.start-to-close-timeout' },
  { field: 'heartbeatTimeout', label: 'activities.heartbeat-timeout' },
];

/**
 * All four activity timeouts for the Pending Activity view, including the
 * unset ones. An unset timeout formats as '' so the view can label it
 * "not set / unlimited" instead of hiding it. Returns [] when there is no
 * options source to read timeouts from.
 */
export const getPendingActivityTimeouts = (
  source: TimeoutSource,
): PendingActivityTimeout[] => {
  if (!source) return [];

  return TIMEOUT_FIELDS.map(({ field, label }) => ({
    field,
    label,
    formatted: formatTimeout(source[field] as DurationLike),
  }));
};
