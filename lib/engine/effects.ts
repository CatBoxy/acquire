// lib/engine/effects.ts
//
// Pure sub-routines used by the reducer: founding chains, growing chains,
// initiating and resolving mergers, paying stockholder bonuses, and
// end-game payouts. None of these mutate their inputs.

import { compareTiles } from './board';
import { classifyPlacement, hasLegalPlacement } from './chains';
import {
  ALL_TILES,
  CHAIN_BY_ID,
  CHAIN_IDS,
  DIVIDEND_DIVISOR,
  HAND_SIZE,
  MIN_DIVIDEND_CHAIN_SIZE,
  STARTING_MONEY,
  STOCKS_PER_CHAIN,
  TILE_MARKET_SIZE,
} from './constants';
import { getBuySellPrice, getStockholderBonus } from './prices';
import { seededShuffle } from './shuffle';
import type {
  GameState,
  Player,
  ChainId,
  TileCode,
  BoardCell,
  LogEntry,
  Decision,
} from './types';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function ts(): string {
  return new Date().toISOString();
}

function logEntry(
  playerId: string | null,
  type: string,
  summary: string,
  data?: unknown,
): LogEntry {
  return { ts: ts(), playerId, type, summary, data };
}

/** Deep-clone state to avoid mutation. */
export function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state));
}

/** Round up to the nearest $100. */
export function roundUp100(n: number): number {
  return Math.ceil(n / 100) * 100;
}

/** Get player by id. */
function getPlayer(state: GameState, id: string): Player {
  return state.players.find((p) => p.id === id)!;
}

/** Get the player at the current seat. */
function currentPlayer(state: GameState): Player {
  return state.players.find((p) => p.seat === state.currentSeat)!;
}

/** Players ordered starting from mergemaker seat going clockwise. */
function playersFromSeat(state: GameState, startSeat: number): Player[] {
  const sorted = [...state.players].sort((a, b) => a.seat - b.seat);
  const idx = sorted.findIndex((p) => p.seat === startSeat);
  return [...sorted.slice(idx), ...sorted.slice(0, idx)];
}

/** Move tiles from bag to market until market is full or bag is empty. Mutates state. */
export function refillMarket(state: GameState): void {
  while (state.market.length < TILE_MARKET_SIZE && state.bag.length > 0) {
    state.market.push(state.bag.shift()!);
  }
}

// ---------------------------------------------------------------------------
// Game start
// ---------------------------------------------------------------------------

export function initGame(state: GameState): GameState {
  const s = cloneState(state);
  s.phase = 'playing';

  // Initialize board: all empty
  for (const tile of ALL_TILES) {
    s.board[tile] = { state: 'empty' };
  }

  // Initialize chains
  for (const id of CHAIN_IDS) {
    s.chains[id] = {
      id,
      active: false,
      hqTile: null,
      tiles: [],
      stocksRemaining: STOCKS_PER_CHAIN,
    };
  }

  // Give each player starting money and empty stocks
  for (const player of s.players) {
    player.money = STARTING_MONEY;
    player.stocks = {} as Record<ChainId, number>;
    for (const id of CHAIN_IDS) {
      player.stocks[id] = 0;
    }
    player.hand = [];
  }

  // Shuffle the bag with a seed derived from the room state
  const seed = Date.now();
  s.bag = seededShuffle(ALL_TILES, seed);

  // Each player draws a seeding tile for seat order
  const seedTiles: { playerId: string; tile: TileCode }[] = [];
  for (const player of s.players) {
    const tile = s.bag.shift()!;
    seedTiles.push({ playerId: player.id, tile });
    s.board[tile] = { state: 'independent' };
  }

  // Sort by proximity to A1 to determine seat order
  seedTiles.sort((a, b) => compareTiles(a.tile, b.tile));
  for (let i = 0; i < seedTiles.length; i++) {
    const player = getPlayer(s, seedTiles[i].playerId);
    player.seat = i;
  }

  // Deal 6 tiles to each player (in seat order)
  const playersBySeat = [...s.players].sort((a, b) => a.seat - b.seat);
  for (const player of playersBySeat) {
    for (let i = 0; i < HAND_SIZE; i++) {
      if (s.bag.length === 0) break;
      player.hand.push(s.bag.shift()!);
    }
  }

  // Populate tile market if enabled
  s.market = [];
  if (s.tileMarketEnabled) {
    refillMarket(s);
  }

  s.currentSeat = 0;
  s.turnPhase = 'awaiting_place';

  const firstPlayer = playersBySeat[0];
  s.log.push(logEntry(null, 'game_started', 'La partida comenzó'));
  s.log.push(
    logEntry(null, 'seat_order', `${firstPlayer.name} arranca`),
  );

  // Check no-legal-placements edge case for first player
  if (!hasLegalPlacement(s, firstPlayer.hand)) {
    s.log.push(
      logEntry(
        firstPlayer.id,
        'placement_skipped',
        `${firstPlayer.name} no puede colocar ninguna ficha esta vuelta (todas fundarían una 8va cadena)`,
      ),
    );
    s.turnPhase = 'awaiting_buy';
    s.pendingDecisions = [{ playerId: firstPlayer.id, decision: { type: 'buy_stocks' } }];
  }

  return s;
}

