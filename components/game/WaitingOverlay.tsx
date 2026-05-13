"use client";

import { Card } from "@/components/ui/card";
import { es } from "@/lib/i18n/es";
import { CHAIN_BY_ID } from "@/lib/engine/constants";
import type { GameState, Decision, Player } from "@/lib/engine/types";

export default function WaitingOverlay({
  state,
}: {
  state: GameState;
}) {
  const pending = state.pendingDecisions[0];
  if (!pending) return null;

  const actor = state.players.find((p) => p.id === pending.playerId);
  const actorName = actor?.name ?? "?";
  const decision = pending.decision;

  let message: string;
  let context: string | null = null;

  switch (decision.type) {
    case "found_chain":
      message = es.decisions.waiting.foundChain(actorName);
      break;
    case "merger_survivor": {
      message = es.decisions.waiting.mergerSurvivor(actorName);
      const chainNames = decision.tiedChainIds
        .map((id) => CHAIN_BY_ID[id].name)
        .join(" / ");
      context = chainNames;
      break;
    }
    case "acquired_stock": {
      const chainName = CHAIN_BY_ID[decision.chainId].name;
      const survivorName = CHAIN_BY_ID[decision.survivorId].name;
      message = es.decisions.waiting.acquiredStock(actorName, chainName);
      context = `${chainName} → ${survivorName}`;
      break;
    }
    case "buy_stocks":
      message = es.decisions.waiting.generic(actorName);
      break;
    default:
      message = es.decisions.waiting.generic(actorName);
  }

  // Show how many decisions remain in queue
  const queueSize = state.pendingDecisions.length;

  return (
    <Card className="p-4 space-y-2 text-center">
      <div className="flex items-center justify-center gap-2">
        <span className="size-2 rounded-full bg-muted-foreground animate-pulse" />
        <p className="text-base">{message}</p>
      </div>
      {context && (
        <p className="text-sm text-muted-foreground">{context}</p>
      )}
      {queueSize > 1 && (
        <p className="text-sm text-muted-foreground">
          {queueSize - 1} decisión{queueSize - 1 === 1 ? "" : "es"} más en cola
        </p>
      )}
    </Card>
  );
}
