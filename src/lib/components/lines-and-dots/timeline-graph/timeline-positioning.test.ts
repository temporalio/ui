import { describe, expect, it } from 'vitest';

import {
  getGapBlocks,
  getGapRowCount,
  getRowY,
  getWindowBounds,
  removePanelGapFromBand,
  type RowGap,
  type SlotLayout,
} from './timeline-positioning';

// Real constants from TimelineConfig: height = baseRadius * 4 = 24, radius = baseRadius * 1.5 = 9
const H = 24;
const R = 9;

const slotLayout = (
  rowCount: number,
  gaps: RowGap[],
  reverseSort: boolean,
): SlotLayout => ({
  gaps,
  slotCount: rowCount + getGapRowCount(gaps),
  reverseSort,
});

// ---------------------------------------------------------------------------
// getRowY — ascending sort (reverseSort = false)
// N1=3 ascending groups, N2=3 descending groups, a 100-row gap between them
// ---------------------------------------------------------------------------

describe('getRowY — ascending sort', () => {
  const layout = slotLayout(6, [{ index: 3, rowCount: 100 }], false);

  it('first ascending group (i=0) appears at y = 2*H (very top)', () => {
    expect(getRowY(0, layout)).toBe(2 * H);
  });

  it('ascending groups increase y linearly', () => {
    expect(getRowY(1, layout)).toBe(3 * H);
    expect(getRowY(2, layout)).toBe(4 * H);
  });

  it('first descending group is shifted down by the gap', () => {
    expect(getRowY(3, layout)).toBe(105 * H);
  });

  it('descending groups also increase y linearly', () => {
    expect(getRowY(4, layout)).toBe(106 * H);
    expect(getRowY(5, layout)).toBe(107 * H);
  });
});

// ---------------------------------------------------------------------------
// getRowY — descending sort (reverseSort = true)
// Same group counts; newest-first so HIGH indices → LOW y (top of SVG)
// ---------------------------------------------------------------------------

describe('getRowY — descending sort', () => {
  const layout = slotLayout(6, [{ index: 3, rowCount: 100 }], true);

  it('newest descending group (i = N-1 = 5) appears at y = 2*H (very top)', () => {
    expect(getRowY(5, layout)).toBe(2 * H);
  });

  it('older descending groups have progressively larger y (further from top)', () => {
    expect(getRowY(4, layout)).toBe(3 * H);
    expect(getRowY(3, layout)).toBe(4 * H);
  });

  it('newest ascending group is below the gap', () => {
    expect(getRowY(2, layout)).toBe(105 * H);
  });

  it('older ascending groups have progressively larger y (further toward bottom)', () => {
    expect(getRowY(1, layout)).toBe(106 * H);
    expect(getRowY(0, layout)).toBe(107 * H);
  });
});

describe('getRowY with several gaps', () => {
  const gaps = [
    { index: 2, rowCount: 10 },
    { index: 2, rowCount: 5 },
    { index: 4, rowCount: 20 },
  ];

  it('offsets each row by every gap row before it, ascending', () => {
    const layout = slotLayout(6, gaps, false);
    expect(getRowY(1, layout)).toBe(3 * H);
    expect(getRowY(2, layout)).toBe(19 * H);
    expect(getRowY(3, layout)).toBe(20 * H);
    expect(getRowY(4, layout)).toBe(41 * H);
    expect(getRowY(5, layout)).toBe(42 * H);
  });

  it('offsets each row by every gap row before it, descending', () => {
    const layout = slotLayout(6, gaps, true);
    expect(getRowY(5, layout)).toBe(2 * H);
    expect(getRowY(4, layout)).toBe(3 * H);
    expect(getRowY(3, layout)).toBe(24 * H);
    expect(getRowY(2, layout)).toBe(25 * H);
    expect(getRowY(1, layout)).toBe(41 * H);
    expect(getRowY(0, layout)).toBe(42 * H);
  });
});

// ---------------------------------------------------------------------------
// getGapBlocks
// ---------------------------------------------------------------------------

