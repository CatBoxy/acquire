// lib/engine/types.ts
//
// Core type definitions for the Acquire game engine.
// Matches SPEC.md §4.2 and §4.3.

export type ChainId =
  | 'havanna'
  | 'despegar'
  | 'arcor'
  | 'aerolineas'
  | 'quilmes'
  | 'mercadolibre'
  | 'ypf';

export type Tier = 'economica' | 'standard' | 'premium';

/** Tile code: row letter (A-J) + column number (1-10), e.g. 'A1', 'F5', 'J10'. */
export type TileCode = string;

export type Player = {
  id: string;
  name: string;
  seat: number;
  money: number;
  stocks: Record<ChainId, number>;
  hand: TileCode[];
  session: string; // server-side only, never sent to other clients
  connected: boolean;
};

export type BoardCell =
  | { state: 'empty' }
  | { state: 'independent' }
  | { state: 'chain'; chainId: ChainId; isHQ: boolean };

export type Chain = {
  id: ChainId;
  active: boolean;
  hqTile: TileCode | null;
  tiles: TileCode[];
  stocksRemaining: number; // out of 24
};

export type TurnPhase =
  | 'awaiting_place'
  | 'awaiting_found_chain'
  | 'awaiting_merger_survivor'
  | 'resolving_merger'
  | 'awaiting_acquired_stock'
  | 'awaiting_buy'
  | 'awaiting_draw'
  | 'ended';

export type Decision =
  | { type: 'found_chain'; tile: TileCode; connectedTiles: TileCode[] }
  | { type: 'merger_survivor'; tiedChainIds: ChainId[]; tile: TileCode }
  | {
      type: 'acquired_stock';
      chainId: ChainId;
      survivorId: ChainId;
      pricePerShare: number;
    }
  | { type: 'buy_stocks' };

export type LogEntry = {
  ts: string;
  playerId: string | null;
  type: string;
  summary: string; // human-readable, Spanish
  data?: unknown;
};

export type GameState = {
  phase: 'lobby' | 'playing' | 'ended';
  hostId: string;
  players: Player[];
  currentSeat: number;
  turnPhase: TurnPhase;
  bag: TileCode[];
  board: Record<TileCode, BoardCell>;
  chains: Record<ChainId, Chain>;
  pendingDecisions: { playerId: string; decision: Decision }[];
  log: LogEntry[];
  endAnnouncedBy: string | null;
  /** When false, other players' stock holdings are hidden during the game. */
  publicStocks: boolean;
  /** When true, players collect dividends from active chains (size ≥5) at turn start. */
  dividendsEnabled: boolean;
  /** When true, the app deals tiles automatically (no physical bag needed). */
  onlineMode: boolean;
  /** When true, players pick tiles from a public face-up market instead of drawing blind. */
  tileMarketEnabled: boolean;
  /** Face-up tile market (up to TILE_MARKET_SIZE tiles visible to all players). */
  market: TileCode[];
  /** Pre-placement snapshot for same-turn revert. Null when no revert is available. */
  _snapshot?: GameState | null;
};

export type Action =
  | { type: 'join'; name: string }
  | { type: 'start_game' }
  | { type: 'set_public_stocks'; enabled: boolean }
  | { type: 'set_dividends_enabled'; enabled: boolean }
  | { type: 'set_online_mode'; enabled: boolean }
  | { type: 'set_tile_market_enabled'; enabled: boolean }
  | { type: 'place_tile'; tile: TileCode }
  | { type: 'choose_founding_chain'; chainId: ChainId }
  | { type: 'choose_merger_survivor'; chainId: ChainId }
  | { type: 'resolve_acquired_stock'; keep: number; sell: number; trade: number }
  | { type: 'buy_stocks'; purchases: { chainId: ChainId; count: number }[] }
  | { type: 'draw_tile'; tile?: TileCode }
  | { type: 'discard_unplayable'; tile: TileCode; replacement?: TileCode }
  | { type: 'announce_end' }
  | { type: 'end_turn' }
  | { type: 'revert_placement' };
