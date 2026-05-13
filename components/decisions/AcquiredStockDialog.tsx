"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtMoney, es } from "@/lib/i18n/es";
import { CHAIN_BY_ID } from "@/lib/engine/constants";
import type { ChainId, Chain } from "@/lib/engine/types";

export default function AcquiredStockDialog({
  chainId,
  survivorId,
  pricePerShare,
  held,
  survivorRemaining,
  onConfirm,
}: {
  chainId: ChainId;
  survivorId: ChainId;
  pricePerShare: number;
  held: number;
  survivorRemaining: number;
  onConfirm: (keep: number, sell: number, trade: number) => void;
}) {
  const [keep, setKeep] = useState(held);
  const [sell, setSell] = useState(0);
  const [trade, setTrade] = useState(0);

  const chainDef = CHAIN_BY_ID[chainId];
  const survivorDef = CHAIN_BY_ID[survivorId];
  const total = keep + sell + trade;
  const tradeEven = trade % 2 === 0;
  const tradeReceived = Math.floor(trade / 2);
  const canTrade = survivorRemaining > 0;
  const maxTradeByBank = canTrade ? survivorRemaining * 2 : 0;
  const valid = total === held && tradeEven && tradeReceived <= survivorRemaining;

  function adjust(
    field: "keep" | "sell" | "trade",
    delta: number,
  ) {
    const current = { keep, sell, trade };
    let newVal = Math.max(0, current[field] + delta);
    // For trade, snap to even
    if (field === "trade") {
      newVal = Math.max(0, newVal);
      if (newVal % 2 !== 0) newVal = delta > 0 ? newVal + 1 : newVal - 1;
      newVal = Math.max(0, Math.min(newVal, maxTradeByBank));
    }
    // Don't exceed held
    const otherSum = held - current[field];
    newVal = Math.min(newVal, held - (total - current[field] - current[field] + newVal > held ? 0 : 0));

    // Simpler: just set and let validation handle
    const next = { ...current, [field]: newVal };
    // Auto-adjust keep to fill remainder
    if (field !== "keep") {
      next.keep = held - next.sell - next.trade;
      if (next.keep < 0) {
        // Revert
        return;
      }
    } else {
      // Adjusting keep, reduce sell to compensate
      const remainder = held - next.keep - next.trade;
      if (remainder < 0) return;
      next.sell = remainder;
    }
    setKeep(next.keep);
    setSell(next.sell);
    setTrade(next.trade);
  }

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="text-base font-semibold">
          {es.decisions.acquiredStock.title(chainDef.name)}
        </h3>
        <p className="text-sm text-muted-foreground">
          {es.decisions.acquiredStock.subtitle(chainDef.name, survivorDef.name)}
        </p>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span
          className="inline-flex items-center justify-center rounded size-5 text-xs font-bold text-white"
          style={{ backgroundColor: chainDef.color }}
        >
          {chainDef.monogram}
        </span>
        <span>{es.decisions.acquiredStock.youHold(held)}</span>
        <span className="text-muted-foreground ml-auto">
          {es.decisions.acquiredStock.pricePerShare(pricePerShare)}
        </span>
      </div>

      {/* Counters */}
      <div className="space-y-2">
        {/* Keep */}
        <CounterRow
          label={es.decisions.acquiredStock.keep}
          value={keep}
          onDec={() => adjust("keep", -1)}
          onInc={() => adjust("keep", 1)}
          canDec={keep > 0}
          canInc={sell > 0}
        />

        {/* Sell */}
        <CounterRow
          label={es.decisions.acquiredStock.sell}
          value={sell}
          onDec={() => adjust("sell", -1)}
          onInc={() => adjust("sell", 1)}
          canDec={sell > 0}
          canInc={keep > 0}
          sub={sell > 0 ? es.decisions.acquiredStock.sellProceeds(sell * pricePerShare) : undefined}
        />

        {/* Trade */}
        <div className={!canTrade ? "opacity-40" : ""}>
          <CounterRow
            label={es.decisions.acquiredStock.trade}
            value={trade}
            onDec={() => adjust("trade", -2)}
            onInc={() => adjust("trade", 2)}
            canDec={trade > 0 && canTrade}
            canInc={keep >= 2 && canTrade && trade < maxTradeByBank}
            sub={
              !canTrade
                ? es.decisions.acquiredStock.tradeUnavailable
                : trade > 0
                  ? es.decisions.acquiredStock.tradeReceives(tradeReceived)
                  : es.decisions.acquiredStock.tradeExplanation
            }
          />
        </div>
      </div>

      {!tradeEven && (
        <p className="text-sm text-destructive">
          {es.decisions.acquiredStock.mustBeEven}
        </p>
      )}

      <Button
        className="w-full min-h-[44px]"
        size="lg"
        disabled={!valid}
        onClick={() => onConfirm(keep, sell, trade)}
      >
        {es.decisions.acquiredStock.confirm}
      </Button>
    </Card>
  );
}

function CounterRow({
  label,
  value,
  onDec,
  onInc,
  canDec,
  canInc,
  sub,
}: {
  label: string;
  value: number;
  onDec: () => void;
  onInc: () => void;
  canDec: boolean;
  canInc: boolean;
  sub?: string;
}) {
  return (
    <div className="flex items-center gap-2 text-base">
      <div className="flex-1 min-w-0">
        <p className="font-medium">{label}</p>
        {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon-sm" onClick={onDec} disabled={!canDec}>
          −
        </Button>
        <span className="w-5 text-center tabular-nums">{value}</span>
        <Button variant="outline" size="icon-sm" onClick={onInc} disabled={!canInc}>
          +
        </Button>
      </div>
    </div>
  );
}
