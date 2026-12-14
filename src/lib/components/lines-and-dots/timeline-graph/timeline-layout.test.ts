import { describe, expect, it } from 'vitest';

import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
} from './constants';
import { TimelineLayout, type TimelineLayoutInput } from './timeline-layout';
import type { LoadingGap } from './timeline-rows';

const H = ROW_HEIGHT;

const loadingGap = (
  index: number,
  rowCount: number,
  runId = 'run-a',
): LoadingGap => ({ runId, kind: 'loading', index, rowCount });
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

  const windowCases: [string, TimelineLayoutInput][] = [
    ['ascending', { rowCount: 40, reverseSort: false }],
    ['descending', { rowCount: 40, reverseSort: true }],
    [
      'ascending with a gap',
      {
        rowCount: 40,
        reverseSort: false,
        loadingGaps: [loadingGap(15, 30)],
      },
    ],
    [
      'descending with a gap',
      {
        rowCount: 40,
        reverseSort: true,
        loadingGaps: [loadingGap(15, 30)],
      },
    ],
  ];

  it.each(windowCases)(
    'contains every row whose y is in the band (%s)',
    (_name, input) => {
      const layout = new TimelineLayout(input);
      for (let bandTop = 0; bandTop < layout.totalHeight; bandTop += 37) {
        const bandHeight = 5 * H;
        const [start, end] = layout.getWindowBounds({
          bandTop,
          bandHeight,
          overscan: 0,
        });
        for (let index = 0; index < input.rowCount; index++) {
          const y = layout.getRowY(index);
          if (y < bandTop || y > bandTop + bandHeight) {
            continue;
          }
          expect(index).toBeGreaterThanOrEqual(start);
          expect(index).toBeLessThan(end);
        }
      }
    },
  );
});
