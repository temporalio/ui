import { describe, expect, it } from 'vitest';

import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
} from '../constants';
import { TimelineLayout } from './timeline-layout';
import type { LoadingGap } from '../rows/timeline-rows';

const H = ROW_HEIGHT;

const loadingGap = (
  index: number,
  rowCount: number,
  runId = 'run-a',
): LoadingGap => ({ runId, kind: 'loading', index, rowCount });
const layoutWithGaps = (
  rowCount: number,
  gaps: { index: number; rowCount: number }[],
  reverseSort: boolean,
): TimelineLayout =>
  new TimelineLayout({
    rowCount,
    reverseSort,
    loadingGaps: gaps.map((gap) => loadingGap(gap.index, gap.rowCount)),
  });
const PANEL_OFFSET = 1.33 * RADIUS;
const HEADER_HEIGHT = 32;
const EXPANSION =
  EVENT_GROUP_ROW_OVERFLOW + HEADER_HEIGHT + EVENT_GROUP_HEADER_SPACING;

describe('TimelineLayout rows and height', () => {
  it('places ascending rows from the top with no loading gap', () => {
    const layout = new TimelineLayout({ rowCount: 3, reverseSort: false });

    expect(layout.getRowY(0)).toBe(2 * H);
    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.gapBlocks).toEqual([]);
    expect(layout.panelTop).toBeNull();
    expect(layout.eventGroupBounds).toBeUndefined();
  });

  it('places descending rows newest first with no loading gap', () => {
    const layout = new TimelineLayout({ rowCount: 3, reverseSort: true });

    expect(layout.getRowY(2)).toBe(2 * H);
    expect(layout.getRowY(0)).toBe(4 * H);
  });

  it('keeps a minimum total height', () => {
    expect(
      new TimelineLayout({ rowCount: 0, reverseSort: false }).totalHeight,
    ).toBe(120);
    expect(
      new TimelineLayout({ rowCount: 10, reverseSort: false }).totalHeight,
    ).toBe(12 * H);
  });

  it('opens the loading gap between the cursors, ascending', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      reverseSort: false,
      loadingGaps: [loadingGap(3, 100)],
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

  it('opens the loading gap between the cursors, descending', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      reverseSort: true,
      loadingGaps: [loadingGap(3, 100)],
    });

    expect(layout.getRowY(5)).toBe(2 * H);
    expect(layout.getRowY(3)).toBe(4 * H);
    expect(layout.getRowY(2)).toBe(105 * H);
    expect(layout.getRowY(0)).toBe(107 * H);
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

  it('puts the skeleton block below every row when no descending page has arrived, ascending', () => {
    const layout = new TimelineLayout({
      rowCount: 3,
      reverseSort: false,
      loadingGaps: [loadingGap(3, 10)],
    });

    expect(layout.getRowY(2)).toBe(4 * H);
    expect(layout.gapBlocks[0].top).toBe(5 * H - RADIUS);
    expect(layout.totalHeight).toBe(15 * H);
  });

  it('puts the skeleton block below every row when no descending page has arrived, descending', () => {
    const layout = new TimelineLayout({
      rowCount: 3,
      reverseSort: true,
      loadingGaps: [loadingGap(0, 10)],
    });

    expect(layout.getRowY(2)).toBe(2 * H);
    expect(layout.getRowY(0)).toBe(4 * H);
    expect(layout.gapBlocks[0].top).toBe(5 * H - RADIUS);
    expect(layout.totalHeight).toBe(15 * H);
  });

  it('draws a block for each Run’s gap, and one row for an error', () => {
    const layout = new TimelineLayout({
      rowCount: 6,
      reverseSort: false,
      loadingGaps: [
        loadingGap(2, 10, 'run-a'),
        { runId: 'run-b', kind: 'error', index: 4, rowCount: 1 },
        loadingGap(6, 20, 'run-c'),
      ],
    });

    expect(layout.getRowY(1)).toBe(3 * H);
    expect(layout.getRowY(2)).toBe(14 * H);
    expect(layout.getRowY(4)).toBe(17 * H);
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
        top: 16 * H - RADIUS,
        height: H + RADIUS,
      },
      {
        runId: 'run-c',
        kind: 'loading',
        top: 19 * H - RADIUS,
        height: 20 * H + RADIUS,
      },
    ]);
    expect(layout.totalHeight).toBe(39 * H);
  });
  it('offsets each row by every gap row before it', () => {
    const gaps = [
      { index: 2, rowCount: 10 },
      { index: 2, rowCount: 5 },
      { index: 4, rowCount: 20 },
    ];
    const ascending = layoutWithGaps(6, gaps, false);
    expect([0, 1, 2, 3, 4, 5].map((index) => ascending.getRowY(index))).toEqual(
      [2 * H, 3 * H, 19 * H, 20 * H, 41 * H, 42 * H],
    );

    const descending = layoutWithGaps(6, gaps, true);
    expect(
      [0, 1, 2, 3, 4, 5].map((index) => descending.getRowY(index)),
    ).toEqual([42 * H, 41 * H, 25 * H, 24 * H, 3 * H, 2 * H]);
  });

  it('stacks blocks for gaps at the same index in list order', () => {
    const gaps = [
      { index: 2, rowCount: 10 },
      { index: 2, rowCount: 5 },
    ];
    expect(
      layoutWithGaps(4, gaps, false).gapBlocks.map((block) => block.top),
    ).toEqual([4 * H - RADIUS, 14 * H - RADIUS]);
    expect(
      layoutWithGaps(4, gaps, true).gapBlocks.map((block) => block.top),
    ).toEqual([9 * H - RADIUS, 4 * H - RADIUS]);
  });

  it('puts the skeleton block above every row when only a descending page has arrived, ascending', () => {
    const layout = layoutWithGaps(3, [{ index: 0, rowCount: 100 }], false);

    expect(layout.getRowY(0)).toBe(102 * H);
    expect(layout.gapBlocks[0].top).toBe(2 * H - RADIUS);
  });
});

