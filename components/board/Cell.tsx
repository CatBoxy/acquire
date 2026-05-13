"use client";

import { cn } from "@/lib/utils";
import { CHAIN_BY_ID } from "@/lib/engine/constants";
import type { BoardCell } from "@/lib/engine/types";

export default function Cell({
  tile,
  cell,
  hint,
  onTap,
}: {
  tile: string;
  cell: BoardCell | undefined;
  /** True when this empty cell matches a tile in the player's hand. */
  hint?: boolean;
  /** Tap handler for hint cells. */
  onTap?: () => void;
}) {
  const state = cell?.state ?? "empty";

  if (state === "empty") {
    if (hint) {
      return (
        <button
          type="button"
          className="flex items-center justify-center text-xs leading-none text-foreground/80 rounded-[2px] border border-green-500/40 animate-hint-pulse active:bg-green-500/10 select-none"
          onClick={onTap}
        >
          {tile}
        </button>
      );
    }
    return (
      <div className="flex items-center justify-center text-xs leading-none text-foreground/70 select-none">
        {tile}
      </div>
    );
  }

  if (state === "independent") {
    return (
      <div className="flex items-center justify-center rounded-[2px] bg-[#3A3A40] text-xs leading-none text-foreground/80 select-none animate-tile-place">
        {tile}
      </div>
    );
  }

  // Chain tile — narrow the type
  if (!cell || cell.state !== "chain") return null;
  const chainDef = CHAIN_BY_ID[cell.chainId];
  const isHQ = cell.isHQ;

  return (
    <div
      className={cn(
        "flex items-center justify-center rounded-[2px] text-xs leading-none font-medium select-none animate-tile-place",
        isHQ && "ring-1 ring-white/50",
      )}
      style={{ backgroundColor: `${chainDef.color}44`, color: chainDef.color }}
    >
      {isHQ ? chainDef.monogram : tile}
    </div>
  );
}
