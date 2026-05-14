import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import type { GameState, ChainId, Player } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, STOCKS_PER_CHAIN, CHAIN_BY_ID } from '@/lib/engine/constants';
import { emptyChains, emptyStocks } from './helpers';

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

// ---------------------------------------------------------------------------
// buy_stocks validation edge cases
// ---------------------------------------------------------------------------

describe('buy_stocks validation', () => {
  it('rejects buying from inactive chain', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'p_A', decision: { type: 'buy_stocks' } }];
    // arcor is inactive
    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'arcor', count: 1 }] },
      'p_A',
    );
    expect(result.error).toBe('Arcor no está activa');
  });

  it('rejects buying when chain has insufficient stock', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'p_A', decision: { type: 'buy_stocks' } }];
    setupChain(state, 'arcor', ['A1', 'A2']);
    state.chains.arcor.stocksRemaining = 1;

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'arcor', count: 2 }] },
      'p_A',
    );
    expect(result.error).toBe('Arcor no tiene acciones disponibles');
  });

  it('rejects when player cannot afford', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'p_A', decision: { type: 'buy_stocks' } }];
    setupChain(state, 'ypf', ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8',
      'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8',
      'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8',
      'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8',
      'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8']); // 40 tiles, premium → row 10 → $1200
    state.players[0].money = 2000; // can't afford 3 × $1200

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'ypf', count: 3 }] },
      'p_A',
    );
    expect(result.error).toBe('No te alcanza la plata');
  });

  it('rejects negative purchase count', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_buy';
    state.pendingDecisions = [{ playerId: 'p_A', decision: { type: 'buy_stocks' } }];
    setupChain(state, 'arcor', ['A1', 'A2']);

    const result = applyAction(
      state,
      { type: 'buy_stocks', purchases: [{ chainId: 'arcor', count: -1 }] },
      'p_A',
    );
    expect(result.error).toBe('Los valores no pueden ser negativos');
  });
});

// ---------------------------------------------------------------------------
// discard_unplayable validation
// ---------------------------------------------------------------------------

describe('discard_unplayable validation', () => {
  it('rejects when not in draw phase', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_place';
    state.players[0].hand = ['A1'];
    state.bag = ['B1'];

    const result = applyAction(
      state,
      { type: 'discard_unplayable', tile: 'A1', replacement: 'B1' },
      'p_A',
    );
    expect(result.error).toBe('No es tu turno');
  });

  it('rejects when tile not in hand', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1'];
    state.bag = ['B1'];

    const result = applyAction(
      state,
      { type: 'discard_unplayable', tile: 'C1', replacement: 'B1' },
      'p_A',
    );
    expect(result.error).toBe('No tenés esa ficha en la mano');
  });

  it('rejects invalid replacement tile', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1'];
    state.bag = ['B1'];

    const result = applyAction(
      state,
      { type: 'discard_unplayable', tile: 'A1', replacement: 'Z99' },
      'p_A',
    );
    expect(result.error).toBe('Esa ficha no es válida');
  });

  it('rejects replacement not in bag', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1'];
    state.bag = ['B1'];

    const result = applyAction(
      state,
      { type: 'discard_unplayable', tile: 'A1', replacement: 'C1' },
      'p_A',
    );
    expect(result.error).toBe('Esa ficha no está en la bolsa. Verificá.');
  });

  it('succeeds when valid', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6'];
    state.bag = ['G7', 'H8'];

    const result = applyAction(
      state,
      { type: 'discard_unplayable', tile: 'A1', replacement: 'G7' },
      'p_A',
    );
    expect(result.error).toBeUndefined();
    expect(result.state.players[0].hand).not.toContain('A1');
    expect(result.state.players[0].hand).toContain('G7');
    expect(result.state.bag).not.toContain('G7');
  });
});

// ---------------------------------------------------------------------------
// resolve_acquired_stock validation edge cases
// ---------------------------------------------------------------------------

describe('resolve_acquired_stock validation', () => {
  function makeStockResolutionState(): GameState {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_acquired_stock';
    state.players[0].stocks.quilmes = 6;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 6;
    state.chains.arcor.active = true;
    state.chains.arcor.tiles = ['A1', 'A2'];
    state.chains.arcor.stocksRemaining = 2; // only 2 arcor left in bank
    state.pendingDecisions = [{
      playerId: 'p_A',
      decision: {
        type: 'acquired_stock',
        chainId: 'quilmes',
        survivorId: 'arcor',
        pricePerShare: 300,
      },
    }];
    return state;
  }

  it('rejects negative values', () => {
    const state = makeStockResolutionState();
    const result = applyAction(
      state,
      { type: 'resolve_acquired_stock', keep: -1, sell: 7, trade: 0 },
      'p_A',
    );
    expect(result.error).toBe('Los valores no pueden ser negativos');
  });

  it('rejects mismatched total', () => {
    const state = makeStockResolutionState();
    const result = applyAction(
      state,
      { type: 'resolve_acquired_stock', keep: 1, sell: 1, trade: 0 },
      'p_A',
    );
    expect(result.error).toContain('no coincide con tus');
  });

  it('rejects when survivor lacks stock for trade', () => {
    const state = makeStockResolutionState();
    // Player has 6 quilmes, wants to trade all 6 → needs 3 arcor, but only 2 available
    const result = applyAction(
      state,
      { type: 'resolve_acquired_stock', keep: 0, sell: 0, trade: 6 },
      'p_A',
    );
    expect(result.error).toBe('Esa cadena no tiene acciones disponibles');
  });

  it('rejects wrong player', () => {
    const state = makeStockResolutionState();
    const result = applyAction(
      state,
      { type: 'resolve_acquired_stock', keep: 6, sell: 0, trade: 0 },
      'p_B',
    );
    expect(result.error).toBe('No es tu turno');
  });
});

