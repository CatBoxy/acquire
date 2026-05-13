// lib/engine/board.ts
//
// Tile-code parsing, orthogonal adjacency, and seat-order comparison.

import { BOARD_ROWS, BOARD_COLS, type Row, type Col } from './constants';
import type { TileCode } from './types';

const ROW_INDEX = new Map<string, number>(
  BOARD_ROWS.map((r, i) => [r, i]),
);
const COL_SET = new Set<number>(BOARD_COLS as readonly number[]);

/** Parse a tile code like 'A1' or 'J10' into row letter and column number. */
export function parseTile(tile: TileCode): { row: Row; col: Col } | null {
  const match = tile.match(/^([A-J])(\d{1,2})$/);
  if (!match) return null;
  const row = match[1] as Row;
  const col = Number(match[2]);
  if (!ROW_INDEX.has(row) || !COL_SET.has(col)) return null;
  return { row, col: col as Col };
}

/** Returns true if the tile code is valid (A1–J10). */
export function isValidTile(tile: TileCode): boolean {
  return parseTile(tile) !== null;
}

/** Orthogonal neighbors of a tile (up/down/left/right). */
export function getNeighbors(tile: TileCode): TileCode[] {
  const parsed = parseTile(tile);
  if (!parsed) return [];
  const { row, col } = parsed;
  const ri = ROW_INDEX.get(row)!;
  const neighbors: TileCode[] = [];

  // Up
  if (ri > 0) neighbors.push(`${BOARD_ROWS[ri - 1]}${col}`);
  // Down
  if (ri < BOARD_ROWS.length - 1) neighbors.push(`${BOARD_ROWS[ri + 1]}${col}`);
  // Left
  if (col > 1) neighbors.push(`${row}${col - 1}`);
  // Right
  if (col < 10) neighbors.push(`${row}${col + 1}`);

  return neighbors;
}

/**
 * Compare two tiles by proximity to A1 (seat-order tiebreak).
 * Lower row first, then lower column. Returns negative if a < b.
 */
export function compareTiles(a: TileCode, b: TileCode): number {
  const pa = parseTile(a);
  const pb = parseTile(b);
  if (!pa || !pb) return 0;
  const rowDiff = ROW_INDEX.get(pa.row)! - ROW_INDEX.get(pb.row)!;
  if (rowDiff !== 0) return rowDiff;
  return pa.col - pb.col;
}
