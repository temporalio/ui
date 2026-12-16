import type { WorkflowExecution } from '$lib/types/workflows';
import { validTimeToDate } from '$lib/utilities/format-time';

import type { TimelineRun } from '../rows/timeline-run';
import type { TimelineScale } from '../scale/timeline-scale.svelte';

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow'>;
type Projection = Pick<TimelineScale, 'project'>;

/** One Run's stretch of the workflow row, in scale px. */
export interface AxisRunSegment {
  runId: string;
  workflow: WorkflowExecution;
  startPx: number;
  endPx: number;
}

const timeMsOf = (time: string | null | undefined): number | undefined =>
  time ? validTimeToDate(time).getTime() : undefined;

const startPxOf = (run: AxisRun, scale: Projection): number | undefined => {
  const startMs = timeMsOf(run.workflow.startTime);
  return startMs === undefined ? undefined : scale.project(startMs);
};

/**
 * The oldest Run starts at the timeline's start and the newest ends at its
 * end. Every other Run spans its own start to close, so the time between Runs
 * is left empty.
 */
export function getRunSegments(
  runs: readonly AxisRun[],
  scale: Projection,
  widthPx: number,
): AxisRunSegment[] {
  const startPxs = runs.map((run, index) =>
    index === 0 ? 0 : startPxOf(run, scale),
  );

  const segments: AxisRunSegment[] = [];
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