// ---------------------------------------------------------------------------
// Place tile
// ---------------------------------------------------------------------------

export function applyPlaceTile(
  state: GameState,
  tile: TileCode,
  actorId: string,
): GameState {
  // Save pre-placement snapshot (without any existing snapshot to avoid nesting)
  const snapshot = cloneState(state);
  snapshot._snapshot = null;

  const s = cloneState(state);
  const player = getPlayer(s, actorId);

  // Remove tile from hand
  player.hand = player.hand.filter((t) => t !== tile);

  // Place on board as independent initially
  s.board[tile] = { state: 'independent' };

  s.log.push(
    logEntry(actorId, 'tile_placed', `${player.name} colocó la ficha ${tile}`),
  );

  const effect = classifyPlacement(state, tile);

  switch (effect.type) {
    case 'nothing':
      s.log.push(
        logEntry(null, 'tile_independent', `${tile} queda como ficha independiente`),
      );
      s.turnPhase = 'awaiting_buy';
      s.pendingDecisions = [{ playerId: actorId, decision: { type: 'buy_stocks' } }];
      s._snapshot = snapshot; // revertible
      break;

    case 'grow':
      applyGrow(s, tile, effect.chainId, effect.connectedIndependents);
      s.turnPhase = 'awaiting_buy';
      s.pendingDecisions = [{ playerId: actorId, decision: { type: 'buy_stocks' } }];
      s._snapshot = snapshot; // revertible
      break;

    case 'found':
      // Player must choose which chain to found
      s.turnPhase = 'awaiting_found_chain';
      s.pendingDecisions = [
        {
          playerId: actorId,
          decision: {
            type: 'found_chain',
            tile,
            connectedTiles: effect.connectedTiles,
          },
        },
      ];
      s._snapshot = snapshot; // revertible
      break;

    case 'merge':
      applyMergerStart(s, tile, effect.chainIds, effect.connectedIndependents, actorId);
      s._snapshot = null; // mergers are NOT revertible
      break;

    default:
      break;
  }

  return s;
}

// ---------------------------------------------------------------------------
// Revert placement
// ---------------------------------------------------------------------------

export function applyRevertPlacement(
  state: GameState,
  actorId: string,
): GameState {
  if (!state._snapshot) {
    return state; // no snapshot, nothing to revert
  }
  const restored = cloneState(state._snapshot);
  restored._snapshot = null;
  const player = getPlayer(restored, actorId);
  restored.log.push(
    logEntry(actorId, 'placement_reverted', `${player.name} revirtió la colocación`),
  );
  return restored;
}

// ---------------------------------------------------------------------------
// Grow
// ---------------------------------------------------------------------------

function applyGrow(
  state: GameState,
  tile: TileCode,
  chainId: ChainId,
  connectedIndependents: TileCode[],
): void {
  const chain = state.chains[chainId];

  // The placed tile joins the chain
  state.board[tile] = { state: 'chain', chainId, isHQ: false };
  chain.tiles.push(tile);

  // Connected independents also join
  for (const t of connectedIndependents) {
    state.board[t] = { state: 'chain', chainId, isHQ: false };
    if (!chain.tiles.includes(t)) {
      chain.tiles.push(t);
    }
  }

  state.log.push(
    logEntry(
      null,
      'chain_grew',
      `${CHAIN_BY_ID[chainId].name} creció a ${chain.tiles.length} ficha${chain.tiles.length === 1 ? '' : 's'}`,
    ),
  );

  if (chain.tiles.length >= 10) {
    state.log.push(
      logEntry(null, 'chain_safe', `${CHAIN_BY_ID[chainId].name} es ahora una cadena segura`),
    );
  }
}

