import { describe, expect, it } from 'vitest';

import type { LazyGroup } from '$lib/services/grouped-event-buffer';
import type { WorkflowExecution } from '$lib/types/workflows';

import type { TimeSegment } from './types';
import { buildGroupSpans } from '../rows/group-spans';
import type { TimelineRun } from '../rows/timeline-run';

import { type ScaledSegment, TimelineScale } from './timeline-scale.svelte';
import { Timeline } from './timeline.svelte';
import { Viewport } from './viewport.svelte';

const T0 = Date.UTC(2022, 0, 1, 0, 0, 0);
const iso = (offsetMs: number): string => new Date(T0 + offsetMs).toISOString();

const groupBetween = (startOffsetMs: number, endOffsetMs: number): LazyGroup =>
  ({
    initialEvent: { eventTime: iso(startOffsetMs) },
    lastEvent: { eventTime: iso(endOffsetMs) },
    isPending: false,
  }) as unknown as LazyGroup;

// 0–5 idle, 20–60 idle (collapsible), 70–72 idle, 80–100 idle (collapsible).
const mixedGapGroups = () => [
  groupBetween(5_000, 20_000),
  groupBetween(60_000, 70_000),
  groupBetween(72_000, 80_000),
];

const keyOf = (startOffsetMs: number, endOffsetMs: number) =>
  `${T0 + startOffsetMs}-${T0 + endOffsetMs}`;

function makeScale({
  lazyGroups = mixedGapGroups(),
  endOffsetMs = 100_000,
  widthPx = 1_000,
  collapsedPx,
}: {
  lazyGroups?: LazyGroup[];
  endOffsetMs?: number;
  widthPx?: number;
  collapsedPx?: number;
} = {}) {
  const workflow = {
    executionTime: iso(0),
    startTime: iso(0),
    endTime: iso(endOffsetMs),
  } as unknown as WorkflowExecution;
  const run = { workflow } as unknown as TimelineRun;
  const timeline = new Timeline({
    getSource: () => ({
      runs: [run],
      firstEventTime: undefined,
      oldestRun: run,
      newestRun: run,
      groupSpans: buildGroupSpans(lazyGroups),
      loading: false,
    }),
    getCurrentTimeMs: () => T0 + endOffsetMs,
  });
  const viewport = new Viewport({ startTimeMs: 0, endTimeMs: 0, widthPx });
  const scale = new TimelineScale({
    timeline,
    viewport,
    getCollapsedPx: collapsedPx === undefined ? undefined : () => collapsedPx,
  });
  const collapse = (startOffsetMs: number, endOffsetMs: number) => {
    const key = keyOf(startOffsetMs, endOffsetMs);
    const segment = timeline.segments.find(
      (candidate: TimeSegment) => candidate.timespan.key === key,
    );
    if (!segment) {
      throw new Error(`No segment with key ${key}`);
    }
    timeline.toggleTimeSegment(segment);
  };
  return { timeline, viewport, scale, collapse };
}

const withScale = (
  options: Parameters<typeof makeScale>[0],
  run: (built: ReturnType<typeof makeScale>) => void,
) => {
  const cleanup = $effect.root(() => {
    run(makeScale(options));
  });
  cleanup();
};

const expectPx = (
  scale: TimelineScale,
  expectedPxByOffsetMs: [number, number][],
) => {
  for (const [offsetMs, expectedPx] of expectedPxByOffsetMs) {
    expect(scale.project(T0 + offsetMs), `project(${offsetMs})`).toBeCloseTo(
      expectedPx,
      6,
    );
  }
};

const expectTimes = (
  scale: TimelineScale,
  expectedOffsetMsByPx: [number, number][],
) => {
  for (const [px, expectedOffsetMs] of expectedOffsetMsByPx) {
    expect(scale.unproject(px) - T0, `unproject(${px})`).toBeCloseTo(
      expectedOffsetMs,
      6,
    );
  }
};

const describeEntries = (entries: ScaledSegment[]) =>
  entries.map((entry) => ({
    ...entry,
    startPx: Number(entry.startPx.toFixed(6)),
    endPx: Number(entry.endPx.toFixed(6)),
  }));

const expectContiguous = (scale: TimelineScale, widthPx: number) => {
  const entries = scale.segments;
  expect(entries[0].startPx).toBe(0);
  expect(entries.at(-1)?.endPx).toBeCloseTo(widthPx, 6);
  for (let index = 1; index < entries.length; index++) {
    expect(entries[index].startTimeMs).toBe(entries[index - 1].endTimeMs);
    expect(entries[index].startPx).toBeCloseTo(entries[index - 1].endPx, 6);
  }
};

