import {
  EVENT_GROUP_FOOTER_SPACING,
  EVENT_GROUP_HEADER_SPACING,
  EVENT_GROUP_ROW_OVERFLOW,
  RADIUS,
  ROW_HEIGHT,
} from './constants';
import {
  getPendingBlockY,
  getRowY,
  getTotalForY,
  getWindowBounds,
  removePanelGapFromBand,
} from './timeline-positioning';

const MIN_TIMELINE_HEIGHT = 120;
const PANEL_OFFSET = 1.33 * RADIUS;
const EVENT_GROUP_OUTLINE_PADDING = 4;

export type LoadingGap = {
  index: number;
  rowCount: number;
};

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
  reverseSort: boolean;
  loadingGap?: LoadingGap;
  panel?: OpenPanel;
  eventGroup?: OpenEventGroup;
};

export type SkeletonBlock = {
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
 * Row geometry for one render of the timeline: where each row sits, the
 * skeleton block for unloaded rows, and the extra space an open details panel
 * or a selected event group takes. Rows are positioned by index; a row's y is
 * the center line of its dots, in px from the top of the canvas.
 */
export class TimelineLayout {
  readonly totalHeight: number;
  readonly panelTop: number | null;
  readonly skeletonBlock: SkeletonBlock | undefined;
  readonly eventGroupBounds: EventGroupBounds | undefined;
  readonly eventGroupOverscanRows: number;

  private readonly _rowCount: number;
  private readonly _reverseSort: boolean;
  private readonly _descStart: number;
  private readonly _gapRowCount: number;
  private readonly _totalForY: number;
  private readonly _panel: OpenPanel | undefined;
  private readonly _eventGroup: OpenEventGroup | undefined;
  private readonly _eventGroupExpansionHeight: number;

  constructor({
    rowCount,
    reverseSort,
    loadingGap,
    panel,
    eventGroup,
  }: TimelineLayoutInput) {
    this._rowCount = rowCount;
    this._reverseSort = reverseSort;
    this._descStart = loadingGap?.index ?? rowCount;
    this._gapRowCount = loadingGap?.rowCount ?? 0;
    this._totalForY = getTotalForY(
      rowCount,
      this._gapRowCount,
      this._descStart,
    );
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
      Math.max(
        ROW_HEIGHT * (rowCount + this._gapRowCount + 2),
        MIN_TIMELINE_HEIGHT,
      ) +
      (panel?.height ?? 0) +
      eventGroupExtraHeight;

    this.panelTop = panel
      ? this._getBaseRowY(panel.rowIndex) +
        this._getEventGroupShift(panel.rowIndex) +
        PANEL_OFFSET
      : null;
    this.skeletonBlock = this._buildSkeletonBlock();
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
      total: this._rowCount,
      reverseSort: this._reverseSort,
      descStart: this._descStart,
      pendingGroupCount: this._gapRowCount,
      totalForY: this._totalForY,
    });
  }

  private _getBaseRowY(index: number): number {
    return getRowY(index, {
      descStart: this._descStart,
      pendingGroupCount: this._gapRowCount,
      totalForY: this._totalForY,
      reverseSort: this._reverseSort,
    });
  }

  private _isBelow(index: number, anchorIndex: number): boolean {
    if (anchorIndex < 0) {
      return false;
    }
    return this._reverseSort ? index < anchorIndex : index > anchorIndex;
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

  private _buildSkeletonBlock(): SkeletonBlock | undefined {
    if (this._gapRowCount <= 0) {
      return undefined;
    }
    return {
      top: getPendingBlockY({
        descStart: this._descStart,
        filteredGroupsLength: this._rowCount,
        reverseSort: this._reverseSort,
      }),
      height: this._gapRowCount * ROW_HEIGHT + RADIUS,
    };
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
