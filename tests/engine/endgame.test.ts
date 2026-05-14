import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import { canAnnounceEnd } from '@/lib/engine/effects';
import { getBuySellPrice, getStockholderBonus } from '@/lib/engine/prices';
import type { GameState, ChainId, Player } from '@/lib/engine/types';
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

function setupChain(state: GameState, chainId: ChainId, tileCount: number): void {
  const tiles = Array.from({ length: tileCount }, (_, i) => {
    // Generate unique tile codes using the chain index to avoid overlap
    const chainIdx = CHAIN_IDS.indexOf(chainId);
    const row = String.fromCharCode(65 + chainIdx); // A, B, C, ...
    return `${row}${i + 1}`;
  });
  const chain = state.chains[chainId];
  chain.active = true;
  chain.hqTile = tiles[0];
  chain.tiles = tiles;
  for (const t of tiles) {
    state.board[t] = { state: 'chain', chainId, isHQ: t === tiles[0] };
  }
}

function p(state: GameState, name: string): Player {
  return state.players.find((pl) => pl.id === `p_${name}`)!;
}

// ---------------------------------------------------------------------------
// canAnnounceEnd
// ---------------------------------------------------------------------------

describe('canAnnounceEnd', () => {
  it('returns false when no chains are active', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    expect(canAnnounceEnd(state)).toBe(false);
  });

  it('returns false when chains exist but conditions not met', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 5);
    setupChain(state, 'quilmes', 8);
    expect(canAnnounceEnd(state)).toBe(false);
  });

  it('returns true when all active chains are safe (size >= 10)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 12);
    expect(canAnnounceEnd(state)).toBe(true);
  });

  it('returns false when only one chain is safe and another is not', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 5);
    expect(canAnnounceEnd(state)).toBe(false);
  });

  it('returns true when any chain has 38+ tiles', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    // Need to generate 38 unique tiles for one chain. Use rows A-D.
    const tiles: string[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 1; c <= 10; c++) {
        tiles.push(`${String.fromCharCode(65 + r)}${c}`);
        if (tiles.length >= 38) break;
      }
      if (tiles.length >= 38) break;
    }
    const chain = state.chains.arcor;
    chain.active = true;
    chain.hqTile = tiles[0];
    chain.tiles = tiles;
    for (const t of tiles) {
      state.board[t] = { state: 'chain', chainId: 'arcor', isHQ: t === tiles[0] };
    }

    // Also have a small unsafe chain
    setupChain(state, 'quilmes', 3);

    expect(canAnnounceEnd(state)).toBe(true);
  });

  it('returns true at exactly size 38 (not 39)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    const tiles: string[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 1; c <= 10; c++) {
        tiles.push(`${String.fromCharCode(65 + r)}${c}`);
        if (tiles.length >= 38) break;
      }
      if (tiles.length >= 38) break;
    }
    const chain = state.chains.ypf;
    chain.active = true;
    chain.hqTile = tiles[0];
    chain.tiles = tiles;
    expect(canAnnounceEnd(state)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// announce_end action
// ---------------------------------------------------------------------------

describe('announce_end', () => {
  it('rejects when conditions not met', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 5);
    const result = applyAction(state, { type: 'announce_end' }, 'p_Juan');
    expect(result.error).toBe('Las condiciones de fin de partida no se cumplen');
  });

  it('sets endAnnouncedBy when conditions met', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 10);

    const result = applyAction(state, { type: 'announce_end' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    expect(result.state.endAnnouncedBy).toBe('p_Juan');
  });

  it('rejects from non-current player', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 10);

    const result = applyAction(state, { type: 'announce_end' }, 'p_Sofi');
    expect(result.error).toBe('No es tu turno');
  });
});

// ---------------------------------------------------------------------------
// End-game flow: announce → finish turn → game ends
// ---------------------------------------------------------------------------

