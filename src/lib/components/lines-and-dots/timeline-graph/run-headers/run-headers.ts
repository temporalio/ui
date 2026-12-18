import type { WorkflowExecution } from '$lib/types/workflows';
import { getValidTimeMs } from '$lib/utilities/format-time';

import type { RunHeaderPlacement } from '../layout/timeline-layout';
import type { TimelineScale } from '../scale/timeline-scale.svelte';
import type { TimelineRun } from '../source/timeline-run';

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow'>;
type Projection = Pick<TimelineScale, 'project'>;

export interface RunHeader {
  runId: string;
  workflow: WorkflowExecution;
  startPx: number;
  endPx: number;
  y: number;
  headingTop: number | null;
}

/**
 * The oldest Run starts at the timeline's start and the newest ends at its
 * end. Others span start to close, leaving the time between Runs empty.
 * Headers come in on-screen order.
 */
export function getRunHeaders(
  runs: readonly AxisRun[],
  placements: readonly RunHeaderPlacement[],
  scale: Projection,
  widthPx: number,
): RunHeader[] {
  const startPxs = runs.map((run, index) => {
    if (index === 0) {
      return 0;
    }
    const startMs = getValidTimeMs(run.workflow.startTime);
    return startMs === undefined ? undefined : scale.project(startMs);
  });

  const spanByRunId = new Map<
    string,
    { workflow: WorkflowExecution; startPx: number; endPx: number }
  >();
  let previousEndPx = 0;
  for (const [index, run] of runs.entries()) {
    const startPx = startPxs[index] ?? previousEndPx;
    const nextStartPx = startPxs[index + 1] ?? widthPx;
    const isNewest = index === runs.length - 1;
    const endMs = getValidTimeMs(run.workflow.endTime);
    const endPx = Math.max(
      startPx,
      isNewest || endMs === undefined ? nextStartPx : scale.project(endMs),
    );
    previousEndPx = endPx;
    spanByRunId.set(run.runId, { workflow: run.workflow, startPx, endPx });
  }

  return placements.flatMap((placement) => {
    const span = spanByRunId.get(placement.runId);
    if (!span) {
      return [];
    }
    return [
      {
        runId: placement.runId,
        ...span,
        y: placement.y,
        headingTop: placement.headingTop,
      },
    ];
  });
}
