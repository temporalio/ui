import { describe, expect, it } from 'vitest';

import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
  RUN_HEADING_SPACING,
} from '../constants';
import { TimelineLayout, type TimelineLayoutInput } from './timeline-layout';
import type { LoadingGap, RunSection } from '../source/timeline-rows';

const H = ROW_HEIGHT;

const loadingGap = (index: number, rowCount: number): LoadingGap => ({
  kind: 'loading',
  index,
  rowCount,
});
const ONE_RUN: RunSection[] = [{ runId: 'run-a', firstRowIndex: 0 }];
const oneRunWithGap = (index: number, rowCount: number): RunSection[] => [
  { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(index, rowCount) },
];
const PANEL_OFFSET = 1.33 * RADIUS;
const HEADER_HEIGHT = 32;
const EXPANSION =
  EVENT_GROUP_ROW_OVERFLOW + HEADER_HEIGHT + EVENT_GROUP_HEADER_SPACING;

describe('TimelineLayout Run headers', () => {
  const twoRuns: RunSection[] = [
    { runId: 'run-a', firstRowIndex: 0 },
    { runId: 'run-b', firstRowIndex: 2 },
  ];

  it('puts a header above each Run’s rows', () => {
    const layout = new TimelineLayout({ rowCount: 4, runSections: twoRuns });

    expect(layout.runHeaderPlacements).toEqual([
      { runId: 'run-a', y: H, headingTop: null },
      { runId: 'run-b', y: 4 * H, headingTop: null },
    ]);
    expect(layout.getRowY(1)).toBe(3 * H);
    expect(layout.getRowY(2)).toBe(5 * H);
  });

  it('opens a heading above every Run’s header, the first at the top edge and the rest after a gap, when headings show', () => {
    const layout = new TimelineLayout({
      rowCount: 4,
      runSections: twoRuns,
      showRunHeadings: true,
    });

    const S = RUN_HEADING_SPACING;
    expect(layout.runHeaderPlacements).toEqual([
      { runId: 'run-a', y: 1.5 * H + S, headingTop: 0 },
      { runId: 'run-b', y: 5.5 * H + 3 * S, headingTop: 4 * H + 2 * S },
    ]);
    expect(layout.getRowY(0)).toBe(2.5 * H + S);
    expect(layout.getRowY(2)).toBe(6.5 * H + 3 * S);
  });

  it('keeps a gap closing one Run’s section above the next Run’s header', () => {
    const layout = new TimelineLayout({
      rowCount: 4,
      runSections: [
        { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(2, 10) },
        { runId: 'run-b', firstRowIndex: 2, gap: loadingGap(2, 5) },
      ],
    });

    const [, runB] = layout.runHeaderPlacements;
    const [runAGap, runBGap] = layout.gapBlocks;
    expect(runAGap.top).toBe(4 * H - RADIUS);
    expect(runB.y).toBe(14 * H);
    expect(runBGap.top).toBe(15 * H - RADIUS);
    expect(layout.getRowY(2)).toBe(20 * H);
  });

  it('keeps a panel open on a Run’s last row above the next Run’s header', () => {
    const layout = new TimelineLayout({
      rowCount: 4,
      runSections: twoRuns,
      panel: { rowIndex: 1, height: 200 },
    });

    expect(layout.panelTop).toBeLessThan(layout.runHeaderPlacements[1].y);
    expect(layout.runHeaderPlacements[1].y).toBe(4 * H + 200);
  });
});

