import type { WorkflowExecution } from '$lib/types/workflows';
import { getValidTimeMs } from '$lib/utilities/format-time';

import type { RunHeaderPlacement } from '../layout/timeline-layout';
import type { TimelineRun } from '../rows/timeline-run';
import type { TimelineScale } from '../scale/timeline-scale.svelte';

type AxisRun = Pick<TimelineRun, 'runId' | 'workflow'>;
type Projection = Pick<TimelineScale, 'project'>;

type RowPlacement = Pick<RunHeaderPlacement, 'runId' | 'y'>;

/**
 * One Run's stretch of the workflow row, in scale px, on its Run's header row;
 * `y` is the row's center line.
 */
export interface RunRow {
  runId: string;
  workflow: WorkflowExecution;
  startPx: number;
  endPx: number;
  y: number;
}

const startPxOf = (run: AxisRun, scale: Projection): number | undefined => {
  const startMs = getValidTimeMs(run.workflow.startTime);
  return startMs === undefined ? undefined : scale.project(startMs);
};

/**
 * The oldest Run starts at the timeline's start and the newest ends at its
 * end. Every other Run spans its own start to close, so the time between Runs
 * is left empty. A Run without a header row is left out.
 */
export function getRunRows(
  runs: readonly AxisRun[],
  headers: readonly RowPlacement[],
  scale: Projection,
  widthPx: number,
): RunRow[] {
  const headerYByRunId = new Map(
    headers.map((header) => [header.runId, header.y]),
  );
  const startPxs = runs.map((run, index) =>
    index === 0 ? 0 : startPxOf(run, scale),
  );

  const rows: RunRow[] = [];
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
    const y = headerYByRunId.get(run.runId);
    if (y !== undefined) {
      rows.push({
        runId: run.runId,
        workflow: run.workflow,
        startPx,
        endPx,
        y,
      });
    }
  }
  return rows;
}