// ---------------------------------------------------------------------------
// Found chain
// ---------------------------------------------------------------------------

export function applyFoundChain(
  state: GameState,
  chainId: ChainId,
  actorId: string,
): GameState {
  const s = cloneState(state);
  const pending = s.pendingDecisions[0];
  if (!pending || pending.decision.type !== 'found_chain') return s;

  const { tile, connectedTiles } = pending.decision;
  const chain = s.chains[chainId];
  const player = getPlayer(s, actorId);

  // Activate chain
  chain.active = true;
  chain.hqTile = tile;

  // All connected tiles + the placed tile join the chain
  const allTiles = [tile, ...connectedTiles];
  for (const t of allTiles) {
    s.board[t] = { state: 'chain', chainId, isHQ: t === tile };
    if (!chain.tiles.includes(t)) {
      chain.tiles.push(t);
    }
  }

  s.log.push(
    logEntry(actorId, 'chain_founded', `${player.name} fundó ${CHAIN_BY_ID[chainId].name}`),
  );

  // Founder bonus: 1 free stock (or cash if none left) — §2.7
  if (chain.stocksRemaining > 0) {
    chain.stocksRemaining--;
    player.stocks[chainId]++;
    s.log.push(
      logEntry(
        actorId,
        'founder_bonus_stock',
        `${player.name} recibió 1 acción de ${CHAIN_BY_ID[chainId].name} como fundador`,
      ),
    );
  } else {
    const price = getBuySellPrice(CHAIN_BY_ID[chainId].tier, chain.tiles.length);
    player.money += price;
    s.log.push(
      logEntry(
        actorId,
        'founder_bonus_cash',
        `${player.name} recibió $${price.toLocaleString('es-AR')} como bonificación de fundación (no quedaban acciones de ${CHAIN_BY_ID[chainId].name})`,
      ),
    );
  }

  // Move to buy phase
  s.turnPhase = 'awaiting_buy';
  s.pendingDecisions = [{ playerId: actorId, decision: { type: 'buy_stocks' } }];

  return s;
}

// ---------------------------------------------------------------------------
// Buy stocks
// ---------------------------------------------------------------------------

export function applyBuyStocks(
  state: GameState,
  purchases: { chainId: ChainId; count: number }[],
  actorId: string,
): GameState {
  const s = cloneState(state);
  const player = getPlayer(s, actorId);

  for (const { chainId, count } of purchases) {
    if (count <= 0) continue;
    const chain = s.chains[chainId];
    const price = getBuySellPrice(CHAIN_BY_ID[chainId].tier, chain.tiles.length);
    const cost = price * count;
    player.money -= cost;
    player.stocks[chainId] += count;
    chain.stocksRemaining -= count;

    s.log.push(
      logEntry(
        actorId,
        'stocks_bought',
        `${player.name} compró ${count} acción${count === 1 ? '' : 'es'} de ${CHAIN_BY_ID[chainId].name} por $${cost.toLocaleString('es-AR')}`,
      ),
    );
  }

  // Move to draw phase
  s.turnPhase = 'awaiting_draw';
  s.pendingDecisions = [];

  return s;
}

// ---------------------------------------------------------------------------
// Draw tile
// ---------------------------------------------------------------------------

/**
 * Pick a random tile from the bag. Injectable RNG for testing;
 * defaults to crypto-quality randomness in production.
 */
export function pickRandomTile(
  bag: TileCode[],
  rng: () => number = () => crypto.getRandomValues(new Uint32Array(1))[0] / 0x100000000,
): TileCode {
  const idx = Math.floor(rng() * bag.length);
  return bag[idx];
}

