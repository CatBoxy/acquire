"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { es } from "@/lib/i18n/es";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/lib/engine/constants";
import type { RoomState } from "@/lib/hooks/useRoomState";

export default function Lobby({
  code,
  room,
}: {
  code: string;
  room: RoomState;
}) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const { state, session, dispatch } = room;

  if (!state || !session) return null;

  const isHost = state.hostId === session.playerId;
  const playerCount = state.players.length;
  const canStart = isHost && playerCount >= MIN_PLAYERS;

  async function handleStart() {
    setStarting(true);
    try {
      const res = await fetch(`/api/rooms/${code}/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session!.token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? es.errors.generic);
      }
    } catch {
      toast.error(es.errors.networkError);
    } finally {
      setStarting(false);
    }
  }

  function handleCopyCode() {
    navigator.clipboard.writeText(code).then(() => {
      toast.success(es.lobby.codeCopied);
    });
  }

  function handleLeave() {
    localStorage.removeItem(`acquire:session:${code}`);
    router.push("/");
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {es.lobby.title(code)}
          </h1>
          <p className="text-muted-foreground text-base">
            {es.lobby.waitingForPlayers}
          </p>
        </div>

        {/* Code + copy */}
        <div className="flex items-center justify-center gap-2">
          <span className="text-3xl font-mono font-bold tracking-[0.3em]">
            {code}
          </span>
          <Button variant="outline" size="default" onClick={handleCopyCode}>
            {es.lobby.copyCode}
          </Button>
        </div>
        <p className="text-center text-sm text-muted-foreground">
          {es.lobby.shareInstructions}
        </p>

        {/* Player list */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-base text-muted-foreground">
            <span>{es.game.players}</span>
            <span>{es.lobby.playerCount(playerCount, MAX_PLAYERS)}</span>
          </div>
          <ul className="space-y-1.5">
            {state.players.map((player, i) => (
              <li
                key={player.id}
                className="flex items-center justify-between rounded-md bg-secondary/50 px-3 py-2.5 text-base"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">
                    {player.name}
                    {player.id === session.playerId && (
                      <span className="ml-1.5 text-sm text-muted-foreground">
                        ({es.common.you.toLowerCase()})
                      </span>
                    )}
                  </span>
                  {player.id === state.hostId && (
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-sm text-primary">
                      {es.lobby.youAreHost.replace("Sos el ", "")}
                    </span>
                  )}
                </div>
                <span className="text-sm text-muted-foreground">
                  {es.lobby.seatNumber(i + 1)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Game settings */}
        <div className="space-y-2">
          <label className="flex items-center gap-3 rounded-md bg-secondary/30 px-3 py-2.5">
            <input
              type="checkbox"
              checked={state.publicStocks}
              disabled={!isHost}
              onChange={async (e) => {
                const err = await dispatch({
                  type: "set_public_stocks",
                  enabled: e.target.checked,
                });
                if (err) toast.error(err);
              }}
              className="size-4 rounded accent-primary"
            />
            <span className="flex-1">
              <span className="text-base font-medium">{es.lobby.publicStocks}</span>
              <span className="block text-sm text-muted-foreground">
                {es.lobby.publicStocksHint}
              </span>
            </span>
          </label>
          <label className="flex items-center gap-3 rounded-md bg-secondary/30 px-3 py-2.5">
            <input
              type="checkbox"
              checked={state.dividendsEnabled}
              disabled={!isHost}
              onChange={async (e) => {
                const err = await dispatch({
                  type: "set_dividends_enabled",
                  enabled: e.target.checked,
                });
                if (err) toast.error(err);
              }}
              className="size-4 rounded accent-primary"
            />
            <span className="flex-1">
              <span className="text-base font-medium">{es.lobby.dividendsLabel}</span>
              <span className="block text-sm text-muted-foreground">
                {es.lobby.dividendsHint}
              </span>
            </span>
          </label>
          <label className="flex items-center gap-3 rounded-md bg-secondary/30 px-3 py-2.5">
            <input
              type="checkbox"
              checked={state.onlineMode}
              disabled={!isHost}
              onChange={async (e) => {
                const err = await dispatch({
                  type: "set_online_mode",
                  enabled: e.target.checked,
                });
                if (err) toast.error(err);
              }}
              className="size-4 rounded accent-primary"
            />
            <span className="flex-1">
              <span className="text-base font-medium">{es.lobby.onlineModeLabel}</span>
              <span className="block text-sm text-muted-foreground">
                {es.lobby.onlineModeHint}
              </span>
            </span>
          </label>
          <label className="flex items-center gap-3 rounded-md bg-secondary/30 px-3 py-2.5">
            <input
              type="checkbox"
              checked={state.tileMarketEnabled}
              disabled={!isHost}
              onChange={async (e) => {
                const err = await dispatch({
                  type: "set_tile_market_enabled",
                  enabled: e.target.checked,
                });
                if (err) toast.error(err);
              }}
              className="size-4 rounded accent-primary"
            />
            <span className="flex-1">
              <span className="text-base font-medium">{es.lobby.tileMarketLabel}</span>
              <span className="block text-sm text-muted-foreground">
                {es.lobby.tileMarketHint}
              </span>
            </span>
          </label>
        </div>

        {/* Actions */}
        <div className="space-y-2">
          {isHost && (
            <>
              <Button
                className="w-full"
                size="lg"
                onClick={handleStart}
                disabled={!canStart || starting}
              >
                {starting ? es.common.loading : es.lobby.startGame}
              </Button>
              {playerCount < MIN_PLAYERS && (
                <p className="text-center text-sm text-muted-foreground">
                  {es.lobby.minPlayersWarning}
                </p>
              )}
            </>
          )}

          {!isHost && (
            <p className="text-center text-base text-muted-foreground">
              {es.lobby.waitingForPlayers}…
            </p>
          )}

          <Button
            className="w-full"
            variant="ghost"
            size="default"
            onClick={handleLeave}
          >
            {es.lobby.leaveRoom}
          </Button>
        </div>
      </Card>
    </main>
  );
}
