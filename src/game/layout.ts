import type { PipValue, PlacedTile, Side } from './types';

export interface PositionedTile {
  placed: PlacedTile;
  cx: number;
  cy: number;
  width: number;
  height: number;
  orientation: 'horizontal' | 'vertical';
  /** For horizontal: left & right pips; for vertical: top & bottom pips */
  firstVal: PipValue;
  secondVal: PipValue;
  isDoubleTile: boolean;
}

export interface GhostSlot {
  side: Side;
  cx: number;
  cy: number;
  width: number;
  height: number;
  orientation: 'horizontal' | 'vertical';
  expectedVal: PipValue;
  direction: 'left' | 'right' | 'up' | 'down';
}

export interface BoardLayout {
  tiles: PositionedTile[];
  leftGhost: GhostSlot | null;
  rightGhost: GhostSlot | null;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  };
}

const GAP = 0.14;
const MAX_HALF_X = 6.2;

interface BranchCursor {
  dir: 'right' | 'left';
  rowY: number;
  edgeX: number;
  justTurned: boolean;
  prevWasDouble: boolean;
  /** Vertical sign for wrapping: +1 downward (right branch), -1 upward (left branch) */
  wrapSign: 1 | -1;
}

function stepBranch(
  cursor: BranchCursor,
  matchVal: PipValue,
  openVal: PipValue,
  isDoubleTile: boolean
): {
  cx: number;
  cy: number;
  width: number;
  height: number;
  orientation: 'horizontal' | 'vertical';
  firstVal: PipValue;
  secondVal: PipValue;
  nextCursor: BranchCursor;
  slotDir: 'left' | 'right' | 'up' | 'down';
} {
  const { dir, rowY, edgeX, justTurned, prevWasDouble, wrapSign } = cursor;

  // Decide if we should turn vertically onto the next row
  const shouldWrap =
    !justTurned &&
    !isDoubleTile &&
    ((dir === 'right' && edgeX >= MAX_HALF_X) ||
      (dir === 'left' && edgeX <= -MAX_HALF_X));

  if (shouldWrap) {
    // Vertical turn tile aligned flush with the outer edge of the row.
    // Clear an extra 0.5 units vertically if the preceding tile was a vertical double.
    const width = 1;
    const height = 2;
    const prevHalfExtent = prevWasDouble ? 1.0 : 0.5;
    const cx = dir === 'right' ? edgeX - 0.5 : edgeX + 0.5;
    const cy = rowY + wrapSign * (prevHalfExtent + GAP + 1.0);

    // Turning DOWN (wrapSign = +1): top connects to prev row, bottom opens to next row
    // Turning UP (wrapSign = -1): bottom connects to prev row, top opens to next row
    const firstVal = wrapSign === 1 ? matchVal : openVal;
    const secondVal = wrapSign === 1 ? openVal : matchVal;

    const nextRowY = cy + wrapSign * (1.0 + GAP + 0.5);
    const nextDir: 'left' | 'right' = dir === 'right' ? 'left' : 'right';

    return {
      cx,
      cy,
      width,
      height,
      orientation: 'vertical',
      firstVal,
      secondVal,
      slotDir: wrapSign === 1 ? 'down' : 'up',
      nextCursor: {
        dir: nextDir,
        rowY: nextRowY,
        edgeX, // Outer edge stays aligned for a crisp classic L-corner
        justTurned: true,
        prevWasDouble: false,
        wrapSign,
      },
    };
  }

  // Regular horizontal step along current row
  if (isDoubleTile) {
    if (justTurned) {
      // Double immediately after a vertical turn tile sits horizontally so it never collides upward/downward
      const width = 2;
      const height = 1;
      const cx = dir === 'right' ? edgeX + 1.0 : edgeX - 1.0;
      const cy = rowY;
      const nextEdgeX = dir === 'right' ? cx + 1 + GAP : cx - 1 - GAP;

      return {
        cx,
        cy,
        width,
        height,
        orientation: 'horizontal',
        firstVal: matchVal,
        secondVal: openVal,
        slotDir: dir,
        nextCursor: {
          ...cursor,
          edgeX: nextEdgeX,
          justTurned: false,
          prevWasDouble: false,
        },
      };
    } else {
      // Standard perpendicular double (vertical)
      const width = 1;
      const height = 2;
      const cx = dir === 'right' ? edgeX + 0.5 : edgeX - 0.5;
      const cy = rowY;
      const nextEdgeX = dir === 'right' ? cx + 0.5 + GAP : cx - 0.5 - GAP;

      return {
        cx,
        cy,
        width,
        height,
        orientation: 'vertical',
        firstVal: matchVal,
        secondVal: openVal,
        slotDir: dir,
        nextCursor: {
          ...cursor,
          edgeX: nextEdgeX,
          justTurned: false,
          prevWasDouble: true,
        },
      };
    }
  }

  // Standard horizontal non-double tile
  const width = 2;
  const height = 1;
  // When justTurned, edgeX already points to the EXACT outer edge (no extra gap horizontally)
  const startEdge = justTurned ? edgeX : edgeX;
  const cx = dir === 'right' ? startEdge + 1.0 : startEdge - 1.0;
  const cy = rowY;

  const firstVal = dir === 'right' ? matchVal : openVal;
  const secondVal = dir === 'right' ? openVal : matchVal;
  const nextEdgeX = dir === 'right' ? cx + 1.0 + GAP : cx - 1.0 - GAP;

  return {
    cx,
    cy,
    width,
    height,
    orientation: 'horizontal',
    firstVal,
    secondVal,
    slotDir: dir,
    nextCursor: {
      ...cursor,
      edgeX: nextEdgeX,
      justTurned: false,
      prevWasDouble: false,
    },
  };
}