describe('TimelineLayout rows and height', () => {
  it('places rows from the top with no loading gap', () => {
    const layout = new TimelineLayout({ rowCount: 3, runSections: ONE_RUN });

    expect(layout.runHeaderPlacements).toEqual([
      { runId: 'run-a', y: H, headingTop: null },
    ]);
    expect(layout.getRowY(0)).toBe(2 * H);
    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.gapBlocks).toEqual([]);
    expect(layout.panelTop).toBeNull();
    expect(layout.eventGroupBounds).toBeUndefined();
  });

  it('keeps a minimum total height', () => {
    expect(
      new TimelineLayout({ rowCount: 0, runSections: ONE_RUN }).totalHeight,
    ).toBe(120);
    expect(
      new TimelineLayout({ rowCount: 10, runSections: ONE_RUN }).totalHeight,
    ).toBe(12 * H);
  });

  it('adds an open panel’s height on top of the minimum height', () => {
    const layout = new TimelineLayout({
      rowCount: 1,
      runSections: ONE_RUN,
      panel: { rowIndex: 0, height: 200 },
    });

    expect(layout.totalHeight).toBe(120 + 200);
  });

  it('opens a loading gap between rows', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      runSections: oneRunWithGap(3, 100),
    });

    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.getRowY(3)).toBe(105 * H);
    expect(layout.getRowY(5)).toBe(107 * H);
    expect(layout.gapBlocks).toEqual([
      {
        runId: 'run-a',
        kind: 'loading',
        top: 5 * H - RADIUS,
        height: 100 * H + RADIUS,
      },
    ]);
    expect(layout.totalHeight).toBe(108 * H);
  });

  it('puts the skeleton block below every row for a gap at the end', () => {
    const layout = new TimelineLayout({
      rowCount: 3,
      runSections: oneRunWithGap(3, 10),
    });

    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.gapBlocks[0].top).toBe(5 * H - RADIUS);
    expect(layout.totalHeight).toBe(15 * H);
  });

  it('draws a block for each Run’s gap, and one row for an error', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      runSections: [
        { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(2, 10) },
        {
          runId: 'run-b',
          firstRowIndex: 2,
          gap: { kind: 'error', index: 4, rowCount: 1 },
        },
        { runId: 'run-c', firstRowIndex: 4, gap: loadingGap(6, 20) },
      ],
    });

    expect(layout.getRowY(1)).toBe(3 * H);
    expect(layout.getRowY(2)).toBe(15 * H);
    expect(layout.getRowY(4)).toBe(19 * H);
    expect(layout.gapBlocks).toEqual([
      {
        runId: 'run-a',
        kind: 'loading',
        top: 4 * H - RADIUS,
        height: 10 * H + RADIUS,
      },
      {
        runId: 'run-b',
        kind: 'error',
        top: 17 * H - RADIUS,
        height: H + RADIUS,
      },
      {
        runId: 'run-c',
        kind: 'loading',
        top: 21 * H - RADIUS,
        height: 20 * H + RADIUS,
      },
    ]);
    expect(layout.totalHeight).toBe(41 * H);
  });

  it('offsets each row by every header and gap row before it', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      runSections: [
        { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(2, 10) },
        { runId: 'run-b', firstRowIndex: 2, gap: loadingGap(4, 20) },
      ],
    });
    expect([0, 1, 2, 3, 4, 5].map((index) => layout.getRowY(index))).toEqual([
      2 * H,
      3 * H,
      15 * H,
      16 * H,
      37 * H,
      38 * H,
    ]);
  });

  it('puts the skeleton block above every row for a gap at index 0', () => {
    const layout = new TimelineLayout({
      rowCount: 3,
      runSections: oneRunWithGap(0, 100),
    });

    expect(layout.getRowY(0)).toBe(102 * H);
    expect(layout.gapBlocks[0].top).toBe(2 * H - RADIUS);
  });
});

describe('TimelineLayout open panel', () => {
  it('shifts rows below the open row', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(layout.getRowY(3)).toBe(5 * H);
    expect(layout.getRowY(4)).toBe(6 * H);
    expect(layout.getRowY(5)).toBe(7 * H + 200);
    expect(layout.panelTop).toBe(6 * H + PANEL_OFFSET);
    expect(layout.totalHeight).toBe(12 * H + 200);
  });

  it('places the panel but shifts nothing before its height is known', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 0 },
    });

    expect(layout.getRowY(5)).toBe(7 * H);
    expect(layout.panelTop).toBe(6 * H + PANEL_OFFSET);
  });

  it('moves a loading gap below the panel down with the rows', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: oneRunWithGap(5, 10),
      panel: { rowIndex: 2, height: 200 },
    });

    expect(layout.gapBlocks[0].top).toBe(7 * H + 200 - RADIUS);
    expect(layout.getRowY(5)).toBe(17 * H + 200);
  });

  it('puts the panel directly under its row, above a gap at the next index', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: oneRunWithGap(3, 10),
      panel: { rowIndex: 2, height: 200 },
    });

    expect(layout.panelTop).toBe(4 * H + PANEL_OFFSET);
    expect(layout.gapBlocks[0].top).toBe(5 * H + 200 - RADIUS);
  });

  it('mounts the rows below the panel for a band below it', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 100, overscan: 0 }),
    ).toEqual([0, 3]);
    expect(
      layout.getWindowBounds({ bandTop: 400, bandHeight: 100, overscan: 0 }),
    ).toEqual([7, 11]);
  });

  it('mounts the rows on both sides of the panel for a band spanning it', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(
      layout.getWindowBounds({ bandTop: 100, bandHeight: 400, overscan: 0 }),
    ).toEqual([3, 11]);
  });

  it('mounts no rows for a band inside the panel', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 200 },
    });
    const panelTop = layout.panelTop ?? 0;

    expect(
      layout.getWindowBounds({
        bandTop: panelTop + 50,
        bandHeight: 100,
        overscan: 0,
      }),
    ).toEqual([0, 0]);
  });
});

