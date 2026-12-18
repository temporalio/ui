import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
  RUN_HEADING_HEIGHT,
  RUN_HEADING_SPACING,
} from '../constants';
import type {
  LoadingGap,
  LoadingGapKind,
  RunSection,
  SelectedEventGroupRows,
} from '../source/timeline-rows';

const MIN_TIMELINE_HEIGHT = 120;
const PANEL_OFFSET = 1.33 * RADIUS;
const EVENT_GROUP_OUTLINE_PADDING = 4;
const CANVAS_TOP_PADDING = ROW_HEIGHT / 2;
const UNKNOWN_BAND_ROW_LIMIT = 100;

type OpenPanel = {
  rowIndex: number;
  height: number;
};

type OpenEventGroup = SelectedEventGroupRows & { headerHeight: number };

export type TimelineLayoutInput = {
  rowCount: number;
  runSections: readonly RunSection[];
  showRunHeadings?: boolean;
  panel?: OpenPanel;
  eventGroup?: OpenEventGroup;
};

type GapBlock = {
  runId: string;
  kind: LoadingGapKind;
  top: number;
  height: number;
};

/** `y` is the header row's center line. */
export type RunHeaderPlacement = {
  runId: string;
  y: number;
  headingTop: number | null;
};

type EventGroupBounds = {
  headerTop: number;
  outlineTop: number;
  outlineHeight: number;
};

type Band = {
  bandTop: number;
  bandHeight: number;
};

type Spacer =
  | {
      kind: 'runHeader';
      rowsAbove: number;
      height: number;
      runId: string;
      headingOffset: number | null;
    }
  | {
      kind: 'gap';
      rowsAbove: number;
      height: number;
      runId: string;
      gap: LoadingGap;
    }
  | { kind: 'panel'; rowsAbove: number; height: number }
  | { kind: 'eventGroupHeader'; rowsAbove: number; height: number }
  | { kind: 'eventGroupFooter'; rowsAbove: number; height: number };

type RowRange = {
  kind: 'rows';
  firstIndex: number;
  count: number;
  height: number;
};

type LayoutItem = RowRange | Spacer;

type PlacedItem<Item extends LayoutItem = LayoutItem> = Item & { top: number };

/**
 * At the same index, space belonging to the row above comes first. Run headers
 * and gaps tie, so the stable sort keeps a Run's gap above the next header.
 */
const SPACER_ORDER: Record<Spacer['kind'], number> = {
  panel: 0,
  eventGroupHeader: 1,
  eventGroupFooter: 2,
  runHeader: 3,
  gap: 3,
};

function compareSpacers(a: Spacer, b: Spacer): number {
  return (
    a.rowsAbove - b.rowsAbove || SPACER_ORDER[a.kind] - SPACER_ORDER[b.kind]
  );
}

function getRunHeaderSpacer(
  { runId, firstRowIndex }: RunSection,
  { showRunHeadings, isFirst }: { showRunHeadings: boolean; isFirst: boolean },
): Spacer {
  if (!showRunHeadings) {
    return {
      kind: 'runHeader',
      rowsAbove: firstRowIndex,
      height: ROW_HEIGHT,
      runId,
      headingOffset: null,
    };
  }
  const headingOffset = isFirst ? 0 : RUN_HEADING_SPACING;
  return {
    kind: 'runHeader',
    rowsAbove: firstRowIndex,
    height:
      headingOffset + RUN_HEADING_HEIGHT + RUN_HEADING_SPACING + ROW_HEIGHT,
    runId,
    headingOffset,
  };
}

function getSpacers({
  runSections,
  showRunHeadings = false,
  panel,
  eventGroup,
}: TimelineLayoutInput): Spacer[] {
  const spacers: Spacer[] = [];
  for (const [sectionIndex, section] of runSections.entries()) {
    spacers.push(
      getRunHeaderSpacer(section, {
        showRunHeadings,
        isFirst: sectionIndex === 0,
      }),
    );
    if (section.gap) {
      spacers.push({
        kind: 'gap',
        rowsAbove: section.gap.index,
        height: section.gap.rowCount * ROW_HEIGHT,
        runId: section.runId,
        gap: section.gap,
      });
    }
  }
  if (panel) {
    spacers.push({
      kind: 'panel',
      rowsAbove: panel.rowIndex + 1,
      height: panel.height,
    });
  }
  if (eventGroup) {
    spacers.push(
      {
        kind: 'eventGroupHeader',
        rowsAbove: eventGroup.headerIndex + 1,
        height:
          EVENT_GROUP_ROW_OVERFLOW +
          eventGroup.headerHeight +
          EVENT_GROUP_HEADER_SPACING,
      },
      {
        kind: 'eventGroupFooter',
        rowsAbove: eventGroup.bottomIndex + 1,
        height: EVENT_GROUP_FOOTER_SPACING,
      },
    );
  }
  return spacers.sort(compareSpacers);
}

function placeItems(
  rowCount: number,
  spacers: Spacer[],
  topPadding: number,
): PlacedItem[] {
  const items: PlacedItem[] = [];
  let top = topPadding;
  let rowsPlaced = 0;
  const place = (item: LayoutItem) => {
    items.push({ ...item, top });
    top += item.height;
  };
  const placeRowsUntil = (rowIndex: number) => {
    const count = Math.min(rowIndex, rowCount) - rowsPlaced;
    if (count <= 0) {
      return;
    }
    place({
      kind: 'rows',
      firstIndex: rowsPlaced,
      count,
      height: count * ROW_HEIGHT,
    });
    rowsPlaced += count;
  };
  for (const spacer of spacers) {
    placeRowsUntil(spacer.rowsAbove);
    place(spacer);
  }
  placeRowsUntil(rowCount);
  return items;
}

