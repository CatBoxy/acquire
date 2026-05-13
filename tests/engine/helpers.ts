// tests/engine/helpers.ts
//
// Shared helpers for engine tests.

import type { GameState, ChainId, Player, Chain } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, STOCKS_PER_CHAIN } from '@/lib/engine/constants';

export function emptyChains(): Record<ChainId, Chain> {
  const chains: Partial<Record<ChainId, Chain>> = {};
  for (const id of CHAIN_IDS) {
    chains[id] = {
      id,
      active: false,
      hqTile: null,
      tiles: [],
      stocksRemaining: STOCKS_PER_CHAIN,
    };
  }
  return chains as Record<ChainId, Chain>;
}

export function emptyStocks(): Record<ChainId, number> {
  const stocks: Partial<Record<ChainId, number>> = {};
  for (const id of CHAIN_IDS) {
    stocks[id] = 0;
  }
  return stocks as Record<ChainId, number>;
}