// ---------------------------------------------------------------------------
// draw_tile validation
// ---------------------------------------------------------------------------

describe('draw_tile validation', () => {
  it('rejects invalid tile code', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_draw';
    const result = applyAction(state, { type: 'draw_tile', tile: 'ZZ' }, 'p_A');
    expect(result.error).toBe('Esa ficha no es válida');
  });
});

// ---------------------------------------------------------------------------
// place_tile validation
// ---------------------------------------------------------------------------

describe('place_tile validation', () => {
  it('rejects invalid tile code', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.players[0].hand = ['ZZ'];
    const result = applyAction(state, { type: 'place_tile', tile: 'ZZ' }, 'p_A');
    expect(result.error).toBe('Esa ficha no es válida');
  });

  it('rejects tile not in hand', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.players[0].hand = ['A1'];
    const result = applyAction(state, { type: 'place_tile', tile: 'B1' }, 'p_A');
    expect(result.error).toBe('No tenés esa ficha en la mano');
  });

  it('rejects tile that would merge safe chains', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    // Two safe chains
    const arcorTiles = Array.from({ length: 10 }, (_, i) => `A${i + 1}`);
    const quilmesTiles = Array.from({ length: 10 }, (_, i) => `C${i + 1}`);
    setupChain(state, 'arcor', arcorTiles);
    setupChain(state, 'quilmes', quilmesTiles);
    state.players[0].hand = ['B1'];

    const result = applyAction(state, { type: 'place_tile', tile: 'B1' }, 'p_A');
    expect(result.error).toBe('Esa jugada fusionaría dos cadenas seguras. Imposible.');
  });
});

// ---------------------------------------------------------------------------
// choose_founding_chain validation
// ---------------------------------------------------------------------------

describe('choose_founding_chain validation', () => {
  it('rejects wrong player', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_found_chain';
    state.pendingDecisions = [{
      playerId: 'p_A',
      decision: { type: 'found_chain', tile: 'E5', connectedTiles: ['E4'] },
    }];
    const result = applyAction(
      state,
      { type: 'choose_founding_chain', chainId: 'arcor' },
      'p_B',
    );
    expect(result.error).toBe('No es tu turno');
  });
});

// ---------------------------------------------------------------------------
// choose_merger_survivor validation
// ---------------------------------------------------------------------------

describe('choose_merger_survivor validation', () => {
  it('rejects chain not in tied list', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_merger_survivor';
    state.pendingDecisions = [{
      playerId: 'p_A',
      decision: { type: 'merger_survivor', tiedChainIds: ['arcor', 'quilmes'], tile: 'B1' },
    }];
    const result = applyAction(
      state,
      { type: 'choose_merger_survivor', chainId: 'ypf' },
      'p_A',
    );
    expect(result.error).toBe('Esa cadena no es una opción válida');
  });
});

// ---------------------------------------------------------------------------
// end_turn validation
// ---------------------------------------------------------------------------

describe('end_turn validation', () => {
  it('rejects when not in draw phase', () => {
    const state = makePlayingState(['A', 'B', 'C']);
    state.turnPhase = 'awaiting_place';
    const result = applyAction(state, { type: 'end_turn' }, 'p_A');
    expect(result.error).toBe('No es tu turno');
  });
});

// ---------------------------------------------------------------------------
// join validation edge cases
// ---------------------------------------------------------------------------

describe('join validation', () => {
  it('rejects empty name', () => {
    const state: GameState = {
      phase: 'lobby', hostId: 'host', players: [], currentSeat: 0,
      turnPhase: 'awaiting_place', bag: [], board: {}, chains: emptyChains(),
      pendingDecisions: [], log: [], endAnnouncedBy: null, publicStocks: true, dividendsEnabled: false, onlineMode: false, tileMarketEnabled: false, market: [],
    };
    const result = applyAction(state, { type: 'join', name: '' }, 'p1');
    expect(result.error).toBe('Ingresá tu nombre');
  });

  it('rejects whitespace-only name', () => {
    const state: GameState = {
      phase: 'lobby', hostId: 'host', players: [], currentSeat: 0,
      turnPhase: 'awaiting_place', bag: [], board: {}, chains: emptyChains(),
      pendingDecisions: [], log: [], endAnnouncedBy: null, publicStocks: true, dividendsEnabled: false, onlineMode: false, tileMarketEnabled: false, market: [],
    };
    const result = applyAction(state, { type: 'join', name: '   ' }, 'p1');
    expect(result.error).toBe('Ingresá tu nombre');
  });
});
