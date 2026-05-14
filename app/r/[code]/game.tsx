"use client";

import { useState, useCallback } from "react";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { es } from "@/lib/i18n/es";
import Board from "@/components/board/Board";
import Hand from "@/components/hand/Hand";
import PlayerStrip from "@/components/players/PlayerStrip";
import ChainBar from "@/components/chains/ChainBar";
import BuyStocksDialog from "@/components/decisions/BuyStocksDialog";
import DrawTilePrompt from "@/components/decisions/DrawTilePrompt";
import FoundChainDialog from "@/components/decisions/FoundChainDialog";
import MergerSurvivorDialog from "@/components/decisions/MergerSurvivorDialog";
import AcquiredStockDialog from "@/components/decisions/AcquiredStockDialog";
import WaitingOverlay from "@/components/game/WaitingOverlay";
import TileMarket from "@/components/game/TileMarket";
import ActionSheet from "@/components/game/ActionSheet";
import GameLog from "@/components/log/GameLog";
import { Button } from "@/components/ui/button";
import { canAnnounceEnd } from "@/lib/engine/effects";
import type { RoomState } from "@/lib/hooks/useRoomState";
import type { ChainId } from "@/lib/engine/types";

export default function Game({
  room,
}: {
  room: RoomState;
}) {
  const { state: rawState, session, dispatch } = room;
  if (!rawState || !session) return null;
  const state = rawState;

  const myPlayer = state.players.find((p) => p.id === session.playerId);
  if (!myPlayer) return null;

  const isMyTurn = myPlayer.seat === state.currentSeat;
  const currentPlayerName =
    state.players.find((p) => p.seat === state.currentSeat)?.name ?? "?";

  const turnPhase = state.turnPhase;

  // Am I the one who needs to act on the current pending decision?
  const amActor =
    state.pendingDecisions.length > 0 &&
    state.pendingDecisions[0].playerId === session.playerId;
  const myDecision = amActor ? state.pendingDecisions[0].decision : null;

  async function handlePlace(tile: string) {
    const err = await dispatch({ type: "place_tile", tile });
    if (err) toast.error(err);
  }

  async function handleBuy(purchases: { chainId: ChainId; count: number }[]) {
    const err = await dispatch({ type: "buy_stocks", purchases });
    if (err) toast.error(err);
  }

  async function handleDraw(tile: string): Promise<string | null> {
    return dispatch({ type: "draw_tile", tile });
  }

  async function handleDrawOnline(): Promise<string | null> {
    return dispatch({ type: "draw_tile" });
  }

  async function handleMarketPick(tile: string) {
    const err = await dispatch({ type: "draw_tile", tile });
    if (err) toast.error(err);
  }

  async function handleEndTurn() {
    const err = await dispatch({ type: "end_turn" });
    if (err) toast.error(err);
  }

  async function handleFoundChain(chainId: ChainId) {
    const err = await dispatch({ type: "choose_founding_chain", chainId });
    if (err) toast.error(err);
  }

  async function handleMergerSurvivor(chainId: ChainId) {
    const err = await dispatch({ type: "choose_merger_survivor", chainId });
    if (err) toast.error(err);
  }

  async function handleAcquiredStock(keep: number, sell: number, trade: number) {
    const err = await dispatch({ type: "resolve_acquired_stock", keep, sell, trade });
    if (err) toast.error(err);
  }

  async function handleAnnounceEnd() {
    const err = await dispatch({ type: "announce_end" });
    if (err) toast.error(err);
  }

  async function handleRevert() {
    const err = await dispatch({ type: "revert_placement" });
    if (err) toast.error(err);
  }

  const showAnnounceButton =
    isMyTurn &&
    state.endAnnouncedBy === null &&
    canAnnounceEnd(state);

  const showRevertButton =
    isMyTurn &&
    !!state._snapshot &&
    (turnPhase === "awaiting_buy" || turnPhase === "awaiting_found_chain");

  const [hintsEnabled, setHintsEnabled] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("acquire:hints") !== "off";
  });
  const toggleHints = useCallback(() => {
    setHintsEnabled((prev) => {
      const next = !prev;
      localStorage.setItem("acquire:hints", next ? "on" : "off");
      return next;
    });
  }, []);

  const showHints = hintsEnabled && isMyTurn && turnPhase === "awaiting_place";

  const [logOpen, setLogOpen] = useState(false);

  return (
    <>
    <main className="flex flex-col flex-1 max-w-lg mx-auto w-full p-2 gap-2 overflow-y-auto pb-48 sm:pb-2">
      {/* Turn indicator + log toggle */}
      <div className="flex items-center justify-between text-base py-1">
        <span className="w-10" />
        <span className={isMyTurn ? "font-semibold" : "text-muted-foreground"}>
          {isMyTurn ? es.game.yourTurn : es.game.currentTurn(currentPlayerName)}
        </span>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={() => setLogOpen(!logOpen)}
          className="text-muted-foreground"
          title={es.game.log}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="size-4">
            <path d="M3 4.75a.75.75 0 0 1 .75-.75h8.5a.75.75 0 0 1 0 1.5h-8.5A.75.75 0 0 1 3 4.75Zm0 3.25a.75.75 0 0 1 .75-.75h8.5a.75.75 0 0 1 0 1.5h-8.5A.75.75 0 0 1 3 8Zm.75 2.5a.75.75 0 0 0 0 1.5h5a.75.75 0 0 0 0-1.5h-5Z" />
          </svg>
        </Button>
      </div>

      {/* Chain bar */}
      <ChainBar chains={state.chains} />

      {/* Tile market (when enabled) */}
      {state.tileMarketEnabled && (
        <TileMarket
          market={state.market}
          canPick={isMyTurn && turnPhase === "awaiting_draw" && myPlayer!.hand.length < 6}
          onPick={handleMarketPick}
        />
      )}

      {/* Board */}
      <Board
        board={state.board}
        handTiles={showHints ? new Set(myPlayer.hand) : undefined}
        onPlaceTile={
          isMyTurn && turnPhase === "awaiting_place"
            ? handlePlace
            : undefined
        }
      />

      {/* Players */}
      <PlayerStrip
        players={state.players}
        currentSeat={state.currentSeat}
        myId={session.playerId}
        chains={state.chains}
        publicStocks={state.publicStocks}
      />

      {/* Hand + inline revert button + hints toggle */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-muted-foreground">{es.game.hand}</p>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={toggleHints}
            className="text-muted-foreground"
            title={hintsEnabled ? "Ocultar ayudas" : "Mostrar ayudas"}
          >
            {hintsEnabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </Button>
        </div>
        <Hand
          tiles={myPlayer.hand}
          canPlace={isMyTurn && turnPhase === "awaiting_place"}
          canRevert={showRevertButton}
          gameState={state}
          onPlace={handlePlace}
          onRevert={handleRevert}
        />
      </div>

      {/* Announce end-game button */}
      {showAnnounceButton && (
        <Button
          variant="outline"
          size="sm"
          className="w-full border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
          onClick={handleAnnounceEnd}
        >
          {es.game.announceEnd}
        </Button>
      )}

      {/* Action area */}
      {renderActionArea()}
    </main>

    {/* Log panel — bottom drawer on mobile, right panel on desktop */}
    {logOpen && (
      <div className="fixed inset-0 z-40 flex" onClick={() => setLogOpen(false)}>
        {/* Backdrop */}
        <div className="absolute inset-0 bg-black/40" />

        {/* Panel: bottom on mobile, right on sm+ */}
        <div
          className={cn(
            "absolute bg-card border-border overflow-hidden flex flex-col",
            // Mobile: bottom drawer
            "inset-x-0 bottom-0 top-auto h-[60vh] rounded-t-xl border-t",
            // Desktop: right panel
            "sm:inset-y-0 sm:right-0 sm:left-auto sm:top-0 sm:bottom-0 sm:h-auto sm:w-80 sm:rounded-t-none sm:rounded-l-xl sm:border-l sm:border-t-0",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <GameLog log={state.log} />
        </div>
      </div>
    )}
    </>
  );

  function renderActionArea() {
    // --- Decision modals (I am the actor) ---

    if (turnPhase === "awaiting_found_chain" && myDecision?.type === "found_chain") {
      return (
        <ActionSheet>
          <FoundChainDialog
            chains={state.chains}
            onChoose={handleFoundChain}
          />
        </ActionSheet>
      );
    }

    if (turnPhase === "awaiting_merger_survivor" && myDecision?.type === "merger_survivor") {
      return (
        <ActionSheet>
          <MergerSurvivorDialog
            tiedChainIds={myDecision.tiedChainIds}
            chains={state.chains}
            onChoose={handleMergerSurvivor}
          />
        </ActionSheet>
      );
    }

    if (turnPhase === "awaiting_acquired_stock" && myDecision?.type === "acquired_stock") {
      const survivorChain = state.chains[myDecision.survivorId];
      return (
        <ActionSheet>
          <AcquiredStockDialog
            chainId={myDecision.chainId}
            survivorId={myDecision.survivorId}
            pricePerShare={myDecision.pricePerShare}
            held={myPlayer!.stocks[myDecision.chainId]}
            survivorRemaining={survivorChain.stocksRemaining}
            onConfirm={handleAcquiredStock}
          />
        </ActionSheet>
      );
    }

    // --- Waiting overlay (someone else is deciding) ---

    if (
      (turnPhase === "awaiting_found_chain" ||
        turnPhase === "awaiting_merger_survivor" ||
        turnPhase === "awaiting_acquired_stock" ||
        turnPhase === "resolving_merger") &&
      !amActor
    ) {
      return <WaitingOverlay state={state} />;
    }

    // --- Normal turn phases (I am the current player) ---

    if (isMyTurn && turnPhase === "awaiting_place") {
      return (
        <p className="text-center text-sm text-muted-foreground">
          {es.game.phasePlace}
        </p>
      );
    }

    if (isMyTurn && turnPhase === "awaiting_buy") {
      return (
        <ActionSheet>
          <BuyStocksDialog
            chains={state.chains}
            money={myPlayer!.money}
            onConfirm={handleBuy}
          />
        </ActionSheet>
      );
    }

    if (isMyTurn && turnPhase === "awaiting_draw") {
      return (
        <ActionSheet>
          <DrawTilePrompt
            handSize={myPlayer!.hand.length}
            onlineMode={state.onlineMode}
            tileMarketEnabled={state.tileMarketEnabled}
            onDraw={handleDraw}
            onDrawOnline={handleDrawOnline}
            onEndTurn={handleEndTurn}
          />
        </ActionSheet>
      );
    }

    // Not my turn, normal play
    if (!isMyTurn && turnPhase !== "ended") {
      return (
        <p className="text-center text-base text-muted-foreground py-2">
          {es.game.waitingFor(currentPlayerName)}
        </p>
      );
    }

    return null;
  }
}
