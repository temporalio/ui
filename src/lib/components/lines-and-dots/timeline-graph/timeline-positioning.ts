import { RADIUS, ROW_HEIGHT } from './constants';

/**
 * Space for rows that aren't loaded yet, or for a Run's error row, opened
 * before the row at `index`. Gaps are listed in row order; several may share
 * an index.
 */
export type RowGap = {
  index: number;
  rowCount: number;
};

/**
 * Rows and gaps share one sequence of slots, one row tall each: row i sits at
 * slot i plus the gap rows before it. Ascending, slot 0 is drawn at the top;
 * descending, the last slot is.
 */
export type SlotLayout = {
  gaps: readonly RowGap[];
  slotCount: number;
  reverseSort: boolean;
};

export function getGapRowCount(gaps: readonly RowGap[]): number {
  let rowCount = 0;
  for (const gap of gaps) {
    rowCount += gap.rowCount;
  }
  return rowCount;
}

function getSlotY(
  slot: number,
  { slotCount, reverseSort }: SlotLayout,
): number {
  return reverseSort
    ? (slotCount + 1 - slot) * ROW_HEIGHT
    : (slot + 2) * ROW_HEIGHT;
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
export function getRowY(index: number, slotLayout: SlotLayout): number {
  return getSlotY(getRowSlot(index, slotLayout.gaps), slotLayout);
}

/** Top and height (px) of the block drawn over each gap, in `gaps` order. */
export function getGapBlocks(
  slotLayout: SlotLayout,
): { top: number; height: number }[] {
  let gapRowsBefore = 0;
  return slotLayout.gaps.map(({ index, rowCount }) => {
    const firstSlot = index + gapRowsBefore;
    gapRowsBefore += rowCount;
    const topSlot = slotLayout.reverseSort
      ? firstSlot + rowCount - 1
      : firstSlot;
    return {
      top: getSlotY(topSlot, slotLayout) - RADIUS,
      height: rowCount * ROW_HEIGHT + RADIUS,
    };
  });
}

/**
 * The [start, end) row-index range to mount for a visible band: the inverse
 * of getRowY, solved in closed form over each run of rows between gaps.
 */
export function getWindowBounds({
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
  const { reverseSort, slotCount, gaps } = slotLayout;
  if (rowCount === 0 || !bandHeight) {
    const cap = Math.min(rowCount, 100);
    return reverseSort ? [Math.max(0, rowCount - cap), rowCount] : [0, cap];
  }
  const yMin = bandTop - overscan * ROW_HEIGHT;
  const yMax = bandTop + bandHeight + overscan * ROW_HEIGHT;
  const firstSlot = reverseSort
    ? Math.ceil(slotCount + 1 - yMax / ROW_HEIGHT)
    : Math.ceil(yMin / ROW_HEIGHT - 2);
  const lastSlot = reverseSort
    ? Math.floor(slotCount + 1 - yMin / ROW_HEIGHT)
    : Math.floor(yMax / ROW_HEIGHT - 2);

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
export function removePanelGapFromBand({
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

export const timelineTextPosition = (
  points: number[],
  y: number,
  width: number,
  isPending: boolean,
) => {
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];

  let backdrop = false;
  let textAnchor = 'start';
  let textIndex = 0;

  const textToLeft = firstPoint > (1 / 2) * width;
  let textToRight = !textToLeft && lastPoint < (2 / 3) * width && !isPending;

  if (textToLeft) textAnchor = 'end';
  if (textToRight) textIndex = points.indexOf(lastPoint);

  const offset = 1.5 * RADIUS;
  let textX = textToRight ? lastPoint + offset : firstPoint - offset;

  // Pending or long events
  if (!textToRight && !textToLeft) {
    backdrop = true;
    textToRight = true;
    textX = firstPoint + offset;

    if (points.length === 2 && isPending) {
      const gap = points[1] - points[0];
      if (gap < width - points[1]) {
        textIndex = 1;
        textX = points[1] + offset;
      }
    }

    if (points.length > 2) {
      const gap1 = points[1] - points[0];
      const gap2 = points[2] - points[1];
      if (gap2 > gap1) {
        textIndex = 1;
        textX = points[1] + offset;
      }
    }
  }

  const textPosition = [textX, y] as [number, number];
  return { textPosition, textIndex, textAnchor, backdrop };
};