function isRowRange(item: PlacedItem): item is PlacedItem<RowRange> {
  return item.kind === 'rows';
}

/** Index of the last item for which `isAtOrBefore` holds, or -1. */
function findLast<Item>(
  items: readonly Item[],
  isAtOrBefore: (item: Item) => boolean,
): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (isAtOrBefore(items[middle])) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low - 1;
}

// The outline reaches the footer's spacer, so it also covers an open panel.
function getEventGroupBounds(
  eventGroup: OpenEventGroup,
  headerItem: PlacedItem,
  footerItem: PlacedItem,
): EventGroupBounds {
  const headerTop = headerItem.top + EVENT_GROUP_ROW_OVERFLOW;
  const outlineTop = headerTop + eventGroup.headerHeight;
  if (eventGroup.bottomIndex === eventGroup.headerIndex) {
    return { headerTop, outlineTop, outlineHeight: 0 };
  }
  return {
    headerTop,
    outlineTop,
    outlineHeight: footerItem.top + EVENT_GROUP_OUTLINE_PADDING - outlineTop,
  };
}

/**
 * Stacks rows and the space between them (Run headers, loading gaps, the
 * details panel, the event group's header and footer) top to bottom. A row's
 * y is its center line.
 */
export class TimelineLayout {
  readonly totalHeight: number;
  readonly runHeaderPlacements: RunHeaderPlacement[];
  readonly panelTop: number | null;
  readonly gapBlocks: GapBlock[];
  readonly eventGroupBounds: EventGroupBounds | undefined;

  private readonly _rowCount: number;
  private readonly _rowRanges: PlacedItem<RowRange>[];

  constructor(input: TimelineLayoutInput) {
    const { rowCount, eventGroup } = input;
    // A Run heading reaches the canvas's top edge, so it needs no padding.
    const topPadding = input.showRunHeadings ? 0 : CANVAS_TOP_PADDING;
    const items = placeItems(rowCount, getSpacers(input), topPadding);
    this._rowCount = rowCount;
    this._rowRanges = items.filter(isRowRange);

    let contentBottom = topPadding;
    const spaceBelowRows: Partial<
      Record<'panel' | 'eventGroupHeader' | 'eventGroupFooter', PlacedItem>
    > = {};
    this.gapBlocks = [];
    this.runHeaderPlacements = [];
    for (const item of items) {
      contentBottom = item.top + item.height;
      switch (item.kind) {
        case 'rows':
          break;
        case 'runHeader':
          this.runHeaderPlacements.push({
            runId: item.runId,
            y: item.top + item.height - ROW_HEIGHT / 2,
            headingTop:
              item.headingOffset === null
                ? null
                : item.top + item.headingOffset,
          });
          break;
        case 'gap':
          this.gapBlocks.push({
            runId: item.runId,
            kind: item.gap.kind,
            top: item.top + ROW_HEIGHT / 2 - RADIUS,
            height: item.height + RADIUS,
          });
          break;
        default:
          spaceBelowRows[item.kind] = item;
      }
    }

    const { panel, eventGroupHeader, eventGroupFooter } = spaceBelowRows;
    const spacingHeight = Object.values(spaceBelowRows).reduce(
      (total, item) => total + item.height,
      0,
    );
    this.totalHeight = Math.max(
      contentBottom + ROW_HEIGHT / 2,
      MIN_TIMELINE_HEIGHT + spacingHeight,
    );
    this.panelTop = panel ? panel.top - ROW_HEIGHT / 2 + PANEL_OFFSET : null;
    this.eventGroupBounds =
      eventGroup && eventGroupHeader && eventGroupFooter
        ? getEventGroupBounds(eventGroup, eventGroupHeader, eventGroupFooter)
        : undefined;
  }

  getRowY(index: number): number {
    const range =
      this._rowRanges[
        findLast(this._rowRanges, (candidate) => candidate.firstIndex <= index)
      ];
    return range.top + (index - range.firstIndex + 0.5) * ROW_HEIGHT;
  }

  /** [start, end) of the rows centered in the band, plus `overscan`. */
  getWindowBounds({
    bandTop,
    bandHeight,
    overscan,
  }: Band & { overscan: number }): [number, number] {
    const rowCount = this._rowCount;
    if (rowCount === 0 || !bandHeight) {
      return [0, Math.min(rowCount, UNKNOWN_BAND_ROW_LIMIT)];
    }
    const firstVisible = this._countRowsAbove(bandTop, {
      includeRowAtY: false,
    });
    const endVisible = this._countRowsAbove(bandTop + bandHeight, {
      includeRowAtY: true,
    });
    const start = Math.max(0, firstVisible - overscan);
    const end = Math.min(rowCount, endVisible + overscan);
    if (start >= end) {
      return [0, 0];
    }
    return [start, end];
  }

  /** How many rows have their center line above `y` (or at it, if included). */
  private _countRowsAbove(
    y: number,
    { includeRowAtY }: { includeRowAtY: boolean },
  ): number {
    const range =
      this._rowRanges[
        findLast(this._rowRanges, (candidate) => candidate.top <= y)
      ];
    if (!range) {
      return 0;
    }
    const rowsFromRangeTop = (y - range.top) / ROW_HEIGHT - 0.5;
    const rowsAbove = includeRowAtY
      ? Math.floor(rowsFromRangeTop) + 1
      : Math.ceil(rowsFromRangeTop);
    return range.firstIndex + Math.min(range.count, Math.max(0, rowsAbove));
  }
}
