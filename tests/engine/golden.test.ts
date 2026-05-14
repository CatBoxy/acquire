// tests/engine/golden.test.ts
//
// "Golden" scenario tests reproducing rulebook-style worked examples.
// Each scenario builds a precise board state, then runs through the
// merger flow verifying exact bonus payouts and final money.

import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import { payStockholderBonuses, roundUp100 } from '@/lib/engine/effects';
import { getStockholderBonus, getBuySellPrice } from '@/lib/engine/prices';
import type { GameState, ChainId, Player, BoardCell } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, STOCKS_PER_CHAIN, CHAIN_BY_ID } from '@/lib/engine/constants';
import { emptyChains, emptyStocks } from './helpers';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePlayingState(playerNames: string[]): GameState {
  const players: Player[] = playerNames.map((name, i) => ({
    id: `p_${name}`,
    name,
    seat: i,
    money: STARTING_MONEY,
    stocks: emptyStocks(),
    hand: [],
    session: `s_${name}`,
    connected: true,
  }));

  return {
    phase: 'playing',
    hostId: players[0].id,
    players,
    currentSeat: 0,
    turnPhase: 'awaiting_place',
    bag: [],
    board: {},
    chains: emptyChains(),
    pendingDecisions: [],
    log: [],
    endAnnouncedBy: null,
    publicStocks: true,
    dividendsEnabled: false,
    onlineMode: false,
    tileMarketEnabled: false,
    market: [],
  };
}

function setupChain(state: GameState, chainId: ChainId, tiles: string[]): void {
  const chain = state.chains[chainId];
  chain.active = true;
  chain.hqTile = tiles[0];
  chain.tiles = [...tiles];
  for (const t of tiles) {
    state.board[t] = { state: 'chain', chainId, isHQ: t === tiles[0] };
  }
}

function p(state: GameState, name: string): Player {
  return state.players.find((pl) => pl.id === `p_${name}`)!;
}

// ---------------------------------------------------------------------------
// Scenario 1: Classic 2-chain merger with distinct stockholders
//
// Arcor (standard, 5 tiles) is acquired by Quilmes (standard, 8 tiles).
// Arcor at size 5 → bucket 3 + offset 1 = row 4
//   P=$6000, S=$4200, T=$3000, buySell=$600
//
// Juan: 8 shares (primary)
// Sofi: 4 shares (secondary)
// Mati: 2 shares (tertiary)
// ---------------------------------------------------------------------------

describe('Scenario 1: distinct primary/secondary/tertiary', () => {
  it('pays correct bonuses and handles stock resolution', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Quilmes: 8 tiles in row A
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']);
    // Arcor: 5 tiles in row C
    setupChain(state, 'arcor', ['C1', 'C2', 'C3', 'C4', 'C5']);

    // Give stocks
    p(state, 'Juan').stocks.arcor = 8;
    p(state, 'Sofi').stocks.arcor = 4;
    p(state, 'Mati').stocks.arcor = 2;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 14;

    // Juan places B1 (adjacent to A1=quilmes and C1=arcor → merger)
    state.players[0].hand = ['B1', 'D2', 'D3', 'D4', 'D5', 'D6'];
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    let s = applyAction(state, { type: 'place_tile', tile: 'B1' }, 'p_Juan').state;

    // Quilmes (8 tiles) > Arcor (5 tiles) → quilmes survives, arcor acquired
    // Bonuses already paid by now
    expect(s.turnPhase).toBe('awaiting_acquired_stock');

    // Verify bonuses: arcor size 5, standard → row 4
    // Juan (primary): +$6000, Sofi (secondary): +$4200, Mati (tertiary): +$3000
    expect(p(s, 'Juan').money).toBe(STARTING_MONEY + 6000);
    expect(p(s, 'Sofi').money).toBe(STARTING_MONEY + 4200);
    expect(p(s, 'Mati').money).toBe(STARTING_MONEY + 3000);

    // Juan sells all 8 at $600 each
    s = applyAction(s, { type: 'resolve_acquired_stock', keep: 0, sell: 8, trade: 0 }, 'p_Juan').state;
    expect(p(s, 'Juan').money).toBe(STARTING_MONEY + 6000 + 8 * 600);

    // Sofi trades 4 for 2 quilmes
    s = applyAction(s, { type: 'resolve_acquired_stock', keep: 0, sell: 0, trade: 4 }, 'p_Sofi').state;
    expect(p(s, 'Sofi').stocks.quilmes).toBe(2);
    expect(p(s, 'Sofi').stocks.arcor).toBe(0);

    // Mati keeps 2
    s = applyAction(s, { type: 'resolve_acquired_stock', keep: 2, sell: 0, trade: 0 }, 'p_Mati').state;
    expect(p(s, 'Mati').stocks.arcor).toBe(2);

    // Now in buy phase
    expect(s.turnPhase).toBe('awaiting_buy');

    // Arcor should be deactivated
    expect(s.chains.arcor.active).toBe(false);
    // Quilmes should have absorbed all tiles
    expect(s.chains.quilmes.tiles.length).toBeGreaterThanOrEqual(8 + 5 + 1); // original + arcor + merging tile
  });
});

