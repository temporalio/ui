import { describe, expect, it } from 'vitest';

import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_OUTLINE_PADDING,
  EVENT_GROUP_ROW_OVERFLOW,
  MIN_TIMELINE_HEIGHT,
  PANEL_OFFSET,
  RADIUS,
  ROW_HEIGHT,
  RUN_HEADING_SPACING,
} from '../constants';
import { TimelineLayout } from './timeline-layout';
import type { LoadingGap, RunSection } from '../source/timeline-rows';

type TimelineLayoutInput = ConstructorParameters<typeof TimelineLayout>[0];

/** The height of `count` rows. */
const rows = (count: number) => count * ROW_HEIGHT;

const loadingGap = (index: number, rowCount: number): LoadingGap => ({
  kind: 'loading',
  index,
  rowCount,
});
const ONE_RUN: RunSection[] = [{ runId: 'run-a', firstRowIndex: 0 }];
const oneRunWithGap = (index: number, rowCount: number): RunSection[] => [
  { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(index, rowCount) },
];
const HEADER_HEIGHT = 32;
const EVENT_GROUP_EXPANSION =
  EVENT_GROUP_ROW_OVERFLOW + HEADER_HEIGHT + EVENT_GROUP_HEADER_SPACING;
const PANEL_HEIGHT = 200;

const rowYs = (layout: TimelineLayout, rowCount: number) =>
  Array.from({ length: rowCount }, (_, index) => layout.getRowY(index));

describe('TimelineLayout Run headers', () => {
  const twoRuns: RunSection[] = [
    { runId: 'run-a', firstRowIndex: 0 },
    { runId: 'run-b', firstRowIndex: 2 },
  ];

  it('places rows from the top with a header above each Run’s rows', () => {
    const layout = new TimelineLayout({ rowCount: 4, runSections: twoRuns });

    expect(layout.runHeaderPlacements).toEqual([
      { runId: 'run-a', y: rows(1), headingTop: null },
      { runId: 'run-b', y: rows(4), headingTop: null },
    ]);
    expect(rowYs(layout, 4)).toEqual([rows(2), rows(3), rows(5), rows(6)]);
    expect(layout.gapBlocks).toEqual([]);
    expect(layout.panelTop).toBeNull();
    expect(layout.eventGroupBounds).toBeUndefined();
  });

  it('opens a heading above every Run’s header, the first at the top edge and the rest after a gap, when headings show', () => {
    const layout = new TimelineLayout({
      rowCount: 4,
      runSections: twoRuns,
      showRunHeadings: true,
    });

    expect(layout.runHeaderPlacements).toEqual([
      {
        runId: 'run-a',
        y: rows(1.5) + RUN_HEADING_SPACING,
        headingTop: 0,
      },
      {
        runId: 'run-b',
        y: rows(5.5) + 3 * RUN_HEADING_SPACING,
        headingTop: rows(4) + 2 * RUN_HEADING_SPACING,
      },
    ]);
    expect(layout.getRowY(0)).toBe(rows(2.5) + RUN_HEADING_SPACING);
    expect(layout.getRowY(2)).toBe(rows(6.5) + 3 * RUN_HEADING_SPACING);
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
    expect(runAGap.top).toBe(rows(4) - RADIUS);
    expect(runB.y).toBe(rows(14));
    expect(runBGap.top).toBe(rows(15) - RADIUS);
    expect(layout.getRowY(2)).toBe(rows(20));
  });

  it('keeps a panel open on a Run’s last row above the next Run’s header', () => {
    const layout = new TimelineLayout({
      rowCount: 4,
      runSections: twoRuns,
      panel: { rowIndex: 1, height: PANEL_HEIGHT },
    });

    expect(layout.panelTop).toBeLessThan(layout.runHeaderPlacements[1].y);
    expect(layout.runHeaderPlacements[1].y).toBe(rows(4) + PANEL_HEIGHT);
  });
});