export function applyDrawTile(
  state: GameState,
  tile: TileCode | undefined,
  actorId: string,
  rng?: () => number,
): GameState {
  const s = cloneState(state);
  const player = getPlayer(s, actorId);

  let drawn: TileCode;
  if (s.tileMarketEnabled) {
    // Market mode: tile was picked from the market by the player
    drawn = tile!;
    s.market = s.market.filter((t) => t !== drawn);
    s.log.push(
      logEntry(actorId, 'tile_market_draw', `${player.name} eligió ${drawn} del mercado`),
    );
    refillMarket(s);
  } else if (s.onlineMode) {
    drawn = pickRandomTile(s.bag, rng);
    s.bag = s.bag.filter((t) => t !== drawn);
    s.log.push(logEntry(actorId, 'tile_drawn', `${player.name} robó una ficha`));
  } else {
    drawn = tile!;
    s.bag = s.bag.filter((t) => t !== drawn);
    s.log.push(logEntry(actorId, 'tile_drawn', `${player.name} robó una ficha`));
  }

  player.hand.push(drawn);

  return s;
}

// ---------------------------------------------------------------------------
// Discard unplayable
// ---------------------------------------------------------------------------

export function applyDiscardUnplayable(
  state: GameState,
  tile: TileCode,
  replacement: TileCode | undefined,
  actorId: string,
  rng?: () => number,
): GameState {
  const s = cloneState(state);
  const player = getPlayer(s, actorId);

  // Remove tile from hand, mark as discarded
  player.hand = player.hand.filter((t) => t !== tile);
  s.board[tile] = { state: 'empty' }; // conceptually discarded, not on board

  s.log.push(
    logEntry(
      actorId,
      'unplayable_discarded',
      `${player.name} descartó ${tile} (fusionaría dos cadenas seguras)`,
    ),
  );

  // Draw replacement
  let drawn: TileCode;
  if (s.tileMarketEnabled) {
    drawn = replacement!;
    s.market = s.market.filter((t) => t !== drawn);
    refillMarket(s);
  } else if (s.onlineMode) {
    drawn = pickRandomTile(s.bag, rng);
    s.bag = s.bag.filter((t) => t !== drawn);
  } else {
    drawn = replacement!;
    s.bag = s.bag.filter((t) => t !== drawn);
  }
  player.hand.push(drawn);

  s.log.push(logEntry(actorId, 'tile_drawn', `${player.name} robó una ficha`));

  return s;
}

// ---------------------------------------------------------------------------
// Dividends (expansion rule)
// ---------------------------------------------------------------------------

export type DividendBreakdown = {
  chainId: ChainId;
  shares: number;
  amount: number;
};

/**
 * Calculate dividends for a player from all active chains with size ≥ MIN_DIVIDEND_CHAIN_SIZE.
 * Pure function — always returns correct totals regardless of dividendsEnabled flag.
 */
export function calculateDividends(
  state: GameState,
  playerId: string,
): { total: number; breakdown: DividendBreakdown[] } {
  const player = getPlayer(state, playerId);
  const breakdown: DividendBreakdown[] = [];
  let total = 0;

  for (const chainId of CHAIN_IDS) {
    const chain = state.chains[chainId];
    if (!chain.active) continue;
    if (chain.tiles.length < MIN_DIVIDEND_CHAIN_SIZE) continue;

    const shares = player.stocks[chainId];
    if (shares <= 0) continue;

    const price = getBuySellPrice(CHAIN_BY_ID[chainId].tier, chain.tiles.length);
    const perShare = Math.floor(price / DIVIDEND_DIVISOR);
    const amount = shares * perShare;

    breakdown.push({ chainId, shares, amount });
    total += amount;
  }

  return { total, breakdown };
}

// ---------------------------------------------------------------------------
// End turn
// ---------------------------------------------------------------------------