describe('TimelineLayout selected event group', () => {
  const headerTop = 4 * H + H / 2 + EVENT_GROUP_ROW_OVERFLOW;
  const outlineTop = headerTop + HEADER_HEIGHT;
  const outlineBottom = 7 * H + EXPANSION + H / 2 + 4;

  it('shifts rows inside and below the group', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
    });

    expect(layout.getRowY(1)).toBe(3 * H);
    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.getRowY(3)).toBe(5 * H + EXPANSION);
    expect(layout.getRowY(5)).toBe(7 * H + EXPANSION);
    expect(layout.getRowY(6)).toBe(
      8 * H + EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
    expect(layout.eventGroupBounds).toEqual({
      headerTop,
      outlineTop,
      outlineHeight: outlineBottom - outlineTop,
    });
    expect(layout.totalHeight).toBe(
      12 * H + EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
  });

  it('draws no outline below a header with no rows', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 2, headerHeight: 32 },
    });

    expect(layout.eventGroupBounds?.outlineHeight).toBe(0);
    expect(layout.getRowY(3)).toBe(
      5 * H + EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
  });

  it('places the panel below the group header', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 3, height: 200 },
    });

    expect(layout.panelTop).toBe(5 * H + EXPANSION + PANEL_OFFSET);
    expect(layout.getRowY(4)).toBe(6 * H + EXPANSION + 200);
  });

  it('stretches the outline over a panel open on the group’s last row', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 5, height: 200 },
    });

    const panelTop = 7 * H + EXPANSION + PANEL_OFFSET;
    expect(layout.panelTop).toBe(panelTop);
    expect(layout.eventGroupBounds?.outlineHeight).toBeCloseTo(
      panelTop + 200 + 4 - outlineTop,
      1,
    );
  });

  it('leaves the outline alone for a panel open below the group', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 7, height: 200 },
    });

    expect(layout.eventGroupBounds).toEqual({
      headerTop,
      outlineTop,
      outlineHeight: outlineBottom - outlineTop,
    });
  });

  it('moves the whole group down for a panel open above it', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 1, height: 200 },
    });

    expect(layout.eventGroupBounds).toEqual({
      headerTop: headerTop + 200,
      outlineTop: outlineTop + 200,
      outlineHeight: outlineBottom - outlineTop,
    });
  });
});

