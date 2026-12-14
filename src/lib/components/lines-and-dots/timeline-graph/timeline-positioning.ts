import { RADIUS, ROW_HEIGHT } from './constants';

export type GroupForPositioning = {
  initialEvent: { id: string };
};

// First index whose group came from the descending cursor (groups[0..descStart-1]
// are ascending). Uses initialEvent.id (a real sequential event id), not group.id,
// which for timer/signal events points at an earlier event and breaks sort order.
// Returns groups.length ("no split") while there's no gap to render.
export function getDescStart(
  groups: GroupForPositioning[],
  descMinId: number,
  loading: boolean,
  pendingGroupCount: number,
): number {
  if (!descMinId || !loading || !pendingGroupCount) return groups.length;
  for (let i = 0; i < groups.length; i++) {
    if (Number(groups[i].initialEvent.id) >= descMinId) return i;
  }
  return groups.length;
}

// Denominator for the descending-sort y formula. Extended by pendingGroupCount
// only when both cursors have rows (so the loading gap has space); otherwise it
// stays at filteredGroupsLength so loaded rows keep their natural position.
export function getTotalForY(
  filteredGroupsLength: number,
  pendingGroupCount: number,
  descStart: number,
): number {
  return descStart < filteredGroupsLength && pendingGroupCount > 0
    ? filteredGroupsLength + pendingGroupCount
    : filteredGroupsLength;
}

// y (px) for the group at index i. Descending-cursor groups (i >= descStart)
// shift down by pendingGroupCount rows to open the loading gap.
export function getRowY(
  i: number,
  {
    descStart,
    pendingGroupCount,
    totalForY,
    reverseSort,
  }: {
    descStart: number;
    pendingGroupCount: number;
    totalForY: number;
    reverseSort: boolean;
  },
): number {
  const offset = i >= descStart ? pendingGroupCount : 0;
  return reverseSort
    ? (totalForY + 1 - i - offset) * ROW_HEIGHT
    : (i + 2 + offset) * ROW_HEIGHT;
}

// y (px) for the top of the pending-gap rectangle — just below whichever rows sit
// at the top of the graph (ascending rows, or descending rows when reverseSort).
export function getPendingBlockY({
  descStart,
  filteredGroupsLength,
  reverseSort,
}: {
  descStart: number;
  filteredGroupsLength: number;
  reverseSort: boolean;
}): number {
  const topSectionRows = reverseSort
    ? filteredGroupsLength - descStart
    : descStart;
  return (topSectionRows + 2) * ROW_HEIGHT - RADIUS;
}

// Closed-form inverse of getRowY (both cursor segments are linear) → the
// [start, end) row-index range to mount for a given visible band.
export function getWindowBounds({
  bandTop,
  bandHeight,
  total,
  overscan,
  reverseSort,
  descStart,
  pendingGroupCount,
  totalForY,
}: {
  bandTop: number;
  bandHeight: number;
  total: number;
  overscan: number;
  reverseSort: boolean;
  descStart: number;
  pendingGroupCount: number;
  totalForY: number;
}): [number, number] {
  if (total === 0 || !bandHeight) {
    const cap = Math.min(total, 100);
    return reverseSort ? [Math.max(0, total - cap), total] : [0, cap];
  }
  const yMin = bandTop - overscan * ROW_HEIGHT;
  const yMax = bandTop + bandHeight + overscan * ROW_HEIGHT;
  let start = total;
  let end = 0;
  if (!reverseSort) {
    // Segment 1 [0, descStart): y = (i+2)*ROW_HEIGHT
    const seg1Start = Math.max(0, Math.ceil(yMin / ROW_HEIGHT - 2));
    const seg1End = Math.min(descStart, Math.floor(yMax / ROW_HEIGHT - 2) + 1);
    if (seg1Start < seg1End) {
      start = Math.min(start, seg1Start);
      end = Math.max(end, seg1End);
    }
    // Segment 2 [descStart, N): y = (i+2+pendingGroupCount)*ROW_HEIGHT
    const seg2Start = Math.max(
      descStart,
      Math.ceil(yMin / ROW_HEIGHT - 2 - pendingGroupCount),
    );
    const seg2End = Math.min(
      total,
      Math.floor(yMax / ROW_HEIGHT - 2 - pendingGroupCount) + 1,
    );
    if (seg2Start < seg2End) {
      start = Math.min(start, seg2Start);
      end = Math.max(end, seg2End);
    }
  } else {
    // Segment 1 [0, descStart): i = totalForY+1 - y/ROW_HEIGHT
    const seg1Start = Math.max(0, Math.ceil(totalForY + 1 - yMax / ROW_HEIGHT));
    const seg1End = Math.min(
      descStart,
      Math.floor(totalForY + 1 - yMin / ROW_HEIGHT) + 1,
    );
    if (seg1Start < seg1End) {
      start = Math.min(start, seg1Start);
      end = Math.max(end, seg1End);
    }
    // Segment 2 [descStart, N): i = totalForY+1-pendingGroupCount - y/ROW_HEIGHT
    const seg2Start = Math.max(
      descStart,
      Math.ceil(totalForY + 1 - pendingGroupCount - yMax / ROW_HEIGHT),
    );
    const seg2End = Math.min(
      total,
      Math.floor(totalForY + 1 - pendingGroupCount - yMin / ROW_HEIGHT) + 1,
    );
    if (seg2Start < seg2End) {
      start = Math.min(start, seg2Start);
      end = Math.max(end, seg2End);
    }
  }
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
