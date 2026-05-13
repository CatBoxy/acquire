"use client";

import { BOARD_ROWS, BOARD_COLS } from "@/lib/engine/constants";
import type { BoardCell } from "@/lib/engine/types";
import Cell from "./Cell";

export default function Board({
  board,
  handTiles,
  onPlaceTile,
}: {
  board: Record<string, BoardCell>;
  /** Tiles in the current player's hand — shown as hints on the board. */
  handTiles?: Set<string>;
  /** Called when a hand-tile hint cell is tapped. */
  onPlaceTile?: (tile: string) => void;
}) {
  return (
    <div className="w-full overflow-x-auto">
      <div
        className="grid gap-[1px] mx-auto"
        style={{
          gridTemplateColumns: `repeat(10, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(10, minmax(0, 1fr))`,
          maxWidth: "380px",
          aspectRatio: "1 / 1",
        }}
      >
        {BOARD_ROWS.map((row) =>
          BOARD_COLS.map((col) => {
            const tile = `${row}${col}`;
            const isHint = handTiles?.has(tile) ?? false;
            return (
              <Cell
                key={tile}
                tile={tile}
                cell={board[tile]}
                hint={isHint}
                onTap={isHint && onPlaceTile ? () => onPlaceTile(tile) : undefined}
              />
            );
          }),
        )}
      </div>
    </div>
  );
}