describe('TimelineScale with nothing collapsed', () => {
  it('projects time linearly across the width and clamps outside the workflow', () => {
    withScale({}, ({ scale }) => {
      expectPx(scale, [
        [-1_000, 0],
        [0, 0],
        [2_500, 25],
        [5_000, 50],
        [20_000, 200],
        [40_000, 400],
        [71_000, 710],
        [100_000, 1_000],
        [120_000, 1_000],
      ]);
      expectTimes(scale, [
        [-5, 0],
        [0, 0],
        [400, 40_000],
        [710, 71_000],
        [1_000, 100_000],
        [1_200, 100_000],
      ]);
      expectContiguous(scale, 1_000);
    });
  });

  it('exposes collapsible idle gaps as expanded entries', () => {
    withScale({}, ({ scale }) => {
      expect(
        describeEntries(scale.segments.filter((entry) => entry.isCollapsible)),
      ).toEqual([
        {
          key: keyOf(20_000, 60_000),
          startTimeMs: T0 + 20_000,
          endTimeMs: T0 + 60_000,
          startPx: 200,
          endPx: 600,
          isCollapsed: false,
          isCollapsible: true,
        },
        {
          key: keyOf(80_000, 100_000),
          startTimeMs: T0 + 80_000,
          endTimeMs: T0 + 100_000,
          startPx: 800,
          endPx: 1_000,
          isCollapsed: false,
          isCollapsible: true,
        },
      ]);
      expect(scale.segments.filter((entry) => entry.isCollapsed)).toEqual([]);
    });
  });

  it('rescales when the viewport width changes', () => {
    withScale({}, ({ scale, viewport }) => {
      viewport.setSize(500, 0);
      expectPx(scale, [
        [40_000, 200],
        [100_000, 500],
      ]);
      expectTimes(scale, [[200, 40_000]]);
    });
  });
});

describe('TimelineScale with collapsed gaps', () => {
  it('gives a collapsed gap a fixed width and spreads the rest over the expanded duration', () => {
    withScale({}, ({ scale, collapse }) => {
      collapse(20_000, 60_000);
      const pxPerMs = 952 / 60_000;
      expectPx(scale, [
        [5_000, 5_000 * pxPerMs],
        [20_000, 20_000 * pxPerMs],
        [40_000, 20_000 * pxPerMs + 24],
        [60_000, 20_000 * pxPerMs + 48],
        [70_000, 30_000 * pxPerMs + 48],
        [80_000, 40_000 * pxPerMs + 48],
        [90_000, 50_000 * pxPerMs + 48],
        [100_000, 1_000],
      ]);
      expectTimes(scale, [
        [20_000 * pxPerMs + 24, 40_000],
        [30_000 * pxPerMs + 48, 70_000],
        [1_000, 100_000],
      ]);
      expectContiguous(scale, 1_000);
    });
  });

  it('marks collapsed entries and keeps other collapsible entries expanded', () => {
    withScale({}, ({ scale, collapse }) => {
      collapse(20_000, 60_000);
      const pxPerMs = 952 / 60_000;
      expect(
        describeEntries(scale.segments.filter((entry) => entry.isCollapsible)),
      ).toEqual(
        describeEntries([
          {
            key: keyOf(20_000, 60_000),
            startTimeMs: T0 + 20_000,
            endTimeMs: T0 + 60_000,
            startPx: 20_000 * pxPerMs,
            endPx: 20_000 * pxPerMs + 48,
            isCollapsed: true,
            isCollapsible: true,
          },
          {
            key: keyOf(80_000, 100_000),
            startTimeMs: T0 + 80_000,
            endTimeMs: T0 + 100_000,
            startPx: 40_000 * pxPerMs + 48,
            endPx: 1_000,
            isCollapsed: false,
            isCollapsible: true,
          },
        ]),
      );
      expect(
        scale.segments
          .filter((entry) => entry.isCollapsed)
          .map((entry) => entry.key),
      ).toEqual([keyOf(20_000, 60_000)]);
    });
  });

  it('collapses every collapsible gap, including ones that cross the threshold after others collapse', () => {
    withScale({}, ({ scale, timeline }) => {
      timeline.collapseAllSegments();
      // 20–60 and 80–100 collapse first; the 5 s gap is then 5 / 40 ≥ 10%.
      const pxPerMs = 856 / 35_000;
      expectPx(scale, [
        [0, 0],
        [2_500, 24],
        [5_000, 48],
        [20_000, 48 + 15_000 * pxPerMs],
        [40_000, 72 + 15_000 * pxPerMs],
        [60_000, 96 + 15_000 * pxPerMs],
        [70_000, 96 + 25_000 * pxPerMs],
        [72_000, 96 + 27_000 * pxPerMs],
        [80_000, 952],
        [90_000, 976],
        [100_000, 1_000],
      ]);
      expect(
        scale.segments
          .filter((entry) => entry.isCollapsed)
          .map((entry) => entry.key),
      ).toEqual([
        keyOf(0, 5_000),
        keyOf(20_000, 60_000),
        keyOf(80_000, 100_000),
      ]);
      expectContiguous(scale, 1_000);
    });
  });

  it('uses the configured collapsed width', () => {
    withScale({ collapsedPx: 20 }, ({ scale, collapse }) => {
      collapse(20_000, 60_000);
      const pxPerMs = 980 / 60_000;
      expectPx(scale, [
        [20_000, 20_000 * pxPerMs],
        [60_000, 20_000 * pxPerMs + 20],
      ]);
    });
  });

  it('does not treat a toggled segment that is not collapsible as collapsed', () => {
    withScale({}, ({ scale, collapse }) => {
      collapse(70_000, 72_000);
      expect(scale.segments.filter((entry) => entry.isCollapsed)).toEqual([]);
      // The toggled 2 s gap leaves the expanded duration but keeps its width.
      expectPx(scale, [[40_000, 400]]);
    });
  });
});

describe('TimelineScale with no segments', () => {
  it('projects everything to zero', () => {
    withScale({ lazyGroups: [], endOffsetMs: 0 }, ({ scale }) => {
      expect(scale.segments).toEqual([]);
      expect(scale.project(T0)).toBe(0);
      expect(scale.unproject(100)).toBe(0);
    });
  });
});
