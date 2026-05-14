"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { fmtMoney, es } from "@/lib/i18n/es";
import { CHAINS, CHAIN_BY_ID } from "@/lib/engine/constants";
import { getBuySellPrice } from "@/lib/engine/prices";
import type { Player, Chain, ChainId } from "@/lib/engine/types";

function calcPortfolio(
  player: Player,
  chains: Record<ChainId, Chain>,
) {
  let stockValue = 0;
  const holdings: { chainId: ChainId; count: number; price: number; value: number }[] = [];

  for (const def of CHAINS) {
    const count = player.stocks[def.id] ?? 0;
    if (count === 0) continue;
    const chain = chains[def.id];
    // Inactive chain stock is worthless
    const price = chain.active ? getBuySellPrice(def.tier, chain.tiles.length) : 0;
    const value = count * price;
    stockValue += value;
    holdings.push({ chainId: def.id, count, price, value });
  }

  return { cash: player.money, stockValue, total: player.money + stockValue, holdings };
}

export default function PlayerStrip({
  players,
  currentSeat,
  myId,
  chains,
  publicStocks = true,
}: {
  players: Player[];
  currentSeat: number;
  myId: string;
  chains: Record<ChainId, Chain>;
  publicStocks?: boolean;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const sorted = [...players].sort((a, b) => a.seat - b.seat);

  return (
    <div className="space-y-1">
      {sorted.map((p) => {
        const isCurrent = p.seat === currentSeat;
        const isMe = p.id === myId;
        const canSeeStocks = isMe || publicStocks;
        const portfolio = calcPortfolio(p, chains);
        const expanded = expandedId === p.id && canSeeStocks;

        return (
          <div key={p.id}>
            <button
              type="button"
              className={cn(
                "flex items-center gap-2 rounded-md px-2.5 py-2 text-base w-full text-left transition-colors",
                isCurrent && "bg-secondary/60",
                !isCurrent && "hover:bg-secondary/30",
              )}
              onClick={() => canSeeStocks && setExpandedId(expanded ? null : p.id)}
            >
              {/* Turn indicator */}
              <span
                className={cn(
                  "size-2 rounded-full shrink-0",
                  isCurrent ? "bg-foreground" : "bg-transparent",
                )}
              />

              {/* Name */}
              <span className="font-medium truncate min-w-0">
                {p.name}
                {isMe && (
                  <span className="ml-1 text-sm text-muted-foreground">
                    ({es.common.you.toLowerCase()})
                  </span>
                )}
              </span>

              {/* Portfolio total */}
              {canSeeStocks && (
                <span className="ml-auto text-sm tabular-nums whitespace-nowrap">
                  {fmtMoney(portfolio.total)}
                </span>
              )}

              {/* Stock mini-dots */}
              {canSeeStocks && portfolio.holdings.length > 0 && (
                <div className="flex gap-0.5">
                  {portfolio.holdings.map((h) => (
                    <span
                      key={h.chainId}
                      className="text-xs leading-none font-bold px-0.5 rounded"
                      style={{ color: CHAIN_BY_ID[h.chainId].color }}
                    >
                      {h.count}
                    </span>
                  ))}
                </div>
              )}
            </button>

            {/* Expanded portfolio breakdown */}
            {expanded && (
              <div className="ml-6 mr-2 mb-1 rounded-md bg-secondary/30 px-3 py-2 space-y-1 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{es.game.money}</span>
                  <span className="tabular-nums">{fmtMoney(portfolio.cash)}</span>
                </div>
                {portfolio.holdings.map((h) => {
                  const def = CHAIN_BY_ID[h.chainId];
                  return (
                    <div key={h.chainId} className="flex justify-between items-center">
                      <span className="flex items-center gap-1.5">
                        <span
                          className="inline-block size-2.5 rounded-sm"
                          style={{ backgroundColor: def.color }}
                        />
                        <span className="text-muted-foreground">
                          {h.count} × {fmtMoney(h.price)}
                        </span>
                      </span>
                      <span className="tabular-nums" style={{ color: h.value > 0 ? def.color : undefined }}>
                        {fmtMoney(h.value)}
                      </span>
                    </div>
                  );
                })}
                <div className="flex justify-between border-t border-border pt-1 font-medium">
                  <span>Total</span>
                  <span className="tabular-nums">{fmtMoney(portfolio.total)}</span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