export function applyEndTurn(state: GameState, actorId: string): GameState {
  const s = cloneState(state);

  // If end was announced, trigger end-game
  if (s.endAnnouncedBy !== null) {
    return applyEndGame(s);
  }

  // Advance to next player
  const seats = s.players.map((p) => p.seat).sort((a, b) => a - b);
  const currentIdx = seats.indexOf(s.currentSeat);
  const nextIdx = (currentIdx + 1) % seats.length;
  s.currentSeat = seats[nextIdx];
  s.turnPhase = 'awaiting_place';
  s.pendingDecisions = [];

  // Pay dividends to the new current player (expansion rule)
  const nextPlayer = currentPlayer(s);
  if (s.dividendsEnabled) {
    const div = calculateDividends(s, nextPlayer.id);
    if (div.total > 0) {
      nextPlayer.money += div.total;
      const breakdownText = div.breakdown
        .map((d) => `$${d.amount.toLocaleString('es-AR')} de ${CHAIN_BY_ID[d.chainId].name}`)
        .join(', ');
      s.log.push(
        logEntry(
          nextPlayer.id,
          'dividend_payment',
          `${nextPlayer.name} cobró $${div.total.toLocaleString('es-AR')} en dividendos (${breakdownText})`,
        ),
      );
    }
  }

  // Check no-legal-placements edge case
  if (!hasLegalPlacement(s, nextPlayer.hand)) {
    s.log.push(
      logEntry(
        nextPlayer.id,
        'placement_skipped',
        `${nextPlayer.name} no puede colocar ninguna ficha esta vuelta (todas fundarían una 8va cadena)`,
      ),
    );
    s.turnPhase = 'awaiting_buy';
    s.pendingDecisions = [{ playerId: nextPlayer.id, decision: { type: 'buy_stocks' } }];
  }

  return s;
}

// ---------------------------------------------------------------------------
// Announce end
// ---------------------------------------------------------------------------

export function applyAnnounceEnd(state: GameState, actorId: string): GameState {
  const s = cloneState(state);
  const player = getPlayer(s, actorId);
  s.endAnnouncedBy = actorId;
  s.log.push(
    logEntry(actorId, 'end_announced', `${player.name} anunció el fin de la partida`),
  );
  return s;
}

// ---------------------------------------------------------------------------
// Merger
// ---------------------------------------------------------------------------

export function applyMergerStart(
  state: GameState,
  tile: TileCode,
  chainIds: ChainId[],
  connectedIndependents: TileCode[],
  actorId: string,
): void {
  // Determine chain sizes (merging tile does NOT count)
  const sizesById = new Map<ChainId, number>();
  for (const id of chainIds) {
    sizesById.set(id, state.chains[id].tiles.length);
  }

  // Sort by size descending
  const sorted = [...chainIds].sort((a, b) => sizesById.get(b)! - sizesById.get(a)!);
  const maxSize = sizesById.get(sorted[0])!;
  const tiedForLargest = sorted.filter((id) => sizesById.get(id)! === maxSize);

  if (tiedForLargest.length > 1) {
    // Mergemaker chooses survivor
    state.turnPhase = 'awaiting_merger_survivor';
    state.pendingDecisions = [
      {
        playerId: actorId,
        decision: { type: 'merger_survivor', tiedChainIds: tiedForLargest, tile },
      },
    ];
    // Store extra info needed after survivor is chosen
    (state as GameState & { _mergerContext?: MergerContext })._mergerContext = {
      tile,
      allChainIds: sorted,
      connectedIndependents,
      mergemakerId: actorId,
    };
    return;
  }

  // Clear survivor, process merger
  const survivorId = sorted[0];
  const acquiredIds = sorted.slice(1);

  continueMerger(state, tile, survivorId, acquiredIds, connectedIndependents, actorId);
}

export type MergerContext = {
  tile: TileCode;
  allChainIds: ChainId[];
  connectedIndependents: TileCode[];
  mergemakerId: string;
};

export function applyChooseMergerSurvivor(
  state: GameState,
  survivorId: ChainId,
  actorId: string,
): GameState {
  const s = cloneState(state);
  const ctx = (s as GameState & { _mergerContext?: MergerContext })._mergerContext;
  if (!ctx) return s;

  const acquiredIds = ctx.allChainIds.filter((id) => id !== survivorId);
  // Sort acquired by size descending (largest processed first)
  acquiredIds.sort(
    (a, b) => s.chains[b].tiles.length - s.chains[a].tiles.length,
  );

  continueMerger(
    s,
    ctx.tile,
    survivorId,
    acquiredIds,
    ctx.connectedIndependents,
    ctx.mergemakerId,
  );

  delete (s as GameState & { _mergerContext?: MergerContext })._mergerContext;
  return s;
}

