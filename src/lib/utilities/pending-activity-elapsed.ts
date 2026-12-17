import { formatDistance, getValidTimeMs, type ValidTime } from './format-time';

export type PendingActivityElapsed = {
  /** Time since the current attempt started (or, while it waits, since the previous attempt completed). */
  currentAttempt: string;
  /** Time since the activity was first scheduled. */
  total: string;
};

type ElapsedActivity = {
  lastStartedTime?: ValidTime | null;
  lastAttemptCompleteTime?: ValidTime | null;
};

const distance = (
  start: ValidTime | undefined | null,
  now: ValidTime,
): string => {
  const startMs = getValidTimeMs(start);
  const nowMs = getValidTimeMs(now);
  if (startMs === undefined || nowMs === undefined || startMs > nowMs) {
    return '';
  }
  return formatDistance({ start, end: now });
};

/**
 * Elapsed times for the Pending Activity view, split into the current
 * attempt's elapsed time and the total elapsed time across all attempts.
 * Previously only the total was visible, and users mistook it for the
 * current attempt's time when judging StartToClose.
 *
 * `firstScheduledTime` is the ActivityTaskScheduled event's raw `eventTime`:
 * the moment the activity was first scheduled. The pending activity's own
 * `scheduledTime` is when the current or next attempt is scheduled, so it is
 * not a stand-in for it; without the scheduled event the total is left empty.
 *
 * `now` should be the workflow's current time so time-skipped workflows are
 * measured against virtual time rather than the browser clock.
 */
export const getPendingActivityElapsed = (
  activity: ElapsedActivity,
  firstScheduledTime?: ValidTime | null,
  now: ValidTime = new Date(),
): PendingActivityElapsed => {
  const lastStartedMs = getValidTimeMs(activity.lastStartedTime);
  const lastCompleteMs = getValidTimeMs(activity.lastAttemptCompleteTime);

  // A start later than the last completion means an attempt is running,
  // whatever state it is in (Started, CancelRequested, PauseRequested, ...).
  const runningAttemptStart =
    lastStartedMs !== undefined &&
    (lastCompleteMs === undefined || lastStartedMs > lastCompleteMs)
      ? activity.lastStartedTime
      : undefined;
  const currentAttemptStart =
    runningAttemptStart ??
    activity.lastAttemptCompleteTime ??
    firstScheduledTime;

  return {
    currentAttempt: distance(currentAttemptStart, now),
    total: distance(firstScheduledTime, now),
  };
};
