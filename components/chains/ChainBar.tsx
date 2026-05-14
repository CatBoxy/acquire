"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { fmtMoney, es } from "@/lib/i18n/es";
import { CHAINS, SAFE_CHAIN_SIZE } from "@/lib/engine/constants";
import { getPriceBand, getBuySellPrice } from "@/lib/engine/prices";
import type { Chain, ChainId } from "@/lib/engine/types";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

export default function ChainBar({
  chains,
}: {
  chains: Record<ChainId, Chain>;
}) {
  return (
    <Drawer>
      {/* Compact badge row — always visible, never overflows */}
      <DrawerTrigger asChild>
        <button
          type="button"
          className="flex items-center justify-center gap-1.5 w-full rounded-md bg-secondary/40 px-2 py-1.5"
        >
          {CHAINS.map((def) => {
            const chain = chains[def.id];
            const active = chain.active;
            return (
              <span
                key={def.id}
                className={cn(
                  "inline-flex items-center justify-center rounded size-8 text-xs font-bold transition-opacity",
                  !active && "opacity-25",
                )}
                style={{
                  backgroundColor: active ? def.color : "transparent",
                  color: active ? "#fff" : def.color,
                  border: active ? "none" : `1px solid ${def.color}50`,
                }}
              >
                {def.monogram}
              </span>
            );
          })}
          <span className="ml-1 text-sm text-muted-foreground">
            {es.game.stocks} ▾
          </span>
        </button>
      </DrawerTrigger>

      {/* Full stock bank drawer */}
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>{es.chain.hq} — {es.game.stocks}</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-2 overflow-y-auto">
          {CHAINS.map((def) => {
            const chain = chains[def.id];
            const active = chain.active;
            const size = chain.tiles.length;
            const price = active ? getBuySellPrice(def.tier, size) : 0;
            const band = active ? getPriceBand(def.tier, size) : null;
            const safe = active && size >= SAFE_CHAIN_SIZE;

            return (
              <div
                key={def.id}
                className={cn(
                  "rounded-lg border border-border p-3",
                  !active && "opacity-40",
                )}
              >
                {/* Header row */}
                <div className="flex items-center gap-2">
                  <span
                    className="inline-flex items-center justify-center rounded size-9 text-base font-bold text-white shrink-0"
                    style={{
                      backgroundColor: active ? def.color : "transparent",
                      color: active ? "#fff" : def.color,
                      border: active ? "none" : `1px solid ${def.color}50`,
                    }}
                  >
                    {def.monogram}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-base">{def.name}</span>
                      <span className="text-sm text-muted-foreground">
                        {es.chain.tier[def.tier]}
                      </span>
                      {safe && (
                        <span className="text-sm">🔒</span>
                      )}
                    </div>
                    {active ? (
                      <span className="text-sm text-muted-foreground">
                        {size} fichas · {es.chain.stocksRemaining(chain.stocksRemaining)}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {es.chain.inactive}
                      </span>
                    )}
                  </div>
                  {active && (
                    <span
                      className="text-xl font-bold tabular-nums"
                      style={{ color: def.color }}
                    >
                      {fmtMoney(price)}
                    </span>
                  )}
                </div>

                {/* Bonus row — only for active chains */}
                {band && (
                  <div className="mt-2 flex gap-4 text-sm text-muted-foreground">
                    <span>
                      1° <span className="text-foreground">{fmtMoney(band.primary)}</span>
                    </span>
                    <span>
                      2° <span className="text-foreground">{fmtMoney(band.secondary)}</span>
                    </span>
                    <span>
                      3° <span className="text-foreground">{fmtMoney(band.tertiary)}</span>
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
