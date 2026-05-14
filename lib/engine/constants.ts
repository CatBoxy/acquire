// lib/engine/constants.ts
//
// All hardcoded rule constants for the Avalon Hill 2015 edition.
// Where this file conflicts with a rulebook, this file wins (per SPEC.md §9).

import type { ChainId, Tier } from './types';

// --- Rule constants ---------------------------------------------------------

/** A chain becomes safe at this size. Safe chains cannot be acquired. */
export const SAFE_CHAIN_SIZE = 10;

/** The game can be ended when at least one chain reaches this size. */
export const END_GAME_CHAIN_SIZE = 38;

/** Each player starts with this much money. */
export const STARTING_MONEY = 6000;

/** Each player draws back up to this many tiles after their turn. */
export const HAND_SIZE = 6;

/** Total building tiles in the bag at game start (10×10 board). */
export const TILE_COUNT = 100;

/** Stock certificates per chain. */
export const STOCKS_PER_CHAIN = 24;

/** A player can buy at most this many stock cards in their buy phase. */
export const MAX_STOCK_PURCHASE_PER_TURN = 3;

/** Minimum chain size required to pay dividends (expansion rule). */
export const MIN_DIVIDEND_CHAIN_SIZE = 5;

/** Dividend divisor: per-share dividend = floor(buySellPrice / DIVIDEND_DIVISOR). */
export const DIVIDEND_DIVISOR = 20;

/** Number of face-up tiles in the public tile market (expansion rule). */
export const TILE_MARKET_SIZE = 4;

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;

/** Bill denominations dealt at game start. (Engine tracks money as an integer
 *  total; this is only used to show the breakdown in the lobby UI for color.) */
export const STARTING_DENOMINATIONS = [
  { value: 1000, count: 4 },
  { value: 500,  count: 3 },
  { value: 100,  count: 5 },
] as const;

// --- Board ------------------------------------------------------------------

export const BOARD_ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const BOARD_COLS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type Row = (typeof BOARD_ROWS)[number];
export type Col = (typeof BOARD_COLS)[number];

/** All 100 tile codes in row-major order: A1, A2, ..., A10, B1, ..., J10. */
export const ALL_TILES: readonly string[] = BOARD_ROWS.flatMap((r) =>
  BOARD_COLS.map((c) => `${r}${c}`),
);

// --- Chains -----------------------------------------------------------------

export type ChainDef = {
  id: ChainId;
  name: string;       // Display name (Spanish UI uses this verbatim)
  tier: Tier;
  color: string;      // Hex, matches physical piece color
  monogram: string;   // Short label for compact UI surfaces
};

export const CHAINS: readonly ChainDef[] = [
  { id: 'havanna',      name: 'Havanna',       tier: 'economica', color: '#7B4B2A', monogram: 'H'  },
  { id: 'despegar',     name: 'Despegar',      tier: 'economica', color: '#6E3FB5', monogram: 'D'  },
  { id: 'arcor',        name: 'Arcor',         tier: 'standard',  color: '#D22B2B', monogram: 'A'  },
  { id: 'aerolineas',   name: 'Aerolíneas',    tier: 'standard',  color: '#5BAFE0', monogram: 'AR' },
  { id: 'quilmes',      name: 'Quilmes',       tier: 'standard',  color: '#2E8B57', monogram: 'Q'  },
  { id: 'mercadolibre', name: 'Mercado Libre', tier: 'premium',   color: '#F2C811', monogram: 'ML' },
  { id: 'ypf',          name: 'YPF',           tier: 'premium',   color: '#1F3A93', monogram: 'YPF'},
] as const;

export const CHAIN_BY_ID: Record<ChainId, ChainDef> = Object.fromEntries(
  CHAINS.map((c) => [c.id, c]),
) as Record<ChainId, ChainDef>;

export const CHAIN_IDS: readonly ChainId[] = CHAINS.map((c) => c.id);
