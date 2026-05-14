import { describe, it, expect, beforeEach } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import type { GameState, ChainId, Player } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, HAND_SIZE, STOCKS_PER_CHAIN } from '@/lib/engine/constants';
import { emptyChains, emptyStocks } from './helpers';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeLobbyState(hostId: string): GameState {
  return {
    phase: 'lobby',
    hostId,
    players: [],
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

function addPlayers(state: GameState, names: string[]): GameState {
  let s = state;
  for (const name of names) {
    const id = `player_${name}`;
    const result = applyAction(s, { type: 'join', name }, id);
    expect(result.error).toBeUndefined();
    s = result.state;
    // Set session (normally done by API layer)
    const player = s.players.find((p) => p.id === id)!;
    player.session = `session_${name}`;
  }
  return s;
}

function startGame(state: GameState, hostId: string): GameState {
  const result = applyAction(state, { type: 'start_game' }, hostId);
  expect(result.error).toBeUndefined();
  return result.state;
}

function currentPlayer(state: GameState): Player {
  return state.players.find((p) => p.seat === state.currentSeat)!;
}

/** Build a playing state with controlled board/bag for testing specific scenarios. */
function makePlayingState(
  playerNames: string[],
  overrides?: Partial<GameState>,
): GameState {
  const players: Player[] = playerNames.map((name, i) => ({
    id: `player_${name}`,
    name,
    seat: i,
    money: STARTING_MONEY,
    stocks: emptyStocks(),
    hand: [],
    session: `session_${name}`,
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

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('join', () => {
  it('adds a player to the lobby', () => {
    const state = makeLobbyState('host');
    const result = applyAction(state, { type: 'join', name: 'Juan' }, 'p1');
    expect(result.error).toBeUndefined();
    expect(result.state.players).toHaveLength(1);
    expect(result.state.players[0].name).toBe('Juan');
  });

  it('rejects duplicate names', () => {
    let state = makeLobbyState('host');
    state = applyAction(state, { type: 'join', name: 'Juan' }, 'p1').state;
    const result = applyAction(state, { type: 'join', name: 'Juan' }, 'p2');
    expect(result.error).toBe('Ese nombre ya está en uso en esta sala');
  });

  it('rejects more than 6 players', () => {
    let state = makeLobbyState('host');
    for (let i = 0; i < 6; i++) {
      state = applyAction(state, { type: 'join', name: `P${i}` }, `p${i}`).state;
    }
    const result = applyAction(state, { type: 'join', name: 'P6' }, 'p6');
    expect(result.error).toBe('La sala está completa');
  });

  it('rejects join after game started', () => {
    let state = makeLobbyState('player_A');
    state = addPlayers(state, ['A', 'B', 'C']);
    state = startGame(state, 'player_A');
    const result = applyAction(state, { type: 'join', name: 'Late' }, 'late');
    expect(result.error).toBe('La partida ya empezó');
  });
});

describe('start_game', () => {
  it('rejects non-host', () => {
    let state = makeLobbyState('player_A');
    state = addPlayers(state, ['A', 'B', 'C']);
    const result = applyAction(state, { type: 'start_game' }, 'player_B');
    expect(result.error).toBe('Solo el anfitrión puede iniciar la partida');
  });

  it('rejects with fewer than 3 players', () => {
    let state = makeLobbyState('player_A');
    state = addPlayers(state, ['A', 'B']);
    const result = applyAction(state, { type: 'start_game' }, 'player_A');
    expect(result.error).toBe('Se necesitan al menos 3 jugadores para empezar');
  });

  it('initializes the game correctly', () => {
    let state = makeLobbyState('player_A');
    state = addPlayers(state, ['A', 'B', 'C']);
    state = startGame(state, 'player_A');

    expect(state.phase).toBe('playing');
    // Each player has $6000
    for (const p of state.players) {
      expect(p.money).toBe(STARTING_MONEY);
    }
    // Each player has 6 tiles in hand
    for (const p of state.players) {
      expect(p.hand).toHaveLength(HAND_SIZE);
    }
    // 3 seeding tiles on board + 18 in hands = 21 tiles used; 79 in bag
    expect(state.bag).toHaveLength(100 - 3 - 18);
    // Seat 0 goes first
    expect(state.currentSeat).toBe(0);
    expect(state.turnPhase).toBe('awaiting_place');
  });
});

describe('place_tile — nothing effect', () => {
  it('places tile as independent when no adjacent tiles', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];
    state.bag = ['G1', 'H1'];

    const result = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A');
    expect(result.error).toBeUndefined();
    expect(result.state.board['E5']).toEqual({ state: 'independent' });
    expect(result.state.turnPhase).toBe('awaiting_buy');
    expect(result.state.players[0].hand).not.toContain('E5');
  });
});

describe('place_tile — found effect', () => {
  it('triggers founding decision when adjacent to independent', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.board['E4'] = { state: 'independent' };
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];

    const result = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A');
    expect(result.error).toBeUndefined();
    expect(result.state.turnPhase).toBe('awaiting_found_chain');
    expect(result.state.pendingDecisions[0].decision.type).toBe('found_chain');
  });
});

describe('choose_founding_chain', () => {
  it('founds a chain and gives founder bonus', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.board['E4'] = { state: 'independent' };
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];

    let s = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A').state;
    s = applyAction(s, { type: 'choose_founding_chain', chainId: 'arcor' }, 'player_A').state;

    expect(s.chains.arcor.active).toBe(true);
    expect(s.chains.arcor.tiles).toContain('E5');
    expect(s.chains.arcor.tiles).toContain('E4');
    expect(s.chains.arcor.stocksRemaining).toBe(STOCKS_PER_CHAIN - 1);
    expect(s.players[0].stocks.arcor).toBe(1);
    expect(s.turnPhase).toBe('awaiting_buy');
  });

  it('rejects already active chain', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.board['E4'] = { state: 'independent' };
    state.chains.arcor.active = true;
    state.chains.arcor.tiles = ['A1', 'A2'];
    state.board['A1'] = { state: 'chain', chainId: 'arcor', isHQ: true };
    state.board['A2'] = { state: 'chain', chainId: 'arcor', isHQ: false };
    state.players[0].hand = ['E5', 'B1', 'C1', 'D1', 'F1', 'G1'];

    const s = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A').state;
    const result = applyAction(s, { type: 'choose_founding_chain', chainId: 'arcor' }, 'player_A');
    expect(result.error).toBe('Esa cadena ya está activa');
  });
});