function continueMerger(
  state: GameState,
  tile: TileCode,
  survivorId: ChainId,
  acquiredIds: ChainId[],
  connectedIndependents: TileCode[],
  mergemakerId: string,
): void {
  const mergemaker = getPlayer(state, mergemakerId);

  for (const acquiredId of acquiredIds) {
    state.log.push(
      logEntry(
        mergemakerId,
        'merger_started',
        `${mergemaker.name} fusionó ${CHAIN_BY_ID[acquiredId].name} con ${CHAIN_BY_ID[survivorId].name}`,
      ),
    );
  }

  // Pay bonuses for each acquired chain (largest first, already sorted)
  for (const acquiredId of acquiredIds) {
    payStockholderBonuses(state, acquiredId);
  }

  // Build pending decisions queue for acquired stock resolution
  // For each acquired chain (largest first), each player in turn order from mergemaker
  const decisions: { playerId: string; decision: Decision }[] = [];
  for (const acquiredId of acquiredIds) {
    const pricePerShare = getBuySellPrice(
      CHAIN_BY_ID[acquiredId].tier,
      state.chains[acquiredId].tiles.length,
    );
    const orderedPlayers = playersFromSeat(state, currentPlayer(state).seat);
    for (const player of orderedPlayers) {
      if (player.stocks[acquiredId] > 0) {
        decisions.push({
          playerId: player.id,
          decision: {
            type: 'acquired_stock',
            chainId: acquiredId,
            survivorId,
            pricePerShare,
          },
        });
      }
    }
  }

  if (decisions.length > 0) {
    state.turnPhase = 'awaiting_acquired_stock';
    state.pendingDecisions = decisions;
    // Store merger transfer info for after all decisions resolve
    (state as GameState & { _pendingMergerTransfer?: PendingMergerTransfer })._pendingMergerTransfer = {
      tile,
      survivorId,
      acquiredIds,
      connectedIndependents,
    };
  } else {
    // No one holds stock in any acquired chain — transfer tiles immediately
    transferMergerTiles(state, tile, survivorId, acquiredIds, connectedIndependents);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: mergemakerId, decision: { type: 'buy_stocks' } }];
  }
}

export type PendingMergerTransfer = {
  tile: TileCode;
  survivorId: ChainId;
  acquiredIds: ChainId[];
  connectedIndependents: TileCode[];
};

// ---------------------------------------------------------------------------
// Resolve acquired stock
// ---------------------------------------------------------------------------

export function applyResolveAcquiredStock(
  state: GameState,
  keep: number,
  sell: number,
  trade: number,
  actorId: string,
): GameState {
  const s = cloneState(state);
  const pending = s.pendingDecisions[0];
  if (!pending || pending.decision.type !== 'acquired_stock') return s;

  const { chainId, survivorId, pricePerShare } = pending.decision;
  const player = getPlayer(s, actorId);

  // Sell
  if (sell > 0) {
    player.money += sell * pricePerShare;
    player.stocks[chainId] -= sell;
    s.chains[chainId].stocksRemaining += sell;
    s.log.push(
      logEntry(
        actorId,
        'stocks_sold',
        `${player.name} vendió ${sell} acción${sell === 1 ? '' : 'es'} de ${CHAIN_BY_ID[chainId].name} por $${(sell * pricePerShare).toLocaleString('es-AR')}`,
      ),
    );
  }

  // Trade: 2 acquired → 1 survivor
  if (trade > 0) {
    const received = trade / 2;
    player.stocks[chainId] -= trade;
    s.chains[chainId].stocksRemaining += trade;
    player.stocks[survivorId] += received;
    s.chains[survivorId].stocksRemaining -= received;
    s.log.push(
      logEntry(
        actorId,
        'stocks_traded',
        `${player.name} intercambió ${trade} de ${CHAIN_BY_ID[chainId].name} por ${received} de ${CHAIN_BY_ID[survivorId].name}`,
      ),
    );
  }

  // Keep
  if (keep > 0) {
    // Stocks stay in player's hand, nothing to change
    s.log.push(
      logEntry(
        actorId,
        'stocks_kept',
        `${player.name} conservó ${keep} acción${keep === 1 ? '' : 'es'} de ${CHAIN_BY_ID[chainId].name}`,
      ),
    );
  }

  // Remove this decision from queue
  s.pendingDecisions = s.pendingDecisions.slice(1);

  // If no more decisions, do the tile transfer
  if (s.pendingDecisions.length === 0) {
    const transfer = (s as GameState & { _pendingMergerTransfer?: PendingMergerTransfer })._pendingMergerTransfer;
    if (transfer) {
      transferMergerTiles(s, transfer.tile, transfer.survivorId, transfer.acquiredIds, transfer.connectedIndependents);
      delete (s as GameState & { _pendingMergerTransfer?: PendingMergerTransfer })._pendingMergerTransfer;
    }
    // Move to buy phase
    const cp = currentPlayer(s);
    s.turnPhase = 'awaiting_buy';
    s.pendingDecisions = [{ playerId: cp.id, decision: { type: 'buy_stocks' } }];
  }

  return s;
}