describe('TimelineLayout rows and height', () => {
  it('keeps a minimum total height', () => {
    expect(
      new TimelineLayout({ rowCount: 0, runSections: ONE_RUN }).totalHeight,
    ).toBe(MIN_TIMELINE_HEIGHT);
    expect(
      new TimelineLayout({ rowCount: 10, runSections: ONE_RUN }).totalHeight,
    ).toBe(rows(12));
  });

  it('adds an open panel’s height on top of the minimum height', () => {
    const layout = new TimelineLayout({
      rowCount: 1,
      runSections: ONE_RUN,
      panel: { rowIndex: 0, height: PANEL_HEIGHT },
    });

    expect(layout.totalHeight).toBe(MIN_TIMELINE_HEIGHT + PANEL_HEIGHT);
  });

  it.each([
    {
      name: 'above every row',
      gapIndex: 0,
      rowCount: 3,
      rowYsInRows: [102, 103, 104],
      gapTopInRows: 2,
      totalHeightInRows: 105,
    },
    {
      name: 'between rows',
      gapIndex: 2,
      rowCount: 4,
      rowYsInRows: [2, 3, 104, 105],
      gapTopInRows: 4,
      totalHeightInRows: 106,
    },
    {
      name: 'below every row',
      gapIndex: 3,
      rowCount: 3,
      rowYsInRows: [2, 3, 4],
      gapTopInRows: 5,
      totalHeightInRows: 105,
    },
  ])(
    'places a 100-row loading gap $name',
    ({ gapIndex, rowCount, rowYsInRows, gapTopInRows, totalHeightInRows }) => {
      const layout = new TimelineLayout({
        rowCount,
        runSections: oneRunWithGap(gapIndex, 100),
      });

      expect(rowYs(layout, rowCount)).toEqual(rowYsInRows.map(rows));
      expect(layout.gapBlocks).toEqual([
        {
          runId: 'run-a',
          kind: 'loading',
          top: rows(gapTopInRows) - RADIUS,
          height: rows(100) + RADIUS,
        },
      ]);
      expect(layout.totalHeight).toBe(rows(totalHeightInRows));
    },
  );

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

    expect(rowYs(layout, 6)).toEqual([2, 3, 15, 16, 19, 20].map(rows));
    expect(layout.gapBlocks).toEqual([
      {
        runId: 'run-a',
        kind: 'loading',
        top: rows(4) - RADIUS,
        height: rows(10) + RADIUS,
      },
      {
        runId: 'run-b',
        kind: 'error',
        top: rows(17) - RADIUS,
        height: rows(1) + RADIUS,
      },
      {
        runId: 'run-c',
        kind: 'loading',
        top: rows(21) - RADIUS,
        height: rows(20) + RADIUS,
      },
    ]);
    expect(layout.totalHeight).toBe(rows(41));
  });
});

describe('TimelineLayout open panel', () => {
  it('shifts rows below the open row', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: PANEL_HEIGHT },
    });

    expect(layout.getRowY(3)).toBe(rows(5));
    expect(layout.getRowY(4)).toBe(rows(6));
    expect(layout.getRowY(5)).toBe(rows(7) + PANEL_HEIGHT);
    expect(layout.panelTop).toBe(rows(6) + PANEL_OFFSET);
    expect(layout.totalHeight).toBe(rows(12) + PANEL_HEIGHT);
  });

  it('places the panel but shifts nothing before its height is known', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      panel: { rowIndex: 4, height: 0 },
    });

    expect(layout.getRowY(5)).toBe(rows(7));
    expect(layout.panelTop).toBe(rows(6) + PANEL_OFFSET);
  });

  it('moves a loading gap below the panel down with the rows', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: oneRunWithGap(5, 10),
      panel: { rowIndex: 2, height: PANEL_HEIGHT },
    });

    expect(layout.gapBlocks[0].top).toBe(rows(7) + PANEL_HEIGHT - RADIUS);
    expect(layout.getRowY(5)).toBe(rows(17) + PANEL_HEIGHT);
  });

  it('puts the panel directly under its row, above a gap at the next index', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: oneRunWithGap(3, 10),
      panel: { rowIndex: 2, height: PANEL_HEIGHT },
    });

    expect(layout.panelTop).toBe(rows(4) + PANEL_OFFSET);
    expect(layout.gapBlocks[0].top).toBe(rows(5) + PANEL_HEIGHT - RADIUS);
  });
});

describe('TimelineLayout selected event group', () => {
  const eventGroup = {
    headerIndex: 2,
    bottomIndex: 5,
    headerHeight: HEADER_HEIGHT,
  };
  const headerTop = rows(4.5) + EVENT_GROUP_ROW_OVERFLOW;
  const outlineTop = headerTop + HEADER_HEIGHT;
  const outlineHeight =
    rows(7.5) +
    EVENT_GROUP_EXPANSION +
    EVENT_GROUP_OUTLINE_PADDING -
    outlineTop;

  it('shifts rows inside and below the group', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup,
    });

    expect(layout.getRowY(1)).toBe(rows(3));
    expect(layout.getRowY(2)).toBe(rows(4));
    expect(layout.getRowY(3)).toBe(rows(5) + EVENT_GROUP_EXPANSION);
    expect(layout.getRowY(5)).toBe(rows(7) + EVENT_GROUP_EXPANSION);
    expect(layout.getRowY(6)).toBe(
      rows(8) + EVENT_GROUP_EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
    expect(layout.eventGroupBounds).toEqual({
      headerTop,
      outlineTop,
      outlineHeight,
    });
    expect(layout.totalHeight).toBe(
      rows(12) + EVENT_GROUP_EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
  });

  it('draws no outline below a header with no rows', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup: {
        headerIndex: 2,
        bottomIndex: 2,
        headerHeight: HEADER_HEIGHT,
      },
    });

    expect(layout.eventGroupBounds?.outlineHeight).toBe(0);
    expect(layout.getRowY(3)).toBe(
      rows(5) + EVENT_GROUP_EXPANSION + EVENT_GROUP_FOOTER_SPACING,
    );
  });

  it('places the panel below the group header', () => {
    const layout = new TimelineLayout({
      rowCount: 10,
      runSections: ONE_RUN,
      eventGroup,
      panel: { rowIndex: 3, height: PANEL_HEIGHT },
    });

    expect(layout.panelTop).toBe(
      rows(5) + EVENT_GROUP_EXPANSION + PANEL_OFFSET,
    );
    expect(layout.getRowY(4)).toBe(
      rows(6) + EVENT_GROUP_EXPANSION + PANEL_HEIGHT,
    );
  });

  it.each([
    {
      name: 'above the group',
      panelRowIndex: 1,
      shift: PANEL_HEIGHT,
      stretch: 0,
    },
    {
      name: 'on a lifecycle row',
      panelRowIndex: 3,
      shift: 0,
      stretch: PANEL_HEIGHT,
    },
    {
      name: 'on the last row',
      panelRowIndex: 5,
      shift: 0,
      stretch: PANEL_HEIGHT,
    },
    { name: 'below the group', panelRowIndex: 7, shift: 0, stretch: 0 },
  ])(
    'moves or stretches the outline for a panel open $name',
    ({ panelRowIndex, shift, stretch }) => {
      const layout = new TimelineLayout({
        rowCount: 10,
        runSections: ONE_RUN,
        eventGroup,
        panel: { rowIndex: panelRowIndex, height: PANEL_HEIGHT },
      });

      expect(layout.eventGroupBounds).toEqual({
        headerTop: headerTop + shift,
        outlineTop: outlineTop + shift,
        outlineHeight: outlineHeight + stretch,
      });
    },
  );
});