describe('place_tile — grow effect', () => {
  it('adds tile and independents to existing chain', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.chains.arcor.active = true;
    state.chains.arcor.tiles = ['E4'];
    state.chains.arcor.hqTile = 'E4';
    state.board['E4'] = { state: 'chain', chainId: 'arcor', isHQ: true };
    state.board['E6'] = { state: 'independent' }; // will be absorbed
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];

    const result = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A');
    expect(result.error).toBeUndefined();
    expect(result.state.chains.arcor.tiles).toContain('E5');
    expect(result.state.chains.arcor.tiles).toContain('E6');
    expect(result.state.board['E6'].state).toBe('chain');
    expect(result.state.turnPhase).toBe('awaiting_buy');
  });
});

describe('buy_stocks', () => {
  it('buys stocks and deducts money', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'player_A', decision: { type: 'buy_stocks' } }];
    state.chains.arcor.active = true;
    state.chains.arcor.tiles = ['A1', 'A2'];
    state.board['A1'] = { state: 'chain', chainId: 'arcor', isHQ: true };
    state.board['A2'] = { state: 'chain', chainId: 'arcor', isHQ: false };

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'arcor', count: 2 }] },
      'player_A',
    );
    expect(result.error).toBeUndefined();
    // arcor size 2 standard → row 1 (bucket 0 + offset 1) → $300
    expect(result.state.players[0].stocks.arcor).toBe(2);
    expect(result.state.players[0].money).toBe(STARTING_MONEY - 600);
    expect(result.state.chains.arcor.stocksRemaining).toBe(STOCKS_PER_CHAIN - 2);
    expect(result.state.turnPhase).toBe('awaiting_draw');
  });

  it('rejects buying more than 3', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'player_A', decision: { type: 'buy_stocks' } }];
    state.chains.arcor.active = true;
    state.chains.arcor.tiles = ['A1', 'A2'];

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'arcor', count: 4 }] },
      'player_A',
    );
    expect(result.error).toBe('Solo podés comprar hasta 3 acciones por turno');
  });

  it('allows buying 0 (skip)', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'player_A', decision: { type: 'buy_stocks' } }];

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [] },
      'player_A',
    );
    expect(result.error).toBeUndefined();
    expect(result.state.turnPhase).toBe('awaiting_draw');
  });
});

describe('draw_tile', () => {
  it('draws from bag into hand', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1', 'B1', 'C1', 'D1', 'F1'];
    state.bag = ['G5', 'H5', 'I5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'G5' }, 'player_A');
    expect(result.error).toBeUndefined();
    expect(result.state.players[0].hand).toContain('G5');
    expect(result.state.bag).not.toContain('G5');
  });

  it('rejects tile not in bag', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1'];
    state.bag = ['G5'];

    const result = applyAction(state, { type: 'draw_tile', tile: 'H5' }, 'player_A');
    expect(result.error).toBe('Esa ficha no está en la bolsa. Verificá.');
  });
});

describe('end_turn', () => {
  it('advances to next player', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.currentSeat = 0;
    // Give next player tiles so they have legal placements
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    const result = applyAction(state, { type: 'end_turn' }, 'player_A');
    expect(result.error).toBeUndefined();
    expect(result.state.currentSeat).toBe(1);
    expect(result.state.turnPhase).toBe('awaiting_place');
  });

  it('wraps around to seat 0 after last seat', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.currentSeat = 2;
    state.players[0].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    const result = applyAction(state, { type: 'end_turn' }, 'player_C');
    expect(result.error).toBeUndefined();
    expect(result.state.currentSeat).toBe(0);
  });
});

describe('full turn cycle', () => {
  it('place (nothing) → buy (skip) → draw → end turn', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.players[0].hand = ['E5', 'A1', 'B1', 'C1', 'D1', 'F1'];
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];
    state.bag = ['G5', 'H5', 'I5'];

    // Place
    let s = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_A').state;
    expect(s.turnPhase).toBe('awaiting_buy');

    // Buy (skip)
    s = applyAction(s, { type: 'buy_stocks', purchases: [] }, 'player_A').state;
    expect(s.turnPhase).toBe('awaiting_draw');

    // Draw
    s = applyAction(s, { type: 'draw_tile', tile: 'G5' }, 'player_A').state;
    expect(s.players[0].hand).toHaveLength(HAND_SIZE);

    // End turn
    s = applyAction(s, { type: 'end_turn' }, 'player_A').state;
    expect(s.currentSeat).toBe(1);
    expect(s.turnPhase).toBe('awaiting_place');
  });
});

describe('validation rejects wrong player', () => {
  it('rejects place_tile from non-current player', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.players[1].hand = ['E5'];
    const result = applyAction(state, { type: 'place_tile', tile: 'E5' }, 'player_B');
    expect(result.error).toBe('No es tu turno');
  });
});
