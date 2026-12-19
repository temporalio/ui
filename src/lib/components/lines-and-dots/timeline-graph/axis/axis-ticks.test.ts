import { describe, expect, it } from 'vitest';

import { formatAxisLabel, getAxisTicks, getRoundStepMs } from './axis-ticks';
import { COLLAPSED_WIDTH_PX } from '../scale/timeline-scale.svelte';

const expanded = (
  startTimeMs: number,
  endTimeMs: number,
  startPx: number,
  endPx: number,
) => ({ startTimeMs, endTimeMs, startPx, endPx, isCollapsed: false });

const collapsed = (
  startTimeMs: number,
  endTimeMs: number,
  startPx: number,
) => ({
  startTimeMs,
  endTimeMs,
  startPx,
  endPx: startPx + COLLAPSED_WIDTH_PX,
  isCollapsed: true,
});

describe('getRoundStepMs', () => {
  it.each([
    [0.4, 1],
    [1, 1],
    [91, 100],
    [101, 200],
    [600, 1_000],
    [1_001, 2_000],
    [11_000, 15_000],
    [40 * 60_000, 60 * 60_000],
    [25 * 60 * 60_000, 2 * 24 * 60 * 60_000],
    [6 * 24 * 60 * 60_000, 10 * 24 * 60 * 60_000],
  ])('rounds %d ms up to %d ms', (minStepMs, stepMs) => {
    expect(getRoundStepMs(minStepMs)).toBe(stepMs);
  });
});

describe('getAxisTicks', () => {
  it('places ticks at round offsets from the origin, skipping the origin', () => {
    const { stepMs, ticks } = getAxisTicks([expanded(0, 1_000, 0, 300)], 0, 60);

    expect(stepMs).toBe(200);
    expect(ticks.map((tick) => tick.offsetMs)).toEqual([200, 400, 600, 800]);
    expect(ticks.map((tick) => tick.px)).toEqual([60, 120, 180, 240]);
  });

  it('continues at round offsets after a collapsed gap', () => {
    const { ticks } = getAxisTicks(
      [
        expanded(0, 1_000, 0, 300),
        collapsed(1_000, 10_950, 300),
        expanded(
          10_950,
          11_500,
          300 + COLLAPSED_WIDTH_PX,
          465 + COLLAPSED_WIDTH_PX,
        ),
      ],
      0,
      60,
    );

    expect(ticks.map((tick) => tick.offsetMs)).toEqual([
      200, 400, 600, 800, 11_000, 11_200, 11_400,
    ]);
    expect(ticks.at(-3)?.px).toBeCloseTo(315 + COLLAPSED_WIDTH_PX);
  });

  it('measures offsets from an origin that is not at a segment start', () => {
    const { ticks } = getAxisTicks([expanded(1_150, 2_000, 0, 255)], 1_000, 60);

    expect(ticks.map((tick) => tick.offsetMs)).toEqual([200, 400, 600, 800]);
    expect(ticks[0].px).toBeCloseTo(15);
  });

  it('has no ticks when nothing is expanded', () => {
    expect(getAxisTicks([collapsed(0, 1_000, 0)], 0, 60)).toEqual({
      stepMs: 0,
      ticks: [],
    });
  });
});

describe('formatAxisLabel', () => {
  it.each([
    [400, { stepMs: 200, maxOffsetMs: 800 }, '400ms'],
    [800, { stepMs: 100, maxOffsetMs: 21_600 }, '0.8s'],
    [1_000, { stepMs: 100, maxOffsetMs: 21_600 }, '1.0s'],
    [11_100, { stepMs: 100, maxOffsetMs: 21_600 }, '11.1s'],
    [1_050, { stepMs: 50, maxOffsetMs: 5_000 }, '1.05s'],
    [1_005, { stepMs: 5, maxOffsetMs: 2_000 }, '1.005s'],
    [75_300, { stepMs: 100, maxOffsetMs: 80_000 }, '75.3s'],
    [30_000, { stepMs: 15_000, maxOffsetMs: 120_000 }, '30s'],
    [90_000, { stepMs: 30_000, maxOffsetMs: 300_000 }, '1m 30s'],
    [8_100_000, { stepMs: 900_000, maxOffsetMs: 9_000_000 }, '2h 15m'],
  ])('labels %d ms as %s', (offsetMs, unit, label) => {
    expect(formatAxisLabel(offsetMs, unit)).toBe(label);
  });
});
