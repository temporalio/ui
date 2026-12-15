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
 * Space for rows that aren't loaded yet, or for a Run's error row, opened
 * before the row at `index`. Gaps are listed in row order; several may share
 * an index.
 */
type RowGap = {
  index: number;
  rowCount: number;
};

/**
 * Rows and gaps share one sequence of slots, one row tall each, slot 0 at the
 * top: row i sits at slot i plus the gap rows before it.
 */
type SlotLayout = {
  gaps: readonly RowGap[];
};

function getGapRowCount(gaps: readonly RowGap[]): number {
  let rowCount = 0;
  for (const gap of gaps) {
    rowCount += gap.rowCount;
  }
  return rowCount;
}

function getSlotY(slot: number): number {
  return (slot + 2) * ROW_HEIGHT;
}

function getRowSlot(index: number, gaps: readonly RowGap[]): number {
  let slot = index;
  for (const gap of gaps) {
    if (gap.index > index) {
      break;
    }
    slot += gap.rowCount;
  }
  return slot;
}

/** y (px) of the center line of the row at `index`. */
function getRowY(index: number, slotLayout: SlotLayout): number {
  return getSlotY(getRowSlot(index, slotLayout.gaps));
}

/** Top and height (px) of the block drawn over each gap, in `gaps` order. */
function getGapBlocks(
  slotLayout: SlotLayout,
): { top: number; height: number }[] {
  let gapRowsBefore = 0;
  return slotLayout.gaps.map(({ index, rowCount }) => {
    const firstSlot = index + gapRowsBefore;
    gapRowsBefore += rowCount;
    return {
      top: getSlotY(firstSlot) - RADIUS,
      height: rowCount * ROW_HEIGHT + RADIUS,
    };
  });
}

/**
 * The [start, end) row-index range to mount for a visible band: the inverse
 * of getRowY, solved in closed form over each run of rows between gaps.
 */
function getWindowBounds({
  bandTop,
  bandHeight,
  rowCount,
  overscan,
  slotLayout,
}: {
  bandTop: number;
  bandHeight: number;
  rowCount: number;
  overscan: number;
  slotLayout: SlotLayout;
}): [number, number] {
  const { gaps } = slotLayout;
  if (rowCount === 0 || !bandHeight) {
    return [0, Math.min(rowCount, 100)];
  }
  const yMin = bandTop - overscan * ROW_HEIGHT;
  const yMax = bandTop + bandHeight + overscan * ROW_HEIGHT;
  const firstSlot = Math.ceil(yMin / ROW_HEIGHT - 2);
  const lastSlot = Math.floor(yMax / ROW_HEIGHT - 2);

  let start = rowCount;
  let end = 0;
  const addRun = (runStart: number, runEnd: number, gapRowsBefore: number) => {
    const visibleStart = Math.max(runStart, firstSlot - gapRowsBefore);
    const visibleEnd = Math.min(runEnd, lastSlot - gapRowsBefore + 1);
    if (visibleStart < visibleEnd) {
      start = Math.min(start, visibleStart);
      end = Math.max(end, visibleEnd);
    }
  };

  let runStart = 0;
  let gapRowsBefore = 0;
  for (const gap of gaps) {
    const runEnd = Math.min(gap.index, rowCount);
    if (runStart < runEnd) {
      addRun(runStart, runEnd, gapRowsBefore);
      runStart = runEnd;
    }
    gapRowsBefore += gap.rowCount;
  }
  addRun(runStart, rowCount, gapRowsBefore);

  return start >= end ? [0, 0] : [start, end];
}

// Rows below an open details panel are translated down by panelHeight. Convert
// the visible display-space band back to row-space before choosing which rows
// to mount, so the panel is not mistaken for additional row viewport.
function removePanelGapFromBand({
  bandHeight,
  bandTop,
  panelHeight,
  panelTop,
}: {
  bandHeight: number;
  bandTop: number;
  panelHeight: number;
  panelTop: number | null;
}): { bandHeight: number; bandTop: number } {
  if (panelTop === null || panelHeight <= 0) return { bandHeight, bandTop };

  const panelBottom = panelTop + panelHeight;
  const toRowSpace = (displayY: number) => {
    if (displayY <= panelTop) return displayY;
    if (displayY >= panelBottom) return displayY - panelHeight;
    return panelTop;
  };
  const rowTop = toRowSpace(bandTop);
  const rowBottom = toRowSpace(bandTop + bandHeight);

  return {
    bandHeight: Math.max(0, rowBottom - rowTop),
    bandTop: rowTop,
  };
}

/**
 * Row geometry for one render of the timeline: where each row sits, a block
 * for each Run's unloaded rows or error row, and the extra space an open details panel
 * or a selected event group takes. Rows are positioned by index, index 0 at
 * the top; a row's y is the center line of its dots, in px from the top of
 * the canvas.
 */