describe('getGapBlocks', () => {
  it('ascending: gap starts at row index+2 minus radius', () => {
    const [block] = getGapBlocks(
      slotLayout(6, [{ index: 3, rowCount: 100 }], false),
    );
    expect(block.top).toBe(5 * H - R);
    expect(block.height).toBe(100 * H + R);
  });

  it('descending: gap starts below the descending rows (symmetrical)', () => {
    const [block] = getGapBlocks(
      slotLayout(6, [{ index: 3, rowCount: 100 }], true),
    );
    expect(block.top).toBe(5 * H - R);
  });

  it('ascending with only asc events (gap after the last row): block is below all rows', () => {
    const layout = slotLayout(3, [{ index: 3, rowCount: 100 }], false);
    const [block] = getGapBlocks(layout);
    expect(block.top).toBe(5 * H - R);
    expect(block.top).toBeGreaterThan(getRowY(2, layout));
  });

  it('descending with only asc events (gap before the first row): block is below all rows', () => {
    const layout = slotLayout(3, [{ index: 0, rowCount: 100 }], true);
    expect(getRowY(2, layout)).toBe(2 * H);
    expect(getRowY(0, layout)).toBe(4 * H);
    const [block] = getGapBlocks(layout);
    expect(block.top).toBe(5 * H - R);
  });

  it('stacks gaps at the same index in list order', () => {
    const gaps = [
      { index: 2, rowCount: 10 },
      { index: 2, rowCount: 5 },
    ];
    const ascending = getGapBlocks(slotLayout(4, gaps, false));
    expect(ascending.map((block) => block.top)).toEqual([
      4 * H - R,
      14 * H - R,
    ]);
    const descending = getGapBlocks(slotLayout(4, gaps, true));
    expect(descending.map((block) => block.top)).toEqual([
      9 * H - R,
      4 * H - R,
    ]);
  });
});

// ---------------------------------------------------------------------------
// getWindowBounds
// ---------------------------------------------------------------------------

describe('getWindowBounds', () => {
  const visibleRows = (
    layout: SlotLayout,
    rowCount: number,
    bandTop: number,
    bandHeight: number,
  ) => {
    const rows: number[] = [];
    for (let i = 0; i < rowCount; i++) {
      const y = getRowY(i, layout);
      if (y >= bandTop && y <= bandTop + bandHeight) {
        rows.push(i);
      }
    }
    return rows;
  };

  const gapLists: RowGap[][] = [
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
      it(`contains every row whose y is in the band (gap list ${gapListIndex}, ${reverseSort ? 'descending' : 'ascending'})`, () => {
        const rowCount = 20;
        const layout = slotLayout(rowCount, gaps, reverseSort);
        const height = (layout.slotCount + 4) * H;
        for (let bandTop = -2 * H; bandTop < height; bandTop += H / 3) {
          for (const bandHeight of [H / 2, 3 * H, 10 * H]) {
            const [start, end] = getWindowBounds({
              bandTop,
              bandHeight,
              rowCount,
              overscan: 0,
              slotLayout: layout,
            });
            for (const row of visibleRows(
              layout,
              rowCount,
              bandTop,
              bandHeight,
            )) {
              expect(row).toBeGreaterThanOrEqual(start);
              expect(row).toBeLessThan(end);
            }
            for (let i = start; i < end; i++) {
              const y = getRowY(i, layout);
              expect(y).toBeGreaterThanOrEqual(bandTop - H);
              expect(y).toBeLessThanOrEqual(bandTop + bandHeight + H);
            }
          }
        }
      });
    }
  }

  it('skips rows hidden behind a gap in the band', () => {
    const layout = slotLayout(
      10,
      [
        { index: 3, rowCount: 50 },
        { index: 6, rowCount: 50 },
      ],
      false,
    );
    expect(
      getWindowBounds({
        bandTop: 20 * H,
        bandHeight: 10 * H,
        rowCount: 10,
        overscan: 0,
        slotLayout: layout,
      }),
    ).toEqual([0, 0]);
    expect(
      getWindowBounds({
        bandTop: 50 * H,
        bandHeight: 10 * H,
        rowCount: 10,
        overscan: 0,
        slotLayout: layout,
      }),
    ).toEqual([3, 6]);
  });
});

// ---------------------------------------------------------------------------
// removePanelGapFromBand
// ---------------------------------------------------------------------------

describe('removePanelGapFromBand', () => {
  const mapBand = (bandTop: number, bandHeight: number) =>
    removePanelGapFromBand({
      bandHeight,
      bandTop,
      panelHeight: 200,
      panelTop: 300,
    });

  it('leaves a band above the panel unchanged', () => {
    expect(mapBand(100, 100)).toEqual({ bandHeight: 100, bandTop: 100 });
  });

  it('subtracts the panel height from a band below it', () => {
    expect(mapBand(600, 100)).toEqual({ bandHeight: 100, bandTop: 400 });
  });

  it('removes the panel gap from a band spanning it', () => {
    expect(mapBand(200, 400)).toEqual({ bandHeight: 200, bandTop: 200 });
  });

  it('maps a band inside the panel to its insertion point', () => {
    expect(mapBand(350, 100)).toEqual({ bandHeight: 0, bandTop: 300 });
  });
});