// ---------------------------------------------------------------------------
// Transfer merger tiles
// ---------------------------------------------------------------------------

function transferMergerTiles(
  state: GameState,
  tile: TileCode,
  survivorId: ChainId,
  acquiredIds: ChainId[],
  connectedIndependents: TileCode[],
): void {
  const survivor = state.chains[survivorId];

  // The merging tile joins the survivor
  state.board[tile] = { state: 'chain', chainId: survivorId, isHQ: false };
  if (!survivor.tiles.includes(tile)) {
    survivor.tiles.push(tile);
  }

  // Connected independents join the survivor
  for (const t of connectedIndependents) {
    state.board[t] = { state: 'chain', chainId: survivorId, isHQ: false };
    if (!survivor.tiles.includes(t)) {
      survivor.tiles.push(t);
    }
  }

  // All acquired chain tiles join the survivor
  for (const acquiredId of acquiredIds) {
    const acquired = state.chains[acquiredId];
    for (const t of acquired.tiles) {
      state.board[t] = { state: 'chain', chainId: survivorId, isHQ: t === survivor.hqTile };
      if (!survivor.tiles.includes(t)) {
        survivor.tiles.push(t);
      }
    }
    // Deactivate acquired chain
    acquired.active = false;
    acquired.hqTile = null;
    acquired.tiles = [];
    // stocksRemaining stays as-is (bank stock remains)
  }

  // Log new size
  state.log.push(
    logEntry(
      null,
      'chain_grew',
      `${CHAIN_BY_ID[survivorId].name} creció a ${survivor.tiles.length} ficha${survivor.tiles.length === 1 ? '' : 's'}`,
    ),
  );

  if (survivor.tiles.length >= 10) {
    state.log.push(
      logEntry(null, 'chain_safe', `${CHAIN_BY_ID[survivorId].name} es ahora una cadena segura`),
    );
  }
}

// ---------------------------------------------------------------------------
// Stockholder bonuses — §2.4a with generalized tie handling
// ---------------------------------------------------------------------------

export function payStockholderBonuses(
  state: GameState,
  acquiredChainId: ChainId,
): void {
  const chain = state.chains[acquiredChainId];
  const tier = CHAIN_BY_ID[acquiredChainId].tier;
  const bonuses = getStockholderBonus(tier, chain.tiles.length);

  // Gather stockholders (players with > 0 shares)
  const holders = state.players
    .filter((p) => p.stocks[acquiredChainId] > 0)
    .map((p) => ({ id: p.id, name: p.name, shares: p.stocks[acquiredChainId] }));

  if (holders.length === 0) return;

  // Single stockholder edge case: receives primary + tertiary
  if (holders.length === 1) {
    const player = getPlayer(state, holders[0].id);
    const payout = bonuses.primary + bonuses.tertiary;
    player.money += payout;
    state.log.push(
      logEntry(
        player.id,
        'single_stockholder',
        `${player.name} es el único accionista: recibe $${bonuses.primary.toLocaleString('es-AR')} (mayoritario) + $${bonuses.tertiary.toLocaleString('es-AR')} (terciario).`,
      ),
    );
    return;
  }

  // Sort by shares descending
  holders.sort((a, b) => b.shares - a.shares);

  // Group by share count to find tied groups
  const slotAmounts = [bonuses.primary, bonuses.secondary, bonuses.tertiary];
  let slotIdx = 0; // next slot to assign (0=primary, 1=secondary, 2=tertiary)

  let i = 0;
  while (i < holders.length && slotIdx <= 2) {
    // Find the group of players tied at this share count
    const groupShareCount = holders[i].shares;
    const group: typeof holders = [];
    while (i < holders.length && holders[i].shares === groupShareCount) {
      group.push(holders[i]);
      i++;
    }

    const N = group.length;
    // This group of N players consumes slots slotIdx through min(slotIdx + N - 1, 2)
    const firstSlot = slotIdx;
    const lastSlot = Math.min(slotIdx + N - 1, 2);
    const consumedCount = lastSlot - firstSlot + 1;

    // Sum the consumed slot amounts
    let sum = 0;
    for (let s = firstSlot; s <= lastSlot; s++) {
      sum += slotAmounts[s];
    }

    const perPlayer = roundUp100(sum / N);

    // Pay each player in the group
    for (const holder of group) {
      const player = getPlayer(state, holder.id);
      player.money += perPlayer;
    }

    // Log the result
    if (N === 1 && consumedCount === 1) {
      // Single player gets a single slot cleanly
      const roleNames = ['mayoritario', 'secundario', 'terciario'] as const;
      const player = getPlayer(state, group[0].id);
      state.log.push(
        logEntry(
          player.id,
          'bonus_paid',
          `${player.name} recibió $${perPlayer.toLocaleString('es-AR')} como accionista ${roleNames[firstSlot]}`,
        ),
      );
    } else {
      // Tie split
      const names = group.map((h) => h.name);
      const slotLabels = ['primer', 'segundo', 'tercer'] as const;
      state.log.push(
        logEntry(
          null,
          'tie_split',
          `Empate por el ${slotLabels[firstSlot]} lugar entre ${names.join(' y ')}. Bonificaciones combinadas $${sum.toLocaleString('es-AR')} / ${N} = $${perPlayer.toLocaleString('es-AR')} cada uno.`,
          { holders: group.map((h) => h.id), slotsConsumed: consumedCount, sum, divisor: N, perPlayer },
        ),
      );
    }

    // Advance slot pointer past consumed slots
    slotIdx = lastSlot + 1;
  }
}

