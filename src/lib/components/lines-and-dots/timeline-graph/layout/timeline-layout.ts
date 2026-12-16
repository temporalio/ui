import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
} from '../constants';
import type { LoadingGap, LoadingGapKind } from '../rows/timeline-rows';

const MIN_TIMELINE_HEIGHT = 120;
const PANEL_OFFSET = 1.33 * RADIUS;
const EVENT_GROUP_OUTLINE_PADDING = 4;
const CANVAS_TOP_PADDING = ROW_HEIGHT / 2;
const UNKNOWN_BAND_ROW_LIMIT = 100;

export type OpenPanel = {
  rowIndex: number;
  height: number;
};

export type OpenEventGroup = {
  headerIndex: number;
  bottomIndex: number;
  headerHeight: number;
};

export type TimelineLayoutInput = {
  rowCount: number;
  loadingGaps?: readonly LoadingGap[];
  panel?: OpenPanel;
  eventGroup?: OpenEventGroup;
};

export type GapBlock = {
  runId: string;
  kind: LoadingGapKind;
  top: number;
  height: number;
};

export type EventGroupBounds = {
  headerTop: number;
  outlineTop: number;
  outlineHeight: number;
};

export type Band = {
  bandTop: number;
  bandHeight: number;
};

/**
 * Space that isn't a row: the workflow row at the top, a Run's skeleton or
 * error row, the details panel under the open row, or the space the selected
 * event group's header and footer open. `rowsAbove` is how many rows sit above
 * it.
 */
type Spacer =
  | { kind: 'workflowRow'; rowsAbove: 0; height: number }
  | { kind: 'gap'; rowsAbove: number; height: number; gap: LoadingGap }
  | { kind: 'panel'; rowsAbove: number; height: number }
  | { kind: 'eventGroupHeader'; rowsAbove: number; height: number }
  | { kind: 'eventGroupFooter'; rowsAbove: number; height: number };

/** Consecutive rows with nothing between them. */
type RowRange = {
  kind: 'rows';
  firstIndex: number;
  count: number;
  height: number;
};

type LayoutItem = RowRange | Spacer;

type PlacedItem<Item extends LayoutItem = LayoutItem> = Item & { top: number };

const SPACER_ORDER: Record<Spacer['kind'], number> = {
  workflowRow: 0,
  panel: 1,
  eventGroupHeader: 2,
  eventGroupFooter: 3,
  gap: 4,
};

function getSpacers({
  loadingGaps = [],
  panel,
  eventGroup,
}: TimelineLayoutInput): Spacer[] {
  const spacers: Spacer[] = [
    { kind: 'workflowRow', rowsAbove: 0, height: ROW_HEIGHT },
  ];
  for (const gap of loadingGaps) {
    spacers.push({
      kind: 'gap',
      rowsAbove: gap.index,
      height: gap.rowCount * ROW_HEIGHT,
      gap,
    });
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
  return spacers.sort(
    (a, b) =>
      a.rowsAbove - b.rowsAbove || SPACER_ORDER[a.kind] - SPACER_ORDER[b.kind],
  );
}

/** Rows and spacers in on-screen order, each with its top (px). */
function placeItems(rowCount: number, spacers: Spacer[]): PlacedItem[] {
  const items: PlacedItem[] = [];
  let top = CANVAS_TOP_PADDING;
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

/**
 * The header sits in the space its spacer opens. The outline runs from below
 * the header to the footer's spacer, so it covers the group's rows and a panel
 * open on any of them.
 */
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
 * Geometry for one render of the timeline. The workflow row, rows, loading
 * gaps, the details panel and the selected event group's header and footer are
 * laid out as one list of items in on-screen order, each placed below the one
 * before it. Rows are positioned by index, index 0 at the top; a row's y is the
 * center line of its dots, in px from the top of the canvas.
 */
export class TimelineLayout {
  readonly totalHeight: number;
  readonly workflowRowY: number;
  readonly panelTop: number | null;
  readonly gapBlocks: GapBlock[];
  readonly eventGroupBounds: EventGroupBounds | undefined;

  private readonly _rowCount: number;
  private readonly _rowRanges: PlacedItem<RowRange>[];

  constructor(input: TimelineLayoutInput) {
    const { rowCount, eventGroup } = input;
    const items = placeItems(rowCount, getSpacers(input));
    this._rowCount = rowCount;
    this._rowRanges = items.filter(isRowRange);

    let contentBottom = CANVAS_TOP_PADDING;
    let spacingHeight = 0;
    let workflowRowY = 0;
    let panelItem: PlacedItem | undefined;
    let headerItem: PlacedItem | undefined;
    let footerItem: PlacedItem | undefined;
    this.gapBlocks = [];
    for (const item of items) {
      contentBottom = item.top + item.height;
      switch (item.kind) {
        case 'rows':
          break;
        case 'workflowRow':
          workflowRowY = item.top + item.height / 2;
          break;
        case 'gap':
          this.gapBlocks.push({
            runId: item.gap.runId,
            kind: item.gap.kind,
            top: item.top + ROW_HEIGHT / 2 - RADIUS,
            height: item.height + RADIUS,
          });
          break;
        case 'panel':
          spacingHeight += item.height;
          panelItem = item;
          break;
        case 'eventGroupHeader':
          spacingHeight += item.height;
          headerItem = item;
          break;
        case 'eventGroupFooter':
          spacingHeight += item.height;
          footerItem = item;
          break;
      }
    }

    this.workflowRowY = workflowRowY;
    this.totalHeight = Math.max(
      contentBottom + ROW_HEIGHT / 2,
      MIN_TIMELINE_HEIGHT + spacingHeight,
    );
    this.panelTop = panelItem
      ? panelItem.top - ROW_HEIGHT / 2 + PANEL_OFFSET
      : null;
    this.eventGroupBounds =
      eventGroup && headerItem && footerItem
        ? getEventGroupBounds(eventGroup, headerItem, footerItem)
        : undefined;
  }

  getRowY(index: number): number {
    const range =
      this._rowRanges[
        findLast(this._rowRanges, (candidate) => candidate.firstIndex <= index)
      ];
    return range.top + (index - range.firstIndex + 0.5) * ROW_HEIGHT;
  }

  /**
   * The [start, end) row-index range to mount: every row whose center line is
   * in the band, plus `overscan` rows on each side.
   */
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
    if (firstVisible >= endVisible) {
      return [0, 0];
    }
    return [
      Math.max(0, firstVisible - overscan),
      Math.min(rowCount, endVisible + overscan),
    ];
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
