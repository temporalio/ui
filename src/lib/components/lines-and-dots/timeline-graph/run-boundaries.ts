import type { WorkflowExecution } from '$lib/types/workflows';
import { validTimeToDate } from '$lib/utilities/format-time';
import type { Transition } from '$lib/workflow-execution-chain/run-strip/run-display';

import type { TimelineRun } from './timeline-run';

import type { TimelineScale } from './timeline-scale.svelte';

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow' | 'transition'>;
type Projection = Pick<TimelineScale, 'project'>;

/** One Run's stretch of the workflow row, in scale px. */
export interface RunSegment {
  runId: string;
  workflow: WorkflowExecution;
  startPx: number;
  endPx: number;
}

/** Where a Run after the first starts, in scale px. */
export interface RunBoundary {
  runId: string;
  px: number;
  transition: Transition | null;
}

const timeMsOf = (time: string | null | undefined): number | undefined =>
  time ? validTimeToDate(time).getTime() : undefined;

const startPxOf = (run: AxisRun, scale: Projection): number | undefined => {
  const startMs = timeMsOf(run.workflow.startTime);
  return startMs === undefined ? undefined : scale.project(startMs);
};

/**
 * A boundary inside a collapsed segment lands inside that segment, since the
 * scale still projects times there.
 */
export function getRunBoundaries(
  runs: readonly AxisRun[],
  scale: Projection,
): RunBoundary[] {
  const boundaries: RunBoundary[] = [];
  for (const run of runs.slice(1)) {
    const px = startPxOf(run, scale);
    if (px === undefined) {
      continue;
    }
    boundaries.push({ runId: run.runId, px, transition: run.transition });
  }
  return boundaries;
}

/**
 * The oldest Run starts at the timeline's start and the newest ends at its
 * end. Every other Run spans its own start to close, so the time between Runs
 * is left empty.
 */
export function getRunSegments(
  runs: readonly AxisRun[],
  scale: Projection,
  widthPx: number,
): RunSegment[] {
  const startPxs = runs.map((run, index) =>
    index === 0 ? 0 : startPxOf(run, scale),
  );

  const segments: RunSegment[] = [];
  for (const [index, run] of runs.entries()) {
    const startPx = startPxs[index] ?? segments.at(-1)?.endPx ?? 0;
    const nextStartPx = startPxs[index + 1] ?? widthPx;
    const isNewest = index === runs.length - 1;
    const endMs = timeMsOf(run.workflow.endTime);
    const endPx =
      isNewest || endMs === undefined ? nextStartPx : scale.project(endMs);
    segments.push({
      runId: run.runId,
      workflow: run.workflow,
      startPx,
      endPx: Math.max(startPx, endPx),
    });
  }
  return segments;
}
