import { describe, expect, it } from 'vitest';

import type { LazyGroup } from '$lib/services/grouped-event-buffer';

import { iso, T0 } from '../test-helpers/time';

import {
  groupBetween,
  makeTimeline,
} from './test-helpers/make-timeline.svelte';
import {
  COLLAPSED_WIDTH_PX,
  type ScaledSegment,
  TimelineScale,
} from './timeline-scale.svelte';

// 0–5 idle, 20–60 idle (collapsible), 70–72 idle, 80–100 idle (collapsible).
const mixedGapGroups = () => [
  groupBetween(5_000, 20_000),
  groupBetween(60_000, 70_000),
  groupBetween(72_000, 80_000),
];

const keyOf = (startOffsetMs: number, endOffsetMs: number) =>
  `${T0 + startOffsetMs}-${T0 + endOffsetMs}`;

function makeScale({
  groups = mixedGapGroups(),
  endOffsetMs = 100_000,
}: { groups?: LazyGroup[]; endOffsetMs?: number } = {}) {
  const timeline = makeTimeline({
    runs: [{ workflow: { endTime: iso(endOffsetMs) } }],
    getGroups: () => groups,
    getCurrentTimeMs: () => T0 + endOffsetMs,
  });
  const width = $state({ px: 1_000 });
  const scale = new TimelineScale({ timeline, getWidthPx: () => width.px });
  const collapse = (startOffsetMs: number, endOffsetMs: number) => {
    const key = keyOf(startOffsetMs, endOffsetMs);
    const segment = timeline.segments.find(
      (candidate) => candidate.timespan.key === key,
    );
    if (!segment) {
      throw new Error(`No segment with key ${key}`);
    }
    timeline.toggleTimeSegment(segment);
  };
  return { timeline, width, scale, collapse };
}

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

const roundedPx = (segments: ScaledSegment[]) =>
  segments.map((segment) => ({
    ...segment,
    startPx: Number(segment.startPx.toFixed(6)),
    endPx: Number(segment.endPx.toFixed(6)),
  }));

const collapsedKeys = (scale: TimelineScale) =>
  scale.segments
    .filter((segment) => segment.isCollapsed)
    .map((segment) => segment.key);

const expectContiguous = (scale: TimelineScale, widthPx: number) => {
  const segments = scale.segments;
  expect(segments[0].startPx).toBe(0);
  expect(segments.at(-1)?.endPx).toBeCloseTo(widthPx, 6);
  for (let index = 1; index < segments.length; index++) {
    expect(segments[index].startTimeMs).toBe(segments[index - 1].endTimeMs);
    expect(segments[index].startPx).toBeCloseTo(segments[index - 1].endPx, 6);
  }
};

describe('TimelineScale with nothing collapsed', () => {
  it('projects time linearly across the width and clamps outside the workflow', () => {
    const { scale } = makeScale();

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
    expectContiguous(scale, 1_000);
  });

  it('exposes collapsible idle gaps as expanded segments', () => {
    const { scale } = makeScale();

    expect(
      roundedPx(scale.segments.filter((segment) => segment.isCollapsible)),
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
    expect(collapsedKeys(scale)).toEqual([]);
  });

  it('rescales when the width changes', () => {
    const { scale, width } = makeScale();

    width.px = 500;

    expectPx(scale, [
      [40_000, 200],
      [100_000, 500],
    ]);
  });
});

describe('TimelineScale with collapsed gaps', () => {
  // The 20–60 s gap collapses, leaving 60 s over the rest of the width.
  const pxPerMs = (1_000 - COLLAPSED_WIDTH_PX) / 60_000;

  it('gives a collapsed gap a fixed width and spreads the rest over the expanded duration', () => {
    const { scale, collapse } = makeScale();

    collapse(20_000, 60_000);

    expectPx(scale, [
      [5_000, 5_000 * pxPerMs],
      [20_000, 20_000 * pxPerMs],
      [40_000, 20_000 * pxPerMs + COLLAPSED_WIDTH_PX / 2],
      [60_000, 20_000 * pxPerMs + COLLAPSED_WIDTH_PX],
      [70_000, 30_000 * pxPerMs + COLLAPSED_WIDTH_PX],
      [90_000, 50_000 * pxPerMs + COLLAPSED_WIDTH_PX],
      [100_000, 1_000],
    ]);
    expectContiguous(scale, 1_000);
  });

  it('marks collapsed segments and keeps other collapsible segments expanded', () => {
    const { scale, collapse } = makeScale();

    collapse(20_000, 60_000);

    expect(
      roundedPx(scale.segments.filter((segment) => segment.isCollapsible)),
    ).toEqual(
      roundedPx([
        {
          key: keyOf(20_000, 60_000),
          startTimeMs: T0 + 20_000,
          endTimeMs: T0 + 60_000,
          startPx: 20_000 * pxPerMs,
          endPx: 20_000 * pxPerMs + COLLAPSED_WIDTH_PX,
          isCollapsed: true,
          isCollapsible: true,
        },
        {
          key: keyOf(80_000, 100_000),
          startTimeMs: T0 + 80_000,
          endTimeMs: T0 + 100_000,
          startPx: 40_000 * pxPerMs + COLLAPSED_WIDTH_PX,
          endPx: 1_000,
          isCollapsed: false,
          isCollapsible: true,
        },
      ]),
    );
  });

  it('collapses every collapsible gap, including ones that cross the threshold after others collapse', () => {
    const { scale, timeline } = makeScale();

    timeline.collapseAllSegments();

    // 20–60 and 80–100 collapse first; the 5 s gap is then 5 / 40 ≥ 10%.
    const expandedPxPerMs = (1_000 - 3 * COLLAPSED_WIDTH_PX) / 35_000;
    expectPx(scale, [
      [0, 0],
      [2_500, COLLAPSED_WIDTH_PX / 2],
      [5_000, COLLAPSED_WIDTH_PX],
      [20_000, COLLAPSED_WIDTH_PX + 15_000 * expandedPxPerMs],
      [40_000, 1.5 * COLLAPSED_WIDTH_PX + 15_000 * expandedPxPerMs],
      [60_000, 2 * COLLAPSED_WIDTH_PX + 15_000 * expandedPxPerMs],
      [72_000, 2 * COLLAPSED_WIDTH_PX + 27_000 * expandedPxPerMs],
      [80_000, 1_000 - COLLAPSED_WIDTH_PX],
      [100_000, 1_000],
    ]);
    expect(collapsedKeys(scale)).toEqual([
      keyOf(0, 5_000),
      keyOf(20_000, 60_000),
      keyOf(80_000, 100_000),
    ]);
    expectContiguous(scale, 1_000);
  });

  it('does not collapse a toggled segment that is not collapsible', () => {
    const { scale, collapse } = makeScale();

    collapse(70_000, 72_000);

    expect(collapsedKeys(scale)).toEqual([]);
    expectPx(scale, [[40_000, 400]]);
  });
});

describe('TimelineScale with no segments', () => {
  it('projects everything to zero', () => {
    const { scale } = makeScale({ groups: [], endOffsetMs: 0 });

    expect(scale.segments).toEqual([]);
    expect(scale.project(T0)).toBe(0);
  });
});