// ---------------------------------------------------------------------------
// Scenario 2: 2-way tie for primary, next gets tertiary
//
// Havanna (economica, 6 tiles) → bucket 4 + offset 0 = row 4
//   P=$6000, S=$4200, T=$3000
//
// Juan: 7 shares, Sofi: 7 shares (tied primary)
// Mati: 3 shares (tertiary)
// Expected: Juan & Sofi each get (6000+4200)/2 = 5100, Mati gets 3000
// ---------------------------------------------------------------------------

describe('Scenario 2: 2-way primary tie', () => {
  it('splits P+S between tied players, 3rd gets T', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'havanna', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);

    p(state, 'Juan').stocks.havanna = 7;
    p(state, 'Sofi').stocks.havanna = 7;
    p(state, 'Mati').stocks.havanna = 3;

    payStockholderBonuses(state, 'havanna');

    expect(p(state, 'Juan').money).toBe(STARTING_MONEY + 5100);
    expect(p(state, 'Sofi').money).toBe(STARTING_MONEY + 5100);
    expect(p(state, 'Mati').money).toBe(STARTING_MONEY + 3000);
  });
});

// ---------------------------------------------------------------------------
// Scenario 3: 3-way primary tie
//
// Despegar (economica, 3 tiles) → bucket 1 + offset 0 = row 1
//   P=$3000, S=$2200, T=$1500
// Total = 6700, /3 = 2233.33 → roundUp100 = $2300
// ---------------------------------------------------------------------------

describe('Scenario 3: 3-way primary tie', () => {
  it('splits P+S+T among 3 tied players', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'despegar', ['A1', 'A2', 'A3']);

    p(state, 'Juan').stocks.despegar = 4;
    p(state, 'Sofi').stocks.despegar = 4;
    p(state, 'Mati').stocks.despegar = 4;

    payStockholderBonuses(state, 'despegar');

    const expected = roundUp100((3000 + 2200 + 1500) / 3); // 2233.33 → 2300
    expect(expected).toBe(2300);
    expect(p(state, 'Juan').money).toBe(STARTING_MONEY + 2300);
    expect(p(state, 'Sofi').money).toBe(STARTING_MONEY + 2300);
    expect(p(state, 'Mati').money).toBe(STARTING_MONEY + 2300);
  });
});

// ---------------------------------------------------------------------------
// Scenario 4: 4-way primary tie
//
// YPF (premium, 5 tiles) → bucket 3 + offset 2 = row 5
//   P=$7000, S=$5000, T=$3500
// Total = 15500, /4 = 3875 → roundUp100 = $3900
// ---------------------------------------------------------------------------

