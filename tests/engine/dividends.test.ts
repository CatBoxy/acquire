import { describe, it, expect } from 'vitest';
import { calculateDividends } from '@/lib/engine/effects';
import { applyAction } from '@/lib/engine/reducer';
import { getBuySellPrice } from '@/lib/engine/prices';
import type { GameState, ChainId, Player } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, STOCKS_PER_CHAIN, CHAIN_BY_ID } from '@/lib/engine/constants';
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
    dividendsEnabled: true,
    onlineMode: false,
    tileMarketEnabled: false,
    market: [],
    ...overrides,
  };
}

function setupChain(state: GameState, chainId: ChainId, tileCount: number): void {
  const chainIdx = CHAIN_IDS.indexOf(chainId);
  const tiles = Array.from({ length: tileCount }, (_, i) => {
    const row = String.fromCharCode(65 + chainIdx);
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
// calculateDividends — per-share math
// ---------------------------------------------------------------------------

describe('calculateDividends', () => {
  it('Havanna (economica) size 5 → $25/share', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'havanna', 5);
    p(state, 'Juan').stocks.havanna = 4;
    state.chains.havanna.stocksRemaining = STOCKS_PER_CHAIN - 4;

    const div = calculateDividends(state, 'p_Juan');

    // Price = $500 → floor(500/20) = $25/share
    expect(div.breakdown).toHaveLength(1);
    expect(div.breakdown[0].amount).toBe(100); // 4 × $25
    expect(div.total).toBe(100);
  });

  it('Arcor (standard) size 10 → $40/share', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 10);
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 5;

    const div = calculateDividends(state, 'p_Sofi');

    // Standard size 10 → bucket 5 + offset 1 = row 6 → $800 → floor(800/20) = $40
    expect(div.breakdown[0].amount).toBe(200); // 5 × $40
    expect(div.total).toBe(200);
  });

  it('YPF (premium) size 38+ → $60/share', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Need 38+ tiles — generate from rows A-D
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
    for (const t of tiles) {
      state.board[t] = { state: 'chain', chainId: 'ypf', isHQ: t === tiles[0] };
    }

    p(state, 'Mati').stocks.ypf = 3;
    state.chains.ypf.stocksRemaining = STOCKS_PER_CHAIN - 3;

    const div = calculateDividends(state, 'p_Mati');

    // Premium size 38+ → bucket 8 + offset 2 = row 10 → $1200 → floor(1200/20) = $60
    expect(div.breakdown[0].amount).toBe(180); // 3 × $60
    expect(div.total).toBe(180);
  });

  it('returns zero for chains with size < 5', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', 4);
    p(state, 'Juan').stocks.arcor = 10;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 10;

    const div = calculateDividends(state, 'p_Juan');
    expect(div.total).toBe(0);
    expect(div.breakdown).toHaveLength(0);
  });

  it('returns zero for inactive chains', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    // havanna is inactive by default
    p(state, 'Juan').stocks.havanna = 10;
    state.chains.havanna.stocksRemaining = STOCKS_PER_CHAIN - 10;

    const div = calculateDividends(state, 'p_Juan');
    expect(div.total).toBe(0);
    expect(div.breakdown).toHaveLength(0);
  });

  it('returns zero when player owns 0 shares of qualifying chains', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', 10);
    // Juan has 0 quilmes shares

    const div = calculateDividends(state, 'p_Juan');
    expect(div.total).toBe(0);
    expect(div.breakdown).toHaveLength(0);
  });

  it('consolidates dividends from multiple qualifying chains', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'havanna', 5);   // economica size 5: $500 → $25/share
    setupChain(state, 'arcor', 10);    // standard size 10: $800 → $40/share

    p(state, 'Juan').stocks.havanna = 4;
    p(state, 'Juan').stocks.arcor = 3;
    state.chains.havanna.stocksRemaining = STOCKS_PER_CHAIN - 4;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 3;

    const div = calculateDividends(state, 'p_Juan');
    // 4 × $25 = $100 from Havanna + 3 × $40 = $120 from Arcor = $220 total
    expect(div.total).toBe(220);
    expect(div.breakdown).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// Integration: end_turn triggers dividends
// ---------------------------------------------------------------------------

