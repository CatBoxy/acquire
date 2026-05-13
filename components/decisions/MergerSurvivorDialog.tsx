"use client";

import { Card } from "@/components/ui/card";
import { es } from "@/lib/i18n/es";
import { CHAIN_BY_ID } from "@/lib/engine/constants";
import type { Chain, ChainId } from "@/lib/engine/types";

export default function MergerSurvivorDialog({
  tiedChainIds,
  chains,
  onChoose,
}: {
  tiedChainIds: ChainId[];
  chains: Record<ChainId, Chain>;
  onChoose: (chainId: ChainId) => void;
}) {
  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="text-base font-semibold">
          {es.decisions.mergerSurvivor.title}
        </h3>
        <p className="text-sm text-muted-foreground">
          {es.decisions.mergerSurvivor.description}
        </p>
      </div>

      <div className="space-y-2">
        {tiedChainIds.map((id) => {
          const def = CHAIN_BY_ID[id];
          const chain = chains[id];
          return (
            <button
              key={id}
              className="flex items-center gap-3 w-full rounded-lg border border-border p-3 text-left transition-colors hover:bg-secondary/60 active:bg-secondary"
              onClick={() => onChoose(id)}
            >
              <span
                className="inline-flex items-center justify-center rounded size-8 text-base font-bold text-white shrink-0"
                style={{ backgroundColor: def.color }}
              >
                {def.monogram}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-medium">{def.name}</p>
                <p className="text-sm text-muted-foreground">
                  {chain.tiles.length} fichas · {es.chain.tier[def.tier]}
                </p>
              </div>
              <span className="text-sm text-muted-foreground">
                {es.decisions.mergerSurvivor.choose(def.name)}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