describe('Scenario 4: 4-way primary tie', () => {
  it('splits P+S+T among 4 tied players', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'ypf', ['A1', 'A2', 'A3', 'A4', 'A5']);

    p(state, 'Juan').stocks.ypf = 3;
    p(state, 'Sofi').stocks.ypf = 3;
    p(state, 'Mati').stocks.ypf = 3;
    p(state, 'Ana').stocks.ypf = 3;

    payStockholderBonuses(state, 'ypf');

    const expected = roundUp100((7000 + 5000 + 3500) / 4); // 3875 → 3900
    expect(expected).toBe(3900);
    for (const name of ['Juan', 'Sofi', 'Mati', 'Ana']) {
      expect(p(state, name).money).toBe(STARTING_MONEY + 3900);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 5: 2-way secondary tie
//
// Mercado Libre (premium, 4 tiles) → bucket 2 + offset 2 = row 4
//   P=$6000, S=$4200, T=$3000
// Primary (Juan, 10 shares): $6000
// Tied secondary (Sofi 5, Mati 5): (4200+3000)/2 = 3600
// ---------------------------------------------------------------------------

describe('Scenario 5: 2-way secondary tie', () => {
  it('primary gets full, tied secondary splits S+T', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'mercadolibre', ['A1', 'A2', 'A3', 'A4']);

    p(state, 'Juan').stocks.mercadolibre = 10;
    p(state, 'Sofi').stocks.mercadolibre = 5;
    p(state, 'Mati').stocks.mercadolibre = 5;

    payStockholderBonuses(state, 'mercadolibre');

    expect(p(state, 'Juan').money).toBe(STARTING_MONEY + 6000);
    expect(p(state, 'Sofi').money).toBe(STARTING_MONEY + 3600);
    expect(p(state, 'Mati').money).toBe(STARTING_MONEY + 3600);
  });
});

// ---------------------------------------------------------------------------
// Scenario 6: 3-way secondary tie
//
// Same chain setup as Scenario 5 (Mercado Libre premium, 4 tiles, row 4)
//   P=$6000, S=$4200, T=$3000
// Primary (Juan, 10 shares): $6000
// Tied secondary (Sofi 5, Mati 5, Ana 5): (4200+3000)/3 = 2400
// ---------------------------------------------------------------------------

describe('Scenario 6: 3-way secondary tie', () => {
  it('splits S+T among 3 tied secondary players', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'mercadolibre', ['A1', 'A2', 'A3', 'A4']);

    p(state, 'Juan').stocks.mercadolibre = 10;
    p(state, 'Sofi').stocks.mercadolibre = 5;
    p(state, 'Mati').stocks.mercadolibre = 5;
    p(state, 'Ana').stocks.mercadolibre = 5;

    payStockholderBonuses(state, 'mercadolibre');

    expect(p(state, 'Juan').money).toBe(STARTING_MONEY + 6000);
    const each = roundUp100((4200 + 3000) / 3); // 2400
    expect(each).toBe(2400);
    for (const name of ['Sofi', 'Mati', 'Ana']) {
      expect(p(state, name).money).toBe(STARTING_MONEY + each);
    }
  });
});

// ---------------------------------------------------------------------------
// Scenario 7: Multi-chain merger (3 chains, largest survives)
//
// Quilmes (standard, 8 tiles), Arcor (standard, 5 tiles), Havanna (econ, 3 tiles)
// Juan places a tile adjacent to all three → merger.
// Quilmes survives. Arcor acquired first (larger), then Havanna.
// ---------------------------------------------------------------------------

describe('Scenario 7: 3-chain merger', () => {
  it('processes acquired chains largest-first', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Quilmes: row A (8 tiles)
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']);
    // Arcor: row C (5 tiles)
    setupChain(state, 'arcor', ['C1', 'C2', 'C3', 'C4', 'C5']);
    // Havanna: row E (3 tiles)
    setupChain(state, 'havanna', ['E1', 'E2', 'E3']);

    // Connect them via B1-D1 column. B1→adjacent to A1(quilmes) & C1(arcor).
    // But we need all three connected by one tile. Use a column approach:
    // Actually we need one tile adjacent to all three chains. That's impossible
    // on a standard grid. Instead, let's arrange them so one tile bridges two
    // and another tile connects the third through adjacency.
    //
    // Alternative: arrange chains closer together.
    // Quilmes: A1, A2, A3
    // Arcor:   C1, C2
    // Havanna: B3, B4
    // Place B1 → adjacent to A1 (quilmes) and C1 (arcor). Wait, B1 is adjacent to B2,
    // not B3. Let me rethink.
    //
    // Let's use a simpler layout:
    // Quilmes: A1, A2, A3, A4, A5 (row A, 5 tiles)
    // Arcor:   C1, C2, C3 (row C, 3 tiles)
    // Havanna: B2, B3 (row B but not touching B1)
    // Place B1 → adjacent to A1 (quilmes) and C1 (arcor) — only 2 chains.
    //
    // For a true 3-chain merger we need:
    // Quilmes on A2, Arcor on C2, Havanna on B1 or B3.
    // Place B2 → adjacent to A2(quilmes), C2(arcor), B1(havanna), B3(havanna).

    // Reset and rebuild
    state.board = {};
    state.chains.quilmes.tiles = [];
    state.chains.arcor.tiles = [];
    state.chains.havanna.tiles = [];

    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8']);
    setupChain(state, 'arcor', ['C1', 'C2', 'C3', 'C4', 'C5']);
    setupChain(state, 'havanna', ['B3', 'B4', 'B5']);
    // B2 is adjacent to A2(quilmes), C2(arcor), B3(havanna) → 3-chain merger!

    // Give Juan some stocks
    p(state, 'Juan').stocks.arcor = 3;
    p(state, 'Sofi').stocks.havanna = 2;
    state.chains.arcor.stocksRemaining -= 3;
    state.chains.havanna.stocksRemaining -= 2;

    state.players[0].hand = ['B2', 'D2', 'D3', 'D4', 'D5', 'D6'];
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    let s = applyAction(state, { type: 'place_tile', tile: 'B2' }, 'p_Juan').state;

    // Quilmes (8) > Arcor (5) > Havanna (3), quilmes survives
    // Arcor processed first, then Havanna
    // Should be awaiting_acquired_stock
    expect(s.turnPhase).toBe('awaiting_acquired_stock');

    // Resolve all pending decisions
    while (s.pendingDecisions.length > 0 && s.pendingDecisions[0].decision.type === 'acquired_stock') {
      const dec = s.pendingDecisions[0];
      const player = s.players.find((pl) => pl.id === dec.playerId)!;
      const chainId = (dec.decision as { chainId: ChainId }).chainId;
      const held = player.stocks[chainId];
      // Sell everything
      s = applyAction(
        s,
        { type: 'resolve_acquired_stock', keep: 0, sell: held, trade: 0 },
        dec.playerId,
      ).state;
    }

    expect(s.turnPhase).toBe('awaiting_buy');
    expect(s.chains.arcor.active).toBe(false);
    expect(s.chains.havanna.active).toBe(false);
    expect(s.chains.quilmes.active).toBe(true);
    // All tiles should now belong to quilmes
    expect(s.chains.quilmes.tiles).toContain('C1'); // from arcor
    expect(s.chains.quilmes.tiles).toContain('B3'); // from havanna
    expect(s.chains.quilmes.tiles).toContain('B2'); // the merging tile
  });
});

