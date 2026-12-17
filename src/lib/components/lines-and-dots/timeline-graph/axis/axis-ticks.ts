import { formatDistanceAbbreviated } from '$lib/utilities/format-time';

import type { ScaledSegment } from '../scale/timeline-scale.svelte';

type AxisSegment = Pick<
  ScaledSegment,
  'startTimeMs' | 'endTimeMs' | 'startPx' | 'endPx' | 'isCollapsed'
>;

export interface AxisTick {
  /** In scale px. */
  px: number;
  /** Time since the axis origin. */
  offsetMs: number;
}

export interface AxisTicks {
  stepMs: number;
  ticks: AxisTick[];
}

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const ROUND_STEPS_MS = [
  1,
  2,
  5,
  10,
  20,
  50,
  100,
  200,
  500,
  SECOND,
  2 * SECOND,
  5 * SECOND,
  10 * SECOND,
  15 * SECOND,
  30 * SECOND,
  MINUTE,
  2 * MINUTE,
  5 * MINUTE,
  10 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
];

/** The smallest round time step that is at least `minStepMs`. */
export function getRoundStepMs(minStepMs: number): number {
  const roundStep = ROUND_STEPS_MS.find((stepMs) => stepMs >= minStepMs);
  if (roundStep !== undefined) {
    return roundStep;
  }
  for (let days = 2; ; days *= 10) {
    for (const multiplier of [1, 2.5, 5]) {
      const stepMs = DAY * days * multiplier;
      if (stepMs >= minStepMs) {
        return stepMs;
      }
    }
  }
}

/**
 * Ticks at round offsets from `originMs`, at least `minTickSpacingPx` apart.
 * Expanded segments share one ms-per-px rate, which sets the step. Collapsed
 * segments get no ticks, and neither does the origin itself.
 */
export function getAxisTicks(
  segments: readonly AxisSegment[],
  originMs: number,
  minTickSpacingPx: number,
): AxisTicks {
  const rateSegment = segments.find(
    (segment) => !segment.isCollapsed && segment.endPx > segment.startPx,
  );
  if (!rateSegment) {
    return { stepMs: 0, ticks: [] };
  }

  const msPerPx =
    (rateSegment.endTimeMs - rateSegment.startTimeMs) /
    (rateSegment.endPx - rateSegment.startPx);
  const stepMs = getRoundStepMs(msPerPx * minTickSpacingPx);

  const ticks: AxisTick[] = [];
  for (const segment of segments) {
    if (segment.isCollapsed || segment.endPx <= segment.startPx) {
      continue;
    }
    const firstStep = Math.ceil((segment.startTimeMs - originMs) / stepMs);
    for (
      let offsetMs = Math.max(firstStep, 1) * stepMs;
      originMs + offsetMs < segment.endTimeMs;
      offsetMs += stepMs
    ) {
      const px =
        segment.startPx + (originMs + offsetMs - segment.startTimeMs) / msPerPx;
      ticks.push({ px, offsetMs });
    }
  }
  return { stepMs, ticks };
}

const getSecondDecimals = (stepMs: number): number => {
  if (stepMs >= 100) {
    return 1;
  }
  if (stepMs >= 10) {
    return 2;
  }
  return 3;
};

/**
 * Labels one tick in a unit shared by the whole axis: milliseconds when the
 * axis is under a second, decimal seconds when the step is under a second,
 * and whole units otherwise.
 */
export function formatAxisLabel(
  offsetMs: number,
  { stepMs, maxOffsetMs }: { stepMs: number; maxOffsetMs: number },
): string {
  if (maxOffsetMs < SECOND) {
    return `${offsetMs}ms`;
  }
  if (stepMs < SECOND) {
    return `${(offsetMs / SECOND).toFixed(getSecondDecimals(stepMs))}s`;
  }
  return formatDistanceAbbreviated({
    start: new Date(0),
    end: new Date(offsetMs),
  });
}