describe('TimelineLayout open panel', () => {
  it('shifts rows below the open row, ascending', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(layout.getRowY(3)).toBe(5 * H);
    expect(layout.getRowY(4)).toBe(6 * H);
    expect(layout.getRowY(5)).toBe(7 * H + 200);
    expect(layout.panelTop).toBe(6 * H + PANEL_OFFSET);
    expect(layout.totalHeight).toBe(12 * H + 200);
  });

  it('shifts rows below the open row, descending', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: true,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(layout.getRowY(5)).toBe(6 * H);
    expect(layout.getRowY(4)).toBe(7 * H);
    expect(layout.getRowY(3)).toBe(8 * H + 200);
    expect(layout.panelTop).toBe(7 * H + PANEL_OFFSET);
  });

  it('places the panel but shifts nothing before its height is known', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
      panel: { rowIndex: 4, height: 0 },
    });

    expect(layout.getRowY(5)).toBe(7 * H);
    expect(layout.panelTop).toBe(6 * H + PANEL_OFFSET);
  });

  it('removes the panel from a band below it', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      reverseSort: false,
      panel: { rowIndex: 4, height: 200 },
    });

    expect(layout.toRowSpaceBand({ bandTop: 0, bandHeight: 100 })).toEqual({
      bandTop: 0,
      bandHeight: 100,
    });
    expect(layout.toRowSpaceBand({ bandTop: 400, bandHeight: 100 })).toEqual({
      bandTop: 200,
      bandHeight: 100,
    });
  });

  it('removes the panel gap from a band spanning it', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      reverseSort: false,
      panel: { rowIndex: 4, height: 200 },
    });
    expect(layout.toRowSpaceBand({ bandTop: 100, bandHeight: 400 })).toEqual({
      bandTop: 100,
      bandHeight: 200,
    });
  });

  it('maps a band inside the panel to the panel top', () => {
    const layout = new TimelineLayout({
      rowCount: 100,
      reverseSort: false,
      panel: { rowIndex: 4, height: 200 },
    });
    const panelTop = layout.panelTop ?? 0;

    expect(
      layout.toRowSpaceBand({ bandTop: panelTop + 50, bandHeight: 100 }),
    ).toEqual({ bandTop: panelTop, bandHeight: 0 });
  });

  it('leaves the band alone with no panel open', () => {
    const layout = new TimelineLayout({ rowCount: 100, reverseSort: false });

    expect(layout.toRowSpaceBand({ bandTop: 400, bandHeight: 100 })).toEqual({
      bandTop: 400,
      bandHeight: 100,
    });
  });
});

