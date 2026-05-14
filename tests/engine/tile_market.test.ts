import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import { refillMarket } from '@/lib/engine/effects';
import type { GameState, Player, ChainId } from '@/lib/engine/types';
import { CHAIN_IDS, HAND_SIZE, STARTING_MONEY, STOCKS_PER_CHAIN, TILE_MARKET_SIZE } from '@/lib/engine/constants';
import { emptyChains, emptyStocks } from './helpers';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makePlayingState(
  playerNames: string[],
  overrides?: Partial<GameState>,
): GameState {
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
    ...overrides,
  };
}

function p(state: GameState, name: string): Player {
  return state.players.find((pl) => pl.id === `p_${name}`)!;
}

// ---------------------------------------------------------------------------
// refillMarket
// ---------------------------------------------------------------------------

describe('refillMarket', () => {
  it('fills market to TILE_MARKET_SIZE from bag', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      bag: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'],
      market: [],
    });
    refillMarket(state);
    expect(state.market.length).toBe(TILE_MARKET_SIZE);
    expect(state.bag.length).toBe(2); // 6 - 4
  });

  it('partially fills when bag has fewer tiles than needed', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      bag: ['A1', 'A2'],
      market: ['B1'],
    });
    refillMarket(state);
    // Market was 1, needs 3 more, bag has 2 → market = 3
    expect(state.market.length).toBe(3);
    expect(state.bag.length).toBe(0);
  });

  it('does nothing when market is already full', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      bag: ['A1', 'A2'],
      market: ['B1', 'B2', 'B3', 'B4'],
    });
    refillMarket(state);
    expect(state.market.length).toBe(TILE_MARKET_SIZE);
    expect(state.bag.length).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// initGame with market
// ---------------------------------------------------------------------------

describe('initGame with tile market', () => {
  it('populates market with 4 tiles when enabled', () => {
    const lobby: GameState = {
      phase: 'lobby',
      hostId: 'host',
      players: [
        { id: 'host', name: 'Host', seat: 0, money: 0, stocks: emptyStocks(), hand: [], session: 's1', connected: true },
        { id: 'p2', name: 'P2', seat: 1, money: 0, stocks: emptyStocks(), hand: [], session: 's2', connected: true },
        { id: 'p3', name: 'P3', seat: 2, money: 0, stocks: emptyStocks(), hand: [], session: 's3', connected: true },
      ],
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
      tileMarketEnabled: true,
      market: [],
    };

    const result = applyAction(lobby, { type: 'start_game' }, 'host');
    expect(result.error).toBeUndefined();
    expect(result.state.market.length).toBe(TILE_MARKET_SIZE);
    // 100 tiles - 3 seeding - 18 dealt (6×3) - 4 market = 75 in bag
    expect(result.state.bag.length).toBe(75);
  });

  it('market is empty when disabled', () => {
    const lobby: GameState = {
      phase: 'lobby',
      hostId: 'host',
      players: [
        { id: 'host', name: 'Host', seat: 0, money: 0, stocks: emptyStocks(), hand: [], session: 's1', connected: true },
        { id: 'p2', name: 'P2', seat: 1, money: 0, stocks: emptyStocks(), hand: [], session: 's2', connected: true },
        { id: 'p3', name: 'P3', seat: 2, money: 0, stocks: emptyStocks(), hand: [], session: 's3', connected: true },
      ],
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

    const result = applyAction(lobby, { type: 'start_game' }, 'host');
    expect(result.error).toBeUndefined();
    expect(result.state.market.length).toBe(0);
    // 100 tiles - 3 seeding - 18 dealt = 79 in bag
    expect(result.state.bag.length).toBe(79);
  });
});

// ---------------------------------------------------------------------------
// draw_tile with market
// ---------------------------------------------------------------------------

describe('draw_tile with tile market', () => {
  it('picking a market tile moves it to hand', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5', 'F6', 'G7'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'B2' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    expect(p(result.state, 'Juan').hand).toContain('B2');
    expect(result.state.market).not.toContain('B2');
  });

  it('bag refills market by 1 after each pick', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5', 'F6', 'G7'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'A1' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    // Market should still have 4 tiles (refilled from bag)
    expect(result.state.market.length).toBe(TILE_MARKET_SIZE);
    expect(result.state.market).toContain('E5'); // first bag tile moved to market
    expect(result.state.bag.length).toBe(2); // 3 - 1
  });

  it('market shrinks (no error) when bag is empty', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: [], // empty bag
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'C3' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    // Market shrinks to 3 since bag is empty
    expect(result.state.market.length).toBe(3);
    expect(result.state.market).not.toContain('C3');
  });

  it('picking a tile not in market is rejected', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'E5' }, 'p_Juan');
    expect(result.error).toBe('Esa ficha no está en el mercado');
  });

  it('draw_tile missing tile param in market mode is rejected', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile' }, 'p_Juan');
    expect(result.error).toBe('Elegí una ficha del mercado');
  });

  it('market data is present in state for all players (no redaction)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
    });
    // Market is visible to everyone via state
    expect(state.market).toEqual(['A1', 'B2', 'C3', 'D4']);
  });

  it('log entry uses tile_market_draw type', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5', 'F6'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'A1' }, 'p_Juan');
    const marketLog = result.state.log.find((l) => l.type === 'tile_market_draw');
    expect(marketLog).toBeDefined();
    expect(marketLog!.summary).toContain('A1');
    expect(marketLog!.summary).toContain('mercado');
  });
});

// ---------------------------------------------------------------------------
// Combined modes
// ---------------------------------------------------------------------------

describe('market + online mode combined', () => {
  it('market behavior wins when both enabled (player picks from market)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      onlineMode: true,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    // Should work: pick from market even though online mode is on
    const result = applyAction(state, { type: 'draw_tile', tile: 'A1' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    expect(p(result.state, 'Juan').hand).toContain('A1');
  });

  it('market behavior wins in hybrid mode too', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      tileMarketEnabled: true,
      onlineMode: false,
      market: ['A1', 'B2', 'C3', 'D4'],
      bag: ['E5'],
      turnPhase: 'awaiting_draw',
    });
    p(state, 'Juan').hand = ['H1', 'H2', 'H3', 'H4', 'H5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'A1' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    expect(p(result.state, 'Juan').hand).toContain('A1');
  });
});

// ---------------------------------------------------------------------------
// set_tile_market_enabled lobby action
// ---------------------------------------------------------------------------

describe('set_tile_market_enabled action', () => {
  it('host can toggle in lobby', () => {
    const state: GameState = {
      phase: 'lobby',
      hostId: 'host',
      players: [{ id: 'host', name: 'Host', seat: 0, money: 0, stocks: emptyStocks(), hand: [], session: 's', connected: true }],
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

    const result = applyAction(state, { type: 'set_tile_market_enabled', enabled: true }, 'host');
    expect(result.error).toBeUndefined();
    expect(result.state.tileMarketEnabled).toBe(true);
  });

  it('rejected during play (frozen after start)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    const result = applyAction(state, { type: 'set_tile_market_enabled', enabled: true }, 'p_Juan');
    expect(result.error).toBe('Solo se puede cambiar en el lobby');
  });
});
