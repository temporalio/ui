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
  RunHeader,
} from '../rows/timeline-rows';

const MIN_TIMELINE_HEIGHT = 120;
const PANEL_OFFSET = 1.33 * RADIUS;
const EVENT_GROUP_OUTLINE_PADDING = 4;
const CANVAS_TOP_PADDING = ROW_HEIGHT / 2;
const UNKNOWN_BAND_ROW_LIMIT = 100;
const SINGLE_RUN_HEADERS: readonly RunHeader[] = [
  { runId: '', firstRowIndex: 0 },
];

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
  /** In on-screen order. Defaults to one header above every row. */
  runHeaders?: readonly RunHeader[];
  /** Puts a heading above each Run's header, for a range of more than one. */
  showRunHeadings?: boolean;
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

/**
 * Where a Run's header row sits: `y` is its center line, and `headingTop`, set
 * when Run headings show, is the top of the heading above it.
 */
export type RunHeaderPlacement = {
  runId: string;
  y: number;
  headingTop: number | null;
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
 * Space that isn't a row: a Run's header row, a Run's skeleton or error row, the details panel under the open row, or the space the selected
 * event group's header and footer open. `rowsAbove` is how many rows sit above
 * it.
 */
type Spacer =
  | {
      kind: 'runHeader';
      rowsAbove: number;
      height: number;
      header: RunHeader;
      section: number;
      /** From the spacer's top to its heading's, or null with no heading. */
      headingOffset: number | null;
    }
  | {
      kind: 'gap';
      rowsAbove: number;
      height: number;
      gap: LoadingGap;
      section: number;
    }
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

/**
 * At the same row index, space that belongs to the row above (the panel, the
 * event group's header and footer) comes first. Then a Run's header and gap
 * come in section order, header before gap, so a gap closing one Run's section
 * stays above the next Run's header.
 */
const SPACER_ORDER: Record<Spacer['kind'], number> = {
  panel: 0,
  eventGroupHeader: 1,
  eventGroupFooter: 2,
  runHeader: 3,
  gap: 4,
};

const sectionOf = (spacer: Spacer): number =>
  spacer.kind === 'runHeader' || spacer.kind === 'gap' ? spacer.section : -1;

function compareSpacers(a: Spacer, b: Spacer): number {
  return (
    a.rowsAbove - b.rowsAbove ||
    sectionOf(a) - sectionOf(b) ||
    SPACER_ORDER[a.kind] - SPACER_ORDER[b.kind]
  );
}

/**
 * The section a gap belongs to: its Run's, or else the last header at or
 * above it.
 */
function getGapSection(
  gap: LoadingGap,
  runHeaders: readonly RunHeader[],
): number {
  const runSection = runHeaders.findIndex(
    (header) => header.runId === gap.runId,
  );
  if (runSection !== -1) {
    return runSection;
  }
  return runHeaders.findLastIndex(
    (header) => header.firstRowIndex <= gap.index,
  );
}

function getSpacers({
  runHeaders = SINGLE_RUN_HEADERS,
  showRunHeadings = false,
  loadingGaps = [],
  panel,
  eventGroup,
}: TimelineLayoutInput): Spacer[] {
  const spacers: Spacer[] = runHeaders.map((header, section) => {
    if (!showRunHeadings) {
      return {
        kind: 'runHeader',
        rowsAbove: header.firstRowIndex,
        height: ROW_HEIGHT,
        header,
        section,
        headingOffset: null,
      };
    }
    const headingOffset = section === 0 ? 0 : RUN_HEADING_SPACING;
    return {
      kind: 'runHeader',
      rowsAbove: header.firstRowIndex,
      height:
        headingOffset + RUN_HEADING_HEIGHT + RUN_HEADING_SPACING + ROW_HEIGHT,
      header,
      section,
      headingOffset,
    };
  });
  for (const gap of loadingGaps) {
    spacers.push({
      kind: 'gap',
      rowsAbove: gap.index,
      height: gap.rowCount * ROW_HEIGHT,
      gap,
      section: getGapSection(gap, runHeaders),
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
  return spacers.sort(compareSpacers);
}

/** Rows and spacers in on-screen order, each with its top (px). */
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
 * Geometry for one render of the timeline. Run headers, rows, loading gaps, the details panel and the selected event group's header and footer are
 * laid out as one list of items in on-screen order, each placed below the one
 * before it. Rows are positioned by index, index 0 at the top; a row's y is the
 * center line of its dots, in px from the top of the canvas.
 */
export class TimelineLayout {
  readonly totalHeight: number;
  readonly runHeaders: RunHeaderPlacement[];
  /** The center line of the first Run's header row. */
  readonly firstHeaderY: number;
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
    let spacingHeight = 0;
    let panelItem: PlacedItem | undefined;
    let headerItem: PlacedItem | undefined;
    let footerItem: PlacedItem | undefined;
    this.gapBlocks = [];
    this.runHeaders = [];
    for (const item of items) {
      contentBottom = item.top + item.height;
      switch (item.kind) {
        case 'rows':
          break;
        case 'runHeader': {
          this.runHeaders.push({
            runId: item.header.runId,
            y: item.top + item.height - ROW_HEIGHT / 2,
            headingTop:
              item.headingOffset === null
                ? null
                : item.top + item.headingOffset,
          });
          break;
        }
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

    this.firstHeaderY = this.runHeaders.at(0)?.y ?? topPadding + ROW_HEIGHT / 2;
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