describe('TimelineLayout getWindowBounds', () => {
  it('mounts the first 100 rows before the band is known', () => {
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

  it('mounts the overscan rows next to a band that shows no rows', () => {
    const layout = new TimelineLayout({ rowCount: 100, runSections: ONE_RUN });

    expect(
      layout.getWindowBounds({
        bandTop: rows(-10),
        bandHeight: rows(5),
        overscan: 12,
      }),
    ).toEqual([0, 12]);
    expect(
      layout.getWindowBounds({
        bandTop: rows(200),
        bandHeight: rows(5),
        overscan: 12,
      }),
    ).toEqual([88, 100]);
  });

  it('counts overscan in rows, across the selected event group', () => {
    const layout = new TimelineLayout({
      rowCount: 20,
      runSections: ONE_RUN,
      eventGroup: { headerIndex: 4, bottomIndex: 8, headerHeight: 200 },
    });
    const [start] = layout.getWindowBounds({
      bandTop: layout.getRowY(5),
      bandHeight: ROW_HEIGHT,
      overscan: 3,
    });

    expect(start).toBe(2);
  });

  it.each<[string, Omit<TimelineLayoutInput, 'rowCount'>]>([
    ['no gaps', { runSections: ONE_RUN }],
    ['one gap', { runSections: oneRunWithGap(4, 7) }],
    [
      'gaps at the ends and sharing an index with a header',
      {
        runSections: [
          { runId: 'run-a', firstRowIndex: 0, gap: loadingGap(0, 3) },
          { runId: 'run-b', firstRowIndex: 5, gap: loadingGap(5, 9) },
          { runId: 'run-c', firstRowIndex: 12, gap: loadingGap(12, 6) },
          { runId: 'run-d', firstRowIndex: 20, gap: loadingGap(20, 4) },
        ],
      },
    ],
    [
      'a panel above a gap',
      {
        runSections: oneRunWithGap(10, 5),
        panel: { rowIndex: 6, height: 150 },
      },
    ],
    [
      'Run headers between rows',
      {
        runSections: [
          { runId: 'run-a', firstRowIndex: 0 },
          { runId: 'run-b', firstRowIndex: 7 },
          { runId: 'run-c', firstRowIndex: 7, gap: loadingGap(7, 4) },
          { runId: 'run-d', firstRowIndex: 15 },
        ],
        showRunHeadings: true,
      },
    ],
    [
      'a panel inside an event group',
      {
        runSections: ONE_RUN,
        panel: { rowIndex: 5, height: 90 },
        eventGroup: { headerIndex: 3, bottomIndex: 8, headerHeight: 40 },
      },
    ],
  ])('mounts exactly the rows in the band (%s)', (_, input) => {
    const rowCount = 20;
    const layout = new TimelineLayout({ rowCount, ...input });
    for (
      let bandTop = rows(-2);
      bandTop < layout.totalHeight + rows(2);
      bandTop += rows(1 / 3)
    ) {
      for (const bandHeight of [rows(0.5), rows(3), rows(10)]) {
        const [start, end] = layout.getWindowBounds({
          bandTop,
          bandHeight,
          overscan: 0,
        });
        for (let index = 0; index < rowCount; index++) {
          const y = layout.getRowY(index);
          const isInBand = y >= bandTop && y <= bandTop + bandHeight;
          expect(index >= start && index < end).toBe(isInBand);
        }
      }
    }
  });
});