describe('TimelineLayout getWindowBounds', () => {
  it('mounts the first rows before the band is known', () => {
    const layout = new TimelineLayout({ rowCount: 150, runSections: ONE_RUN });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 0, overscan: 0 }),
    ).toEqual([0, 100]);
  });

  it('mounts nothing with no rows', () => {
    const layout = new TimelineLayout({ rowCount: 0, runSections: ONE_RUN });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 500, overscan: 12 }),
    ).toEqual([0, 0]);
  });

  it('mounts the rows in the band', () => {
    const layout = new TimelineLayout({ rowCount: 1000, runSections: ONE_RUN });

    expect(
      layout.getWindowBounds({
        bandTop: 10 * H,
        bandHeight: 10 * H,
        overscan: 0,
      }),
    ).toEqual([8, 19]);
    expect(
      layout.getWindowBounds({
        bandTop: 10 * H,
        bandHeight: 10 * H,
        overscan: 2,
      }),
    ).toEqual([6, 21]);
  });

  it('mounts the overscan rows next to a band that shows no rows', () => {
    const layout = new TimelineLayout({ rowCount: 100, runSections: ONE_RUN });

    expect(
      layout.getWindowBounds({
        bandTop: -10 * H,
        bandHeight: 5 * H,
        overscan: 12,
      }),
    ).toEqual([0, 12]);
    expect(
      layout.getWindowBounds({
        bandTop: 200 * H,
        bandHeight: 5 * H,
        overscan: 12,
      }),
    ).toEqual([88, 100]);
  });

  it('skips the loading gap', () => {
    const layout = new TimelineLayout({
      rowCount: 20,
      runSections: oneRunWithGap(10, 100),
    });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 300, overscan: 0 }),
    ).toEqual([0, 10]);
    expect(
      layout.getWindowBounds({
        bandTop: 112 * H,
        bandHeight: 2 * H,
        overscan: 0,
      }),
    ).toEqual([10, 13]);
  });

  it('mounts nothing for a band that only shows gaps', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: [
        { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(3, 50) },
        { runId: 'run-b', firstRowIndex: 3, gap: loadingGap(6, 50) },
      ],
    });

    expect(
      layout.getWindowBounds({
        bandTop: 20 * H,
        bandHeight: 10 * H,
        overscan: 0,
      }),
    ).toEqual([0, 0]);
    expect(
      layout.getWindowBounds({
        bandTop: 50 * H,
        bandHeight: 10 * H,
        overscan: 0,
      }),
    ).toEqual([3, 6]);
  });

  it('counts overscan in rows, across the selected event group', () => {
    const layout = new TimelineLayout({
      rowCount: 20,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 4, bottomIndex: 8, headerHeight: 200 },
    });
    const [start] = layout.getWindowBounds({
      bandTop: layout.getRowY(5),
      bandHeight: H,
      overscan: 3,
    });

    expect(start).toBe(2);
  });

  const inputs: (Omit<TimelineLayoutInput, 'rowCount'> & { name: string })[] = [
    { name: 'no gaps', runSections: ONE_RUN },
    { name: 'one gap', runSections: oneRunWithGap(4, 7) },
    {
      name: 'gaps at the ends and sharing an index with a header',
      runSections: [
        { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(0, 3) },
        { runId: 'run-b', firstRowIndex: 5, gap: loadingGap(5, 9) },
        { runId: 'run-c', firstRowIndex: 12, gap: loadingGap(12, 6) },
        { runId: 'run-d', firstRowIndex: 20, gap: loadingGap(20, 4) },
      ],
    },
    {
      name: 'a panel above a gap',
      runSections: oneRunWithGap(10, 5),
      panel: { rowIndex: 6, height: 150 },
    },
    {
      name: 'Run headers between rows',
      runSections: [
        { runId: 'run-a', firstRowIndex: 0 },
        { runId: 'run-b', firstRowIndex: 7 },
        { runId: 'run-c', firstRowIndex: 7, gap: loadingGap(7, 4) },
        { runId: 'run-d', firstRowIndex: 15 },
      ],
      showRunHeadings: true,
    },
    {
      name: 'a panel inside an event group',
      runSections: ONE_RUN,
      panel: { rowIndex: 5, height: 90 },
      eventGroup: { headerIndex: 3, bottomIndex: 8, headerHeight: 40 },
    },
  ];

  for (const { name, ...input } of inputs) {
    it(`mounts exactly the rows in the band (${name})`, () => {
      const rowCount = 20;
      const layout = new TimelineLayout({ rowCount, ...input });
      for (
        let bandTop = -2 * H;
        bandTop < layout.totalHeight + 2 * H;
        bandTop += H / 3
      ) {
        for (const bandHeight of [H / 2, 3 * H, 10 * H]) {
          const [start, end] = layout.getWindowBounds({
            bandTop,
            bandHeight,
            overscan: 0,
          });
          for (let index = 0; index < rowCount; index++) {
            const y = layout.getRowY(index);
            if (y < bandTop || y > bandTop + bandHeight) {
              continue;
            }
            expect(index).toBeGreaterThanOrEqual(start);
            expect(index).toBeLessThan(end);
          }
          for (let index = start; index < end; index++) {
            const y = layout.getRowY(index);
            expect(y).toBeGreaterThanOrEqual(bandTop);
            expect(y).toBeLessThanOrEqual(bandTop + bandHeight);
          }
        }
      }
    });
  }
});