describe('dividends in end_turn flow', () => {
  it('pays dividends to next player when dividendsEnabled', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: true,
    });
    setupChain(state, 'arcor', 10); // standard size 10: $800 → $40/share
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 5;

    // Set up Juan's turn ending → Sofi's turn starts
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];

    const sofiBefore = p(state, 'Sofi').money;
    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');
    expect(result.error).toBeUndefined();

    // Sofi should receive 5 × $40 = $200
    expect(p(result.state, 'Sofi').money).toBe(sofiBefore + 200);
    expect(result.state.currentSeat).toBe(1); // Sofi's seat
  });

  it('does NOT pay dividends when dividendsEnabled is false', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: false,
    });
    setupChain(state, 'arcor', 10);
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 5;

    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];

    const sofiBefore = p(state, 'Sofi').money;
    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');
    expect(result.error).toBeUndefined();

    // Sofi should NOT receive dividends
    expect(p(result.state, 'Sofi').money).toBe(sofiBefore);
  });

  it('triggers once per turn cycle, not multiple times', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: true,
    });
    setupChain(state, 'arcor', 10); // $40/share
    p(state, 'Sofi').stocks.arcor = 5;
    p(state, 'Mati').stocks.arcor = 3;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 8;

    // Juan's turn → end → Sofi gets dividends
    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];
    state.players[2].hand = ['H3', 'H4', 'H5', 'H6', 'H7', 'H8'];

    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');

    // Sofi gets 5 × $40 = $200, Mati does NOT get anything this turn
    expect(p(result.state, 'Sofi').money).toBe(STARTING_MONEY + 200);
    expect(p(result.state, 'Mati').money).toBe(STARTING_MONEY); // unchanged
  });

  it('suppresses log entry when total is $0', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: true,
    });
    setupChain(state, 'arcor', 3); // size < 5 → no dividends
    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 5;

    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];

    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');
    const divLog = result.state.log.find((l) => l.type === 'dividend_payment');
    expect(divLog).toBeUndefined();
  });

  it('dividend money is available before buy phase', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: true,
    });
    setupChain(state, 'quilmes', 10); // standard size 10: $800/share, $40/share dividend

    // Sofi has 10 shares → $400 dividend, but starts with $0 (spent everything)
    p(state, 'Sofi').money = 0;
    p(state, 'Sofi').stocks.quilmes = 10;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 10;

    state.turnPhase = 'awaiting_draw';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];

    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');

    // Sofi now has $400 from dividends (10 × $40)
    expect(p(result.state, 'Sofi').money).toBe(400);
    // She's in awaiting_place, so when she gets to buy phase she has the money
    expect(result.state.currentSeat).toBe(1);
  });

  it('does NOT trigger dividends on end-game path', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: true,
    });
    setupChain(state, 'arcor', 10);
    setupChain(state, 'quilmes', 10);

    p(state, 'Sofi').stocks.arcor = 5;
    state.chains.arcor.stocksRemaining = STOCKS_PER_CHAIN - 5;

    state.turnPhase = 'awaiting_draw';
    state.endAnnouncedBy = 'p_Juan';
    state.players[0].hand = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6'];
    state.players[1].hand = ['I7', 'I8', 'I9', 'I10', 'H1', 'H2'];

    const result = applyAction(state, { type: 'end_turn' }, 'p_Juan');

    // Game should end — no dividend log
    expect(result.state.phase).toBe('ended');
    const divLog = result.state.log.find((l) => l.type === 'dividend_payment');
    expect(divLog).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Lobby setting validation
// ---------------------------------------------------------------------------

describe('set_dividends_enabled action', () => {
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

    const result = applyAction(state, { type: 'set_dividends_enabled', enabled: true }, 'host');
    expect(result.error).toBeUndefined();
    expect(result.state.dividendsEnabled).toBe(true);
  });

  it('rejects from non-host', () => {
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

    const result = applyAction(state, { type: 'set_dividends_enabled', enabled: true }, 'other');
    expect(result.error).toBe('Solo el anfitrión puede cambiar esta opción');
  });

  it('rejects when game already started', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati'], {
      dividendsEnabled: false,
    });

    const result = applyAction(state, { type: 'set_dividends_enabled', enabled: true }, 'p_Juan');
    expect(result.error).toBe('Solo se puede cambiar en el lobby');
  });
});
