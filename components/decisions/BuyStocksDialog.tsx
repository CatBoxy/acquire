"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtMoney, es } from "@/lib/i18n/es";
import { CHAINS, CHAIN_BY_ID } from "@/lib/engine/constants";
import { getBuySellPrice } from "@/lib/engine/prices";
import type { Chain, ChainId } from "@/lib/engine/types";

export default function BuyStocksDialog({
  chains,
  money,
  onConfirm,
}: {
  chains: Record<ChainId, Chain>;
  money: number;
  onConfirm: (purchases: { chainId: ChainId; count: number }[]) => void;
}) {
  const [counts, setCounts] = useState<Record<ChainId, number>>(
    () => Object.fromEntries(CHAINS.map((c) => [c.id, 0])) as Record<ChainId, number>,
  );

  const activeChains = CHAINS.filter((c) => chains[c.id].active);
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  let totalCost = 0;
  for (const def of activeChains) {
    const chain = chains[def.id];
    if (counts[def.id] > 0) {
      totalCost += getBuySellPrice(def.tier, chain.tiles.length) * counts[def.id];
    }
  }

  const canAfford = totalCost <= money;

  function adjust(chainId: ChainId, delta: number) {
    setCounts((prev) => {
      const next = { ...prev };
      const newVal = Math.max(0, next[chainId] + delta);
      const chain = chains[chainId];
      // Can't exceed stock remaining or total 3
      const otherTotal = total - prev[chainId];
      const maxForTotal = 3 - otherTotal;
      const capped = Math.min(newVal, chain.stocksRemaining, maxForTotal);
      next[chainId] = capped;
      return next;
    });
  }

  function handleConfirm() {
    const purchases = Object.entries(counts)
      .filter(([, count]) => count > 0)
      .map(([chainId, count]) => ({ chainId: chainId as ChainId, count }));
    onConfirm(purchases);
  }

  function handleSkip() {
    onConfirm([]);
  }

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold">{es.decisions.buyStocks.title}</h3>
        <span className="text-sm text-muted-foreground">
          {es.decisions.buyStocks.yourMoney(money)}
        </span>
      </div>

      {activeChains.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No hay cadenas activas
        </p>
      )}

      <div className="space-y-2">
        {activeChains.map((def) => {
          const chain = chains[def.id];
          const price = getBuySellPrice(def.tier, chain.tiles.length);
          const count = counts[def.id];
          const canInc = total < 3 && count < chain.stocksRemaining;

          return (
            <div key={def.id} className="flex items-center gap-2 text-base">
              <span
                className="inline-flex items-center justify-center rounded size-5 text-xs font-bold text-white shrink-0"
                style={{ backgroundColor: def.color }}
              >
                {def.monogram}
              </span>
              <span className="min-w-0 truncate font-medium">{def.name}</span>
              <span className="text-sm text-muted-foreground ml-auto whitespace-nowrap">
                {fmtMoney(price)}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => adjust(def.id, -1)}
                  disabled={count === 0}
                >
                  −
                </Button>
                <span className="w-4 text-center tabular-nums text-base">{count}</span>
                <Button
                  variant="outline"
                  size="icon-sm"
                  onClick={() => adjust(def.id, 1)}
                  disabled={!canInc}
                >
                  +
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-sm border-t border-border pt-2">
        <span>{es.decisions.buyStocks.totalCost(totalCost)}</span>
        <span className="text-muted-foreground">
          {es.decisions.buyStocks.maxThree} ({total}/3)
        </span>
      </div>

      {!canAfford && (
        <p className="text-sm text-destructive">{es.decisions.buyStocks.insufficient}</p>
      )}

      <div className="flex gap-2">
        <Button
          variant="ghost"
          size="lg"
          className="flex-1 min-h-[44px]"
          onClick={handleSkip}
        >
          {es.decisions.buyStocks.skipPurchase}
        </Button>
        <Button
          size="lg"
          className="flex-1 min-h-[44px]"
          onClick={handleConfirm}
          disabled={total === 0 || !canAfford}
        >
          {es.decisions.buyStocks.confirmPurchase}
        </Button>
      </div>
    </Card>
  );
}
