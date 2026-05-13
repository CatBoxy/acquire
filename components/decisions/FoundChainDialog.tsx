"use client";

import { Card } from "@/components/ui/card";
import { es } from "@/lib/i18n/es";
import { CHAINS, CHAIN_BY_ID } from "@/lib/engine/constants";
import type { Chain, ChainId } from "@/lib/engine/types";

export default function FoundChainDialog({
  chains,
  onChoose,
}: {
  chains: Record<ChainId, Chain>;
  onChoose: (chainId: ChainId) => void;
}) {
  const inactive = CHAINS.filter((c) => !chains[c.id].active);

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="text-base font-semibold">
          {es.decisions.foundChain.title}
        </h3>
        <p className="text-sm text-muted-foreground">
          {es.decisions.foundChain.description}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {inactive.map((def) => (
          <button
            key={def.id}
            className="flex items-center gap-2 rounded-lg border border-border p-2.5 text-left transition-colors hover:bg-secondary/60 active:bg-secondary"
            onClick={() => onChoose(def.id)}
          >
            <span
              className="inline-flex items-center justify-center rounded size-7 text-sm font-bold text-white shrink-0"
              style={{ backgroundColor: def.color }}
            >
              {def.monogram}
            </span>
            <div className="min-w-0">
              <p className="text-base font-medium truncate">{def.name}</p>
              <p className="text-sm text-muted-foreground">
                {es.chain.tier[def.tier]}
              </p>
            </div>
          </button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground border-t border-border pt-2">
        {es.decisions.foundChain.founderBonus}
      </p>
    </Card>
  );
}
