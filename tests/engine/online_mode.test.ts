import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import { pickRandomTile, applyDrawTile } from '@/lib/engine/effects';
import type { GameState, Player, ChainId } from '@/lib/engine/types';
import { CHAIN_IDS, HAND_SIZE, STARTING_MONEY, STOCKS_PER_CHAIN } from '@/lib/engine/constants';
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

/** Deterministic RNG that always returns 0, picking the first element. */
const firstRng = () => 0;
/** Deterministic RNG that always returns ~1, picking the last element. */
const lastRng = () => 0.9999;

// ---------------------------------------------------------------------------
// pickRandomTile
// ---------------------------------------------------------------------------

describe('pickRandomTile', () => {
  it('picks from the bag using the RNG', () => {
    const bag = ['A1', 'B2', 'C3', 'D4'];
    expect(pickRandomTile(bag, firstRng)).toBe('A1');
    expect(pickRandomTile(bag, lastRng)).toBe('D4');
  });

  it('injectable RNG produces deterministic output', () => {
    const bag = ['A1', 'B2', 'C3'];
    // rng returning 0.5 → index floor(0.5*3) = 1 → 'B2'
    expect(pickRandomTile(bag, () => 0.5)).toBe('B2');
  });
});

// ---------------------------------------------------------------------------
// draw_tile in online mode
// ---------------------------------------------------------------------------

describe('draw_tile in online mode', () => {
  it('random draw picks from bag and decrements bag size by 1', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2', 'C3'],
    });
    p(state, 'Juan').hand = ['D1', 'D2', 'D3', 'D4', 'D5'];

    const result = applyAction(state, { type: 'draw_tile' }, 'p_Juan');
    expect(result.error).toBeUndefined();
    // Bag should shrink by 1
    expect(result.state.bag.length).toBe(2);
    // Hand should grow by 1
    expect(p(result.state, 'Juan').hand.length).toBe(6);
  });

  it('multiple draws fill hand back to 6', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2', 'C3', 'D4', 'E5'],
    });
    p(state, 'Juan').hand = ['F1', 'F2', 'F3']; // needs 3 more

    let s = state;
    for (let i = 0; i < 3; i++) {
      const result = applyAction(s, { type: 'draw_tile' }, 'p_Juan');
      expect(result.error).toBeUndefined();
      s = result.state;
    }

    expect(p(s, 'Juan').hand.length).toBe(HAND_SIZE);
    expect(s.bag.length).toBe(2); // started 5, drew 3
  });

  it('empty bag returns error', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: [],
    });
    p(state, 'Juan').hand = ['F1', 'F2', 'F3'];

    const result = applyAction(state, { type: 'draw_tile' }, 'p_Juan');
    expect(result.error).toBe('No quedan fichas en la bolsa');
  });

  it('draw_tile with no tile param succeeds in online mode', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2'],
    });
    p(state, 'Juan').hand = ['C1', 'C2', 'C3', 'C4', 'C5'];

    const result = applyAction(state, { type: 'draw_tile' }, 'p_Juan');
    expect(result.error).toBeUndefined();
  });

  it('draw_tile with tile param fails in online mode', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2'],
    });
    p(state, 'Juan').hand = ['C1', 'C2', 'C3', 'C4', 'C5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'A1' }, 'p_Juan');
    expect(result.error).toBe('En modo online no se puede elegir la ficha');
  });

  it('draw_tile with no tile param fails in hybrid mode', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: false,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2'],
    });
    p(state, 'Juan').hand = ['C1', 'C2', 'C3', 'C4', 'C5'];

    const result = applyAction(state, { type: 'draw_tile' }, 'p_Juan');
    expect(result.error).toBe('Esa ficha no es válida');
  });
});

// ---------------------------------------------------------------------------
// applyDrawTile with injectable RNG
// ---------------------------------------------------------------------------

describe('applyDrawTile with injectable RNG', () => {
  it('uses injected RNG to pick deterministic tile', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      onlineMode: true,
      turnPhase: 'awaiting_draw',
      bag: ['A1', 'B2', 'C3'],
    });
    p(state, 'Juan').hand = ['D1', 'D2', 'D3', 'D4', 'D5'];

    // firstRng picks index 0 → 'A1'
    const result = applyDrawTile(state, undefined, 'p_Juan', firstRng);
    expect(p(result, 'Juan').hand).toContain('A1');
    expect(result.bag).not.toContain('A1');

    // lastRng picks last → 'C3'
    const result2 = applyDrawTile(state, undefined, 'p_Juan', lastRng);
    expect(p(result2, 'Juan').hand).toContain('C3');
    expect(result2.bag).not.toContain('C3');
  });
});

// ---------------------------------------------------------------------------
// Initial hand dealing — audit-driven
// ---------------------------------------------------------------------------

describe('initial hand dealing', () => {
  it('initGame deals 6 tiles per player in both modes', () => {
    // Online mode
    const lobbyOnline: GameState = {
      phase: 'lobby',
      hostId: 'host',
      players: [
        { id: 'host', name: 'Host', seat: 0, money: 0, stocks: emptyStocks(), hand: [], session: 's1', connected: true },
        { id: 'p2', name: 'Player2', seat: 1, money: 0, stocks: emptyStocks(), hand: [], session: 's2', connected: true },
        { id: 'p3', name: 'Player3', seat: 2, money: 0, stocks: emptyStocks(), hand: [], session: 's3', connected: true },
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
      onlineMode: true,
      tileMarketEnabled: false,
      market: [],
    };

    const resultOnline = applyAction(lobbyOnline, { type: 'start_game' }, 'host');
    expect(resultOnline.error).toBeUndefined();
    for (const player of resultOnline.state.players) {
      expect(player.hand.length).toBe(HAND_SIZE);
    }

    // Hybrid mode — same behavior
    const lobbyHybrid: GameState = { ...lobbyOnline, onlineMode: false };
    const resultHybrid = applyAction(lobbyHybrid, { type: 'start_game' }, 'host');
    expect(resultHybrid.error).toBeUndefined();
    for (const player of resultHybrid.state.players) {
      expect(player.hand.length).toBe(HAND_SIZE);
    }
  });
});

// ---------------------------------------------------------------------------
// set_online_mode lobby action
// ---------------------------------------------------------------------------

describe('set_online_mode action', () => {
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

    const result = applyAction(state, { type: 'set_online_mode', enabled: true }, 'host');
    expect(result.error).toBeUndefined();
    expect(result.state.onlineMode).toBe(true);
  });

  it('rejected during play (frozen after start)', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    const result = applyAction(state, { type: 'set_online_mode', enabled: true }, 'p_Juan');
    expect(result.error).toBe('Solo se puede cambiar en el lobby');
  });

  it('rejected from non-host', () => {
    const state: GameState = {
      phase: 'lobby',
      hostId: 'host',
      players: [
        { id: 'host', name: 'Host', seat: 0, money: 0, stocks: emptyStocks(), hand: [], session: 's1', connected: true },
        { id: 'other', name: 'Other', seat: 1, money: 0, stocks: emptyStocks(), hand: [], session: 's2', connected: true },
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

    const result = applyAction(state, { type: 'set_online_mode', enabled: true }, 'other');
    expect(result.error).toBe('Solo el anfitrión puede cambiar esta opción');
  });
});
