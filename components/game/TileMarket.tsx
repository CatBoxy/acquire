"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { es } from "@/lib/i18n/es";
import { TILE_MARKET_SIZE } from "@/lib/engine/constants";

export default function TileMarket({
  market,
  canPick,
  onPick,
}: {
  market: string[];
  canPick: boolean;
  onPick?: (tile: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-muted-foreground">{es.game.tileMarket}</p>
      <div className="flex gap-1.5">
        {market.map((tile) => (
          <Button
            key={tile}
            variant="outline"
            size="sm"
            className={cn(
              "font-mono text-sm min-h-[44px] min-w-[44px] px-2",
              canPick && "border-primary/50 hover:border-primary hover:bg-primary/10",
            )}
            disabled={!canPick}
            onClick={() => onPick?.(tile)}
          >
            {tile}
          </Button>
        ))}
        {/* Empty slots */}
        {Array.from({ length: TILE_MARKET_SIZE - market.length }, (_, i) => (
          <div
            key={`empty-${i}`}
            className="min-h-[44px] min-w-[44px] rounded-md border border-dashed border-border/40 flex items-center justify-center"
          >
            <span className="text-xs text-muted-foreground/40">—</span>
          </div>
        ))}
      </div>
      {market.length === 0 && (
        <p className="text-xs text-muted-foreground">{es.game.tileMarketEmpty}</p>
      )}
    </div>
  );
}