// ---------------------------------------------------------------------------
// End-game
// ---------------------------------------------------------------------------

export function applyEndGame(state: GameState): GameState {
  const s = cloneState(state);
  s.log.push(logEntry(null, 'final_payouts', 'Pagando bonificaciones finales…'));

  // Pay bonuses for every active chain as if being acquired
  const activeChains = CHAIN_IDS.filter((id) => s.chains[id].active);
  for (const chainId of activeChains) {
    payStockholderBonuses(s, chainId);
  }

  // Sell all remaining stocks at current prices
  for (const player of s.players) {
    for (const chainId of CHAIN_IDS) {
      const count = player.stocks[chainId];
      if (count <= 0) continue;
      const chain = s.chains[chainId];
      if (!chain.active) continue; // inactive chain stock is worthless
      const price = getBuySellPrice(CHAIN_BY_ID[chainId].tier, chain.tiles.length);
      player.money += count * price;
      player.stocks[chainId] = 0;
      chain.stocksRemaining += count;

      s.log.push(
        logEntry(
          player.id,
          'stocks_sold',
          `${player.name} vendió ${count} acción${count === 1 ? '' : 'es'} de ${CHAIN_BY_ID[chainId].name} por $${(count * price).toLocaleString('es-AR')}`,
        ),
      );
    }
  }

  // Determine winner(s)
  const maxMoney = Math.max(...s.players.map((p) => p.money));
  const winners = s.players.filter((p) => p.money === maxMoney);

  if (winners.length === 1) {
    s.log.push(
      logEntry(
        winners[0].id,
        'winner',
        `${winners[0].name} ganó con $${maxMoney.toLocaleString('es-AR')}`,
      ),
    );
  } else {
    s.log.push(
      logEntry(
        null,
        'tie_winner',
        `Empate entre ${winners.map((w) => w.name).join(' y ')} con $${maxMoney.toLocaleString('es-AR')} cada uno`,
      ),
    );
  }

  s.log.push(logEntry(null, 'game_ended', 'La partida terminó'));
  s.phase = 'ended';
  s.turnPhase = 'ended';
  s.pendingDecisions = [];

  return s;
}

// ---------------------------------------------------------------------------
// End-game condition check
// ---------------------------------------------------------------------------

export function canAnnounceEnd(state: GameState): boolean {
  const activeChains = Object.values(state.chains).filter((c) => c.active);
  if (activeChains.length === 0) return false;
  const allSafe = activeChains.every((c) => c.tiles.length >= 10);
  const anyLarge = activeChains.some((c) => c.tiles.length >= 38);
  return allSafe || anyLarge;
}