export class TimelineLayout {
  readonly totalHeight: number;
  readonly panelTop: number | null;
  readonly gapBlocks: GapBlock[];
  readonly eventGroupBounds: EventGroupBounds | undefined;
  readonly eventGroupOverscanRows: number;

  private readonly _rowCount: number;
  private readonly _slotLayout: SlotLayout;
  private readonly _panel: OpenPanel | undefined;
  private readonly _eventGroup: OpenEventGroup | undefined;
  private readonly _eventGroupExpansionHeight: number;

  constructor({
    rowCount,
    loadingGaps = [],
    panel,
    eventGroup,
  }: TimelineLayoutInput) {
    this._rowCount = rowCount;
    const gapRowCount = getGapRowCount(loadingGaps);
    this._slotLayout = { gaps: loadingGaps };
    this._panel = panel;
    this._eventGroup = eventGroup;
    this._eventGroupExpansionHeight = eventGroup
      ? EVENT_GROUP_ROW_OVERFLOW +
        eventGroup.headerHeight +
        EVENT_GROUP_HEADER_SPACING
      : 0;

    const eventGroupExtraHeight = eventGroup
      ? this._eventGroupExpansionHeight + EVENT_GROUP_FOOTER_SPACING
      : 0;
    this.eventGroupOverscanRows = Math.ceil(eventGroupExtraHeight / ROW_HEIGHT);
    this.totalHeight =
      Math.max(ROW_HEIGHT * (rowCount + gapRowCount + 2), MIN_TIMELINE_HEIGHT) +
      (panel?.height ?? 0) +
      eventGroupExtraHeight;

    this.panelTop = panel
      ? this._getBaseRowY(panel.rowIndex) +
        this._getEventGroupShift(panel.rowIndex) +
        PANEL_OFFSET
      : null;
    this.gapBlocks = getGapBlocks(this._slotLayout).map((block, index) => ({
      runId: loadingGaps[index].runId,
      kind: loadingGaps[index].kind,
      ...block,
    }));
    this.eventGroupBounds = this._buildEventGroupBounds();
  }

  getRowY(index: number): number {
    return (
      this._getBaseRowY(index) +
      this._getPanelShift(index) +
      this._getEventGroupShift(index)
    );
  }

  toRowSpaceBand(band: Band): Band {
    return removePanelGapFromBand({
      ...band,
      panelHeight: this._panel?.height ?? 0,
      panelTop: this.panelTop,
    });
  }

  getWindowBounds({
    bandTop,
    bandHeight,
    overscan,
  }: Band & { overscan: number }): [number, number] {
    return getWindowBounds({
      bandTop,
      bandHeight,
      overscan,
      rowCount: this._rowCount,
      slotLayout: this._slotLayout,
    });
  }

  private _getBaseRowY(index: number): number {
    return getRowY(index, this._slotLayout);
  }

  private _isBelow(index: number, anchorIndex: number): boolean {
    if (anchorIndex < 0) {
      return false;
    }
    return index > anchorIndex;
  }

  private _getPanelShift(index: number): number {
    if (!this._panel || this._panel.height === 0) {
      return 0;
    }
    return this._isBelow(index, this._panel.rowIndex) ? this._panel.height : 0;
  }

  private _getEventGroupShift(index: number): number {
    if (!this._eventGroup) {
      return 0;
    }
    const { headerIndex, bottomIndex } = this._eventGroup;
    return (
      (this._isBelow(index, headerIndex)
        ? this._eventGroupExpansionHeight
        : 0) +
      (this._isBelow(index, bottomIndex) ? EVENT_GROUP_FOOTER_SPACING : 0)
    );
  }

  private _buildEventGroupBounds(): EventGroupBounds | undefined {
    if (!this._eventGroup) {
      return undefined;
    }
    const { headerIndex, bottomIndex, headerHeight } = this._eventGroup;
    const headerTop =
      this._getBaseRowY(headerIndex) +
      this._getPanelShift(headerIndex) +
      ROW_HEIGHT / 2 +
      EVENT_GROUP_ROW_OVERFLOW;
    let bottom = headerTop + headerHeight;
    if (bottomIndex !== headerIndex) {
      bottom = Math.max(
        bottom,
        this.getRowY(bottomIndex) +
          ROW_HEIGHT / 2 +
          EVENT_GROUP_OUTLINE_PADDING,
      );
    }
    const panel = this._panel;
    if (
      panel &&
      this.panelTop !== null &&
      panel.height > 0 &&
      this._isBelow(panel.rowIndex, headerIndex) &&
      !this._isBelow(panel.rowIndex, bottomIndex)
    ) {
      bottom = Math.max(
        bottom,
        this.panelTop + panel.height + EVENT_GROUP_OUTLINE_PADDING,
      );
    }
    return {
      headerTop,
      outlineTop: headerTop + headerHeight,
      outlineHeight: Math.max(0, bottom - headerTop - headerHeight),
    };
  }
}