/**
 * Compute collision-free serpentine domino chain positions in logical units
 * (tile short side = 1, long side = 2).
 */
export function computeBoardLayout(
  board: PlacedTile[],
  leftEnd: PipValue | null,
  rightEnd: PipValue | null
): BoardLayout {
  if (board.length === 0) {
    return {
      tiles: [],
      leftGhost: null,
      rightGhost: null,
      bounds: { minX: -2, maxX: 2, minY: -1.5, maxY: 1.5, width: 4, height: 3 },
    };
  }

  const anchor = board.find((b) => b.branch === 'anchor') ?? board[0];
  const anchorDouble = anchor.tile.a === anchor.tile.b;
  const anchorW = anchorDouble ? 1 : 2;
  const anchorH = anchorDouble ? 2 : 1;

  const tiles: PositionedTile[] = [
    {
      placed: anchor,
      cx: 0,
      cy: 0,
      width: anchorW,
      height: anchorH,
      orientation: anchorDouble ? 'vertical' : 'horizontal',
      firstVal: anchor.matchVal,
      secondVal: anchor.openVal,
      isDoubleTile: anchorDouble,
    },
  ];

  let leftCursor: BranchCursor = {
    dir: 'left',
    rowY: 0,
    edgeX: -(anchorW / 2) - GAP,
    justTurned: false,
    prevWasDouble: anchorDouble,
    wrapSign: -1,
  };

  let rightCursor: BranchCursor = {
    dir: 'right',
    rowY: 0,
    edgeX: anchorW / 2 + GAP,
    justTurned: false,
    prevWasDouble: anchorDouble,
    wrapSign: 1,
  };

  const orderedBranches = board
    .filter((b) => b !== anchor)
    .sort((a, b) => a.order - b.order);

  for (const placed of orderedBranches) {
    const dbl = placed.tile.a === placed.tile.b;
    if (placed.branch === 'left') {
      const res = stepBranch(leftCursor, placed.matchVal, placed.openVal, dbl);
      leftCursor = res.nextCursor;
      tiles.push({
        placed,
        cx: res.cx,
        cy: res.cy,
        width: res.width,
        height: res.height,
        orientation: res.orientation,
        firstVal: res.firstVal,
        secondVal: res.secondVal,
        isDoubleTile: dbl,
      });
    } else {
      const res = stepBranch(rightCursor, placed.matchVal, placed.openVal, dbl);
      rightCursor = res.nextCursor;
      tiles.push({
        placed,
        cx: res.cx,
        cy: res.cy,
        width: res.width,
        height: res.height,
        orientation: res.orientation,
        firstVal: res.firstVal,
        secondVal: res.secondVal,
        isDoubleTile: dbl,
      });
    }
  }

  let leftGhost: GhostSlot | null = null;
  let rightGhost: GhostSlot | null = null;

  if (leftEnd !== null) {
    const sim = stepBranch(leftCursor, leftEnd, leftEnd, false);
    leftGhost = {
      side: 'left',
      cx: sim.cx,
      cy: sim.cy,
      width: sim.width,
      height: sim.height,
      orientation: sim.orientation,
      expectedVal: leftEnd,
      direction: sim.slotDir,
    };
  }

  if (rightEnd !== null) {
    const sim = stepBranch(rightCursor, rightEnd, rightEnd, false);
    rightGhost = {
      side: 'right',
      cx: sim.cx,
      cy: sim.cy,
      width: sim.width,
      height: sim.height,
      orientation: sim.orientation,
      expectedVal: rightEnd,
      direction: sim.slotDir,
    };
  }

  // Bounding box includes tiles and subtle margin around ghost slots
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const expand = (cx: number, cy: number, w: number, h: number) => {
    minX = Math.min(minX, cx - w / 2);
    maxX = Math.max(maxX, cx + w / 2);
    minY = Math.min(minY, cy - h / 2);
    maxY = Math.max(maxY, cy + h / 2);
  };

  for (const t of tiles) {
    expand(t.cx, t.cy, t.width, t.height);
  }
  if (leftGhost) expand(leftGhost.cx, leftGhost.cy, leftGhost.width, leftGhost.height);
  if (rightGhost) expand(rightGhost.cx, rightGhost.cy, rightGhost.width, rightGhost.height);

  const pad = 0.65;
  minX -= pad;
  maxX += pad;
  minY -= pad;
  maxY += pad;

  return {
    tiles,
    leftGhost,
    rightGhost,
    bounds: {
      minX,
      maxX,
      minY,
      maxY,
      width: Math.max(6, maxX - minX),
      height: Math.max(3.6, maxY - minY),
    },
  };
}