describe('end-game payouts and winner', () => {
  it('pays final bonuses, sells stocks, determines winner', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Two safe chains
    setupChain(state, 'arcor', 10);   // standard, size 10 → bucket 5 + offset 1 = row 6
    setupChain(state, 'quilmes', 10); // standard, size 10 → same row 6

    // Row 6: buySell=$800, P=$8000, S=$5700, T=$4000

    // Give stocks
    p(state, 'Juan').stocks.arcor = 8;
    p(state, 'Sofi').stocks.arcor = 4;
    p(state, 'Mati').stocks.arcor = 2;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 14;

    p(state, 'Juan').stocks.quilmes = 3;
    p(state, 'Sofi').stocks.quilmes = 10;
    p(state, 'Mati').stocks.quilmes = 5;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 18;

    // Give player A a valid hand for end_turn, set turn phase to draw
    state.players[0].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
    state.players[1].hand = ['J7', 'J8', 'J9', 'J10', 'I1', 'I2'];
    state.turnPhase = 'awaiting_draw';

    // Announce end
    let s = applyAction(state, { type: 'announce_end' }, 'p_Juan').state;
    expect(s.endAnnouncedBy).toBe('p_Juan');

    // End turn triggers end-game
    s = applyAction(s, { type: 'end_turn' }, 'p_Juan').state;

    expect(s.phase).toBe('ended');
    expect(s.turnPhase).toBe('ended');

    // Calculate expected money:
    // Starting: $6000 each
    //
    // Arcor bonuses (row 6): Juan=primary $8000, Sofi=secondary $5700, Mati=tertiary $4000
    // Quilmes bonuses (row 6): Sofi=primary $8000, Mati=secondary $5700, Juan=tertiary $4000
    //
    // Stock sales at $800 each:
    //   Juan: 8 arcor ($6400) + 3 quilmes ($2400) = $8800
    //   Sofi: 4 arcor ($3200) + 10 quilmes ($8000) = $11200
    //   Mati: 2 arcor ($1600) + 5 quilmes ($4000) = $5600
    //
    // Totals:
    //   Juan: 6000 + 8000 + 4000 + 8800 = 26800
    //   Sofi: 6000 + 5700 + 8000 + 11200 = 30900
    //   Mati: 6000 + 4000 + 5700 + 5600 = 21300

    expect(p(s, 'Juan').money).toBe(26800);
    expect(p(s, 'Sofi').money).toBe(30900);
    expect(p(s, 'Mati').money).toBe(21300);

    // Winner is Sofi
    const winnerLog = s.log.find((l) => l.type === 'winner');
    expect(winnerLog).toBeDefined();
    expect(winnerLog!.summary).toContain('Sofi');

    // All stocks should be back in bank
    expect(p(s, 'Juan').stocks.arcor).toBe(0);
    expect(p(s, 'Sofi').stocks.quilmes).toBe(0);
  });

  it('handles tied winners', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 10);

    // Give equal stocks to Juan and Sofi
    p(state, 'Juan').stocks.arcor = 5;
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 10;

    p(state, 'Juan').stocks.quilmes = 5;
    p(state, 'Sofi').stocks.quilmes = 5;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 10;

    state.players[0].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
    state.players[1].hand = ['J7', 'J8', 'J9', 'J10', 'I1', 'I2'];
    state.turnPhase = 'awaiting_draw';

    let s = applyAction(state, { type: 'announce_end' }, 'p_Juan').state;
    s = applyAction(s, { type: 'end_turn' }, 'p_Juan').state;

    expect(s.phase).toBe('ended');
    expect(p(s, 'Juan').money).toBe(p(s, 'Sofi').money);

    const tieLog = s.log.find((l) => l.type === 'tie_winner');
    expect(tieLog).toBeDefined();
    expect(tieLog!.summary).toContain('Juan');
    expect(tieLog!.summary).toContain('Sofi');
  });

  it('inactive chain stock is worthless at end-game', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 10);

    // Juan holds stock in an inactive chain (havanna)
    p(state, 'Juan').stocks.havanna = 10;
    state.chains.havanna.stocksRemaining = STOCKS_PER_CHAIN - 10;
    // Havanna is NOT active — those stocks are worthless

    p(state, 'Juan').stocks.arcor = 5;
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 10;

    state.players[0].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
    state.players[1].hand = ['J7', 'J8', 'J9', 'J10', 'I1', 'I2'];
    state.turnPhase = 'awaiting_draw';

    let s = applyAction(state, { type: 'announce_end' }, 'p_Juan').state;
    s = applyAction(s, { type: 'end_turn' }, 'p_Juan').state;

    // Juan still has havanna stock (not sold, worthless)
    expect(p(s, 'Juan').stocks.havanna).toBe(10);
  });
});