// ---------------------------------------------------------------------------
// Scenario 8: Founder bonus with empty bank — §2.7
// ---------------------------------------------------------------------------

describe('Scenario 8: founder bonus with empty bank', () => {
  it('gives cash instead of stock when chain has 0 remaining', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    state.board['E4'] = { state: 'independent' };
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];

    // Deplete arcor stock
    state.chains.arcor.stocksRemaining = 0;

    let s = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'p_Juan').state;
    expect(s.turnPhase).toBe('awaiting_found_chain');

    s = applyAction(s, { type: 'choose_founding_chain', chainId: 'arcor' }, 'p_Juan').state;

    // Arcor has 2 tiles (E4+E5), standard → bucket 0 + offset 1 = row 1 → $300
    expect(p(s, 'Juan').stocks.arcor).toBe(0); // no stock given
    expect(p(s, 'Juan').money).toBe(STARTING_MONEY + 300); // cash instead
    expect(s.chains.arcor.stocksRemaining).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Scenario 9: verify rounding with non-clean division
//
// Use a case where the division doesn't land on $100.
// Aerolineas (standard, 2 tiles) → bucket 0 + offset 1 = row 1
//   P=$3000, S=$2200, T=$1500
// 2-way primary tie: (3000+2200)/2 = 2600 — clean, no rounding.
//
// Let's find a case that requires rounding:
// Despegar (economica, 3 tiles) → row 1: P=$3000, S=$2200, T=$1500
// 3-way primary: (3000+2200+1500)/3 = 6700/3 = 2233.33 → 2300
// (Already tested in scenario 3)
//
// 4-way primary on despegar: 6700/4 = 1675 → 1700
// ---------------------------------------------------------------------------

describe('Scenario 9: rounding verification', () => {
  it('4-way primary on economica chain rounds up correctly', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'despegar', ['A1', 'A2', 'A3']);

    p(state, 'Juan').stocks.despegar = 3;
    p(state, 'Sofi').stocks.despegar = 3;
    p(state, 'Mati').stocks.despegar = 3;
    p(state, 'Ana').stocks.despegar = 3;

    payStockholderBonuses(state, 'despegar');

    // (3000+2200+1500)/4 = 1675 → 1700
    const expected = roundUp100(6700 / 4);
    expect(expected).toBe(1700);
    for (const name of ['Juan', 'Sofi', 'Mati', 'Ana']) {
      expect(p(state, name).money).toBe(STARTING_MONEY + 1700);
    }
  });
});
