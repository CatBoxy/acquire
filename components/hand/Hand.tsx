"use client";

import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { es } from "@/lib/i18n/es";
import { classifyPlacement } from "@/lib/engine/chains";
import type { GameState } from "@/lib/engine/types";
import TileButton from "./TileButton";

export default function Hand({
  tiles,
  canPlace,
  canRevert,
  gameState,
  onPlace,
  onRevert,
}: {
  tiles: string[];
  canPlace: boolean;
  canRevert: boolean;
  gameState: GameState;
  onPlace: (tile: string) => void;
  onRevert: () => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {tiles.map((tile) => {
          const effect = classifyPlacement(gameState, tile);
          const unplayable =
            effect.type === "illegal_safe_merger" ||
            effect.type === "illegal_no_inactive_chain";
          return (
            <TileButton
              key={tile}
              tile={tile}
              disabled={!canPlace || unplayable}
              unplayable={unplayable}
              onPlace={onPlace}
            />
          );
        })}
        {canRevert && (
          <Button
            variant="outline"
            size="sm"
            className="min-h-[48px] min-w-[48px] px-3 text-muted-foreground"
            onClick={onRevert}
            title={es.game.revertPlacement}
          >
            <Undo2 className="size-5" />
          </Button>
        )}
        {tiles.length === 0 && !canRevert && (
          <p className="text-xs text-muted-foreground">—</p>
        )}
      </div>
    </div>
  );
}