// ---------------------------------------------------------------------------
// No-overlap invariants
// ---------------------------------------------------------------------------

describe('no overlap: ascending sort', () => {
  const N1 = 3;
  const pending = 100;
  const layout = slotLayout(6, [{ index: N1, rowCount: pending }], false);
  const [{ top: blockY, height: blockH }] = getGapBlocks(layout);

  it('pending block is NOT at the top (y > 2*H)', () => {
    expect(blockY).toBeGreaterThan(2 * H);
  });

  it('pending block starts below the last ascending row', () => {
    expect(blockY).toBeGreaterThanOrEqual(getRowY(N1 - 1, layout) + R);
  });

  it('pending block ends at or before the first descending row', () => {
    expect(blockY + blockH).toBeLessThanOrEqual(getRowY(N1, layout) + R);
  });

  it('ascending events are strictly above descending events (no direct adjacency)', () => {
    expect(getRowY(N1, layout) - getRowY(N1 - 1, layout)).toBeGreaterThan(H);
  });
});

describe('no overlap: descending sort', () => {
  const N1 = 3;
  const fLen = 6;
  const pending = 100;
  const layout = slotLayout(fLen, [{ index: N1, rowCount: pending }], true);
  const [{ top: blockY, height: blockH }] = getGapBlocks(layout);

  it('pending block is NOT at the very top (y > 2*H)', () => {
    expect(blockY).toBeGreaterThan(2 * H);
  });

  it('descending events are at the top (newest desc row y = 2*H)', () => {
    expect(getRowY(fLen - 1, layout)).toBe(2 * H);
  });

  it('pending block starts below the oldest descending row', () => {
    expect(blockY).toBeGreaterThanOrEqual(getRowY(N1, layout) + R);
  });

  it('pending block ends at or before the newest ascending row', () => {
    expect(blockY + blockH).toBeLessThanOrEqual(getRowY(N1 - 1, layout) + R);
  });

  it('ascending events are strictly below descending events', () => {
    expect(getRowY(N1 - 1, layout) - getRowY(N1, layout)).toBeGreaterThan(H);
  });

  it('oldest ascending group is at the bottom (highest y)', () => {
    expect(getRowY(0, layout)).toBe((fLen + pending + 1) * H);
  });
});

// ---------------------------------------------------------------------------
// Edge case: only ascending cursor loaded (gap after the last row)
// ---------------------------------------------------------------------------

describe('edge case: only ascending events loaded', () => {
  const fLen = 3;
  const layout = slotLayout(fLen, [{ index: fLen, rowCount: 100 }], false);

  it('ascending events appear at the top (y starts at 2*H)', () => {
    expect(getRowY(0, layout)).toBe(2 * H);
    expect(getRowY(1, layout)).toBe(3 * H);
    expect(getRowY(2, layout)).toBe(4 * H);
  });

  it('pending block is below all loaded rows, NOT at the top', () => {
    const [{ top: blockY }] = getGapBlocks(layout);
    expect(blockY).toBeGreaterThan(2 * H);
    expect(blockY).toBeGreaterThan(getRowY(fLen - 1, layout));
  });
});

// ---------------------------------------------------------------------------
// Edge case: only descending cursor loaded first (gap before the first row)
// ---------------------------------------------------------------------------

describe('edge case: only descending events loaded (desc page arrived first)', () => {
  const fLen = 3;
  const gaps = [{ index: 0, rowCount: 100 }];

  it('ascending sort: first desc group is shifted down by the gap', () => {
    expect(getRowY(0, slotLayout(fLen, gaps, false))).toBe(102 * H);
  });

  it('ascending sort: pending block is at the very top (before desc events)', () => {
    const [{ top }] = getGapBlocks(slotLayout(fLen, gaps, false));
    expect(top).toBe(2 * H - R);
  });

  it('descending sort: newest desc group (i = fLen-1) appears at top', () => {
    expect(getRowY(fLen - 1, slotLayout(fLen, gaps, true))).toBe(2 * H);
  });
});