describe('TimelineLayout selected event group', () => {
  const headerTop = 4 * H + H / 2 + EVENT_GROUP_ROW_OVERFLOW;
  const outlineTop = headerTop + HEADER_HEIGHT;
  const outlineBottom = 7 * H + EXPANSION + H / 2 + 4;

  it('shifts rows inside and below the group, ascending', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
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
    expect(layout.eventGroupOverscanRows).toBe(
      Math.ceil((EXPANSION + EVENT_GROUP_FOOTER_SPACING) / H),
    );
  });

  it('shifts rows inside and below the group, descending', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: true,
      eventGroup: { headerIndex: 7, bottomIndex: 4, headerHeight: 32 },
    });

    expect(layout.getRowY(8)).toBe(3 * H);
    expect(layout.getRowY(7)).toBe(4 * H);
    expect(layout.getRowY(6)).toBe(5 * H + EXPANSION);
    expect(layout.getRowY(4)).toBe(7 * H + EXPANSION);
    expect(layout.getRowY(3)).toBe(
      8 * H + EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
    expect(layout.eventGroupBounds).toEqual({
      headerTop,
      outlineTop,
      outlineHeight: outlineBottom - outlineTop,
    });
  });

  it('draws no outline below a header with no rows', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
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
      reverseSort: false,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 3, height: 200 },
    });

    expect(layout.panelTop).toBe(5 * H + EXPANSION + PANEL_OFFSET);
    expect(layout.getRowY(4)).toBe(6 * H + EXPANSION + 200);
  });

  it('stretches the outline over a panel open on the group’s last row', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
      eventGroup: { headerIndex: 2, bottomIndex: 5, headerHeight: 32 },
      panel: { rowIndex: 5, height: 200 },
    });

    const panelTop = 7 * H + EXPANSION + PANEL_OFFSET;
    expect(layout.panelTop).toBe(panelTop);
    expect(layout.eventGroupBounds?.outlineHeight).toBeCloseTo(
      panelTop + 200 + 4 - outlineTop,
    );
  });

  it('leaves the outline alone for a panel open below the group', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      reverseSort: false,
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
      reverseSort: false,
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
    const layout = new TimelineLayout({ rowCount: 150, reverseSort: false });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 0, overscan: 0 }),
    ).toEqual([0, 100]);
  });

  it('mounts the last rows before the band is known, descending', () => {
    const layout = new TimelineLayout({ rowCount: 150, reverseSort: true });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 0, overscan: 0 }),
    ).toEqual([50, 150]);
  });

  it('mounts nothing with no rows', () => {
    const layout = new TimelineLayout({ rowCount: 0, reverseSort: false });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 500, overscan: 12 }),
    ).toEqual([0, 0]);
  });

  it('mounts the rows in the band, ascending', () => {
    const layout = new TimelineLayout({ rowCount: 1000, reverseSort: false });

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

  it('skips the loading gap, ascending', () => {
    const layout = new TimelineLayout({
      rowCount: 20,
      reverseSort: false,
      loadingGaps: [loadingGap(10, 100)],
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

  it('skips the loading gap, descending', () => {
    const layout = new TimelineLayout({
      rowCount: 20,
      reverseSort: true,
      loadingGaps: [loadingGap(10, 100)],
    });

    expect(
      layout.getWindowBounds({ bandTop: 0, bandHeight: 4 * H, overscan: 0 }),
    ).toEqual([17, 20]);
  });

  it('mounts nothing for a band that only shows gaps', () => {
    const layout = layoutWithGaps(
      10,
      [
        { index: 3, rowCount: 50 },
        { index: 6, rowCount: 50 },
      ],
      false,
    );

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

  const gapLists: { index: number; rowCount: number }[][] = [
    [],
    [{ index: 4, rowCount: 7 }],
    [
      { index: 0, rowCount: 3 },
      { index: 5, rowCount: 9 },
      { index: 5, rowCount: 2 },
      { index: 12, rowCount: 6 },
      { index: 20, rowCount: 4 },
    ],
  ];

  for (const [gapListIndex, gaps] of gapLists.entries()) {
    for (const reverseSort of [false, true]) {
      it(`mounts exactly the rows in the band (gap list ${gapListIndex}, ${reverseSort ? 'descending' : 'ascending'})`, () => {
        const rowCount = 20;
        const layout = layoutWithGaps(rowCount, gaps, reverseSort);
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
              expect(y).toBeGreaterThanOrEqual(bandTop - H);
              expect(y).toBeLessThanOrEqual(bandTop + bandHeight + H);
            }
          }
        }
      });
    }
  }
});
