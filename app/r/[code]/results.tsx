"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fmtMoney, es } from "@/lib/i18n/es";
import { cn } from "@/lib/utils";
import type { RoomState } from "@/lib/hooks/useRoomState";

export default function Results({
  code,
  room,
}: {
  code: string;
  room: RoomState;
}) {
  const router = useRouter();
  const { state: rawState, session } = room;
  if (!rawState || !session) return null;
  const state = rawState;

  const sorted = [...state.players].sort((a, b) => b.money - a.money);
  const maxMoney = sorted[0]?.money ?? 0;
  const winners = sorted.filter((p) => p.money === maxMoney);
  const isWinner = winners.some((w) => w.id === session.playerId);
  const isTie = winners.length > 1;

  let banner: string;
  if (isWinner && isTie) {
    banner = es.results.youTied;
  } else if (isWinner) {
    banner = es.results.youWon;
  } else if (isTie) {
    banner = winners.map((w) => w.name).join(" y ");
  } else {
    banner = es.results.wonBy(winners[0]?.name ?? "?");
  }

  function handleDownload() {
    const data = JSON.stringify(state.log, null, 2);
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const date = new Date().toISOString().slice(0, 10);
    const a = document.createElement("a");
    a.href = url;
    a.download = `acquire-${code}-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleBackHome() {
    localStorage.removeItem(`acquire:session:${code}`);
    router.push("/");
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-md p-6 space-y-5">
        {/* Title */}
        <div className="text-center">
          <h1 className="text-2xl font-bold">{es.results.title}</h1>
        </div>

        {/* Winner banner */}
        <div className="text-center py-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
          <p className="text-lg font-semibold text-amber-400">{banner}</p>
          {winners.length === 1 && (
            <p className="text-base text-muted-foreground">
              {fmtMoney(maxMoney)}
            </p>
          )}
          {winners.length > 1 && (
            <p className="text-base text-muted-foreground">
              {fmtMoney(maxMoney)} cada uno
            </p>
          )}
        </div>

        {/* Standings table */}
        <div>
          <h2 className="text-lg font-semibold mb-2">
            {es.results.finalStandings}
          </h2>
          <div className="space-y-1">
            {sorted.map((p, i) => {
              const isPlayerWinner = p.money === maxMoney;
              const isMe = p.id === session.playerId;
              return (
                <div
                  key={p.id}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-3 py-2 text-base",
                    isPlayerWinner && "bg-amber-500/5 border border-amber-500/15",
                    !isPlayerWinner && "bg-secondary/30",
                  )}
                >
                  <span className="text-base text-muted-foreground w-5">
                    {es.results.rank(i + 1)}
                  </span>
                  <span className="font-medium flex-1 min-w-0 truncate">
                    {p.name}
                    {isMe && (
                      <span className="ml-1 text-base text-muted-foreground">
                        ({es.common.you.toLowerCase()})
                      </span>
                    )}
                  </span>
                  <span
                    className={cn(
                      "tabular-nums font-medium",
                      isPlayerWinner ? "text-amber-400" : "text-muted-foreground",
                    )}
                  >
                    {fmtMoney(p.money)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-2">
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={handleDownload}
          >
            {es.results.downloadLog}
          </Button>
          <Button
            size="sm"
            className="w-full"
            onClick={handleBackHome}
          >
            {es.results.backHome}
          </Button>
        </div>
      </Card>
    </main>
  );
}
