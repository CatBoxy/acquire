import { describe, it, expect } from 'vitest';
import { applyAction } from '@/lib/engine/reducer';
import { payStockholderBonuses, cloneState, roundUp100 } from '@/lib/engine/effects';
import type { GameState, ChainId, Player, BoardCell } from '@/lib/engine/types';
import { CHAIN_IDS, STARTING_MONEY, STOCKS_PER_CHAIN, CHAIN_BY_ID } from '@/lib/engine/constants';
import { emptyChains, emptyStocks } from './helpers';
import { getStockholderBonus, getBuySellPrice } from '@/lib/engine/prices';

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

function setupChain(
  state: GameState,
  chainId: ChainId,
  tiles: string[],
): void {
  const chain = state.chains[chainId];
  chain.active = true;
  chain.hqTile = tiles[0];
  chain.tiles = [...tiles];
  for (const t of tiles) {
    state.board[t] = { state: 'chain', chainId, isHQ: t === tiles[0] };
  }
}

function getPlayer(state: GameState, id: string): Player {
  return state.players.find((p) => p.id === id)!;
}

// ---------------------------------------------------------------------------
// roundUp100 unit tests
// ---------------------------------------------------------------------------

describe('roundUp100', () => {
  it('rounds up to nearest $100', () => {
    expect(roundUp100(5500)).toBe(5500);
    expect(roundUp100(5501)).toBe(5600);
    expect(roundUp100(5550)).toBe(5600);
    expect(roundUp100(100)).toBe(100);
    expect(roundUp100(1)).toBe(100);
    expect(roundUp100(0)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// Stockholder bonus tests — all tie variations from §2.4
// ---------------------------------------------------------------------------

describe('payStockholderBonuses', () => {
  // Use quilmes (standard, size 5) → row 4: P=$6000, S=$4200, T=$3000

  it('single stockholder gets primary + tertiary', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 5;

    const moneyBefore = getPlayer(state, 'p_Juan').money;
    payStockholderBonuses(state, 'quilmes');

    expect(getPlayer(state, 'p_Juan').money).toBe(moneyBefore + 6000 + 3000);
  });

  it('distinct 1st/2nd/3rd — each gets their slot', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 10;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 5;
    getPlayer(state, 'p_Mati').stocks.quilmes = 2;

    const mJuan = getPlayer(state, 'p_Juan').money;
    const mSofi = getPlayer(state, 'p_Sofi').money;
    const mMati = getPlayer(state, 'p_Mati').money;

    payStockholderBonuses(state, 'quilmes');

    expect(getPlayer(state, 'p_Juan').money).toBe(mJuan + 6000);
    expect(getPlayer(state, 'p_Sofi').money).toBe(mSofi + 4200);
    expect(getPlayer(state, 'p_Mati').money).toBe(mMati + 3000);
  });

  it('2-way primary tie → (P+S)/2 rounded up, 3rd gets tertiary', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 8;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 8;
    getPlayer(state, 'p_Mati').stocks.quilmes = 3;

    const mJuan = getPlayer(state, 'p_Juan').money;
    const mSofi = getPlayer(state, 'p_Sofi').money;
    const mMati = getPlayer(state, 'p_Mati').money;

    payStockholderBonuses(state, 'quilmes');

    // (6000 + 4200) / 2 = 5100 — already on $100 boundary
    expect(getPlayer(state, 'p_Juan').money).toBe(mJuan + 5100);
    expect(getPlayer(state, 'p_Sofi').money).toBe(mSofi + 5100);
    expect(getPlayer(state, 'p_Mati').money).toBe(mMati + 3000);
  });

  it('3-way primary tie → (P+S+T)/3 rounded up, no more payouts', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 5;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 5;
    getPlayer(state, 'p_Mati').stocks.quilmes = 5;

    const mBefore = getPlayer(state, 'p_Juan').money;

    payStockholderBonuses(state, 'quilmes');

    // (6000 + 4200 + 3000) / 3 = 4400 — exact
    const each = roundUp100((6000 + 4200 + 3000) / 3);
    expect(each).toBe(4400);
    expect(getPlayer(state, 'p_Juan').money).toBe(mBefore + each);
    expect(getPlayer(state, 'p_Sofi').money).toBe(mBefore + each);
    expect(getPlayer(state, 'p_Mati').money).toBe(mBefore + each);
  });

  it('4-way primary tie → (P+S+T)/4 rounded up', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 3;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 3;
    getPlayer(state, 'p_Mati').stocks.quilmes = 3;
    getPlayer(state, 'p_Ana').stocks.quilmes = 3;

    const mBefore = getPlayer(state, 'p_Juan').money;
    payStockholderBonuses(state, 'quilmes');

    // (6000 + 4200 + 3000) / 4 = 3300 — exact
    const each = roundUp100((6000 + 4200 + 3000) / 4);
    expect(each).toBe(3300);
    for (const name of ['Juan', 'Sofi', 'Mati', 'Ana']) {
      expect(getPlayer(state, `p_${name}`).money).toBe(mBefore + each);
    }
  });

  it('2-way secondary tie → (S+T)/2 rounded up, no tertiary', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 10;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 5;
    getPlayer(state, 'p_Mati').stocks.quilmes = 5;

    const mJuan = getPlayer(state, 'p_Juan').money;
    const mSofi = getPlayer(state, 'p_Sofi').money;
    const mMati = getPlayer(state, 'p_Mati').money;

    payStockholderBonuses(state, 'quilmes');

    expect(getPlayer(state, 'p_Juan').money).toBe(mJuan + 6000);
    // (4200 + 3000) / 2 = 3600
    expect(getPlayer(state, 'p_Sofi').money).toBe(mSofi + 3600);
    expect(getPlayer(state, 'p_Mati').money).toBe(mMati + 3600);
  });

  it('3-way secondary tie → (S+T)/3 rounded up', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 10;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 5;
    getPlayer(state, 'p_Mati').stocks.quilmes = 5;
    getPlayer(state, 'p_Ana').stocks.quilmes = 5;

    const mJuan = getPlayer(state, 'p_Juan').money;
    const mSofi = getPlayer(state, 'p_Sofi').money;

    payStockholderBonuses(state, 'quilmes');

    expect(getPlayer(state, 'p_Juan').money).toBe(mJuan + 6000);
    // (4200 + 3000) / 3 = 2400
    const each = roundUp100((4200 + 3000) / 3);
    expect(each).toBe(2400);
    for (const name of ['Sofi', 'Mati', 'Ana']) {
      expect(getPlayer(state, `p_${name}`).money).toBe(mSofi + each);
    }
  });

  it('N-way tertiary tie → T/N rounded up', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati', 'Ana']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    getPlayer(state, 'p_Juan').stocks.quilmes = 10;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 7;
    getPlayer(state, 'p_Mati').stocks.quilmes = 3;
    getPlayer(state, 'p_Ana').stocks.quilmes = 3;

    const mMati = getPlayer(state, 'p_Mati').money;
    const mAna = getPlayer(state, 'p_Ana').money;

    payStockholderBonuses(state, 'quilmes');

    // T / 2 = 3000 / 2 = 1500
    expect(getPlayer(state, 'p_Mati').money).toBe(mMati + 1500);
    expect(getPlayer(state, 'p_Ana').money).toBe(mAna + 1500);
  });

  it('no stockholders — no payouts', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'quilmes', ['A1', 'A2', 'A3', 'A4', 'A5']);
    // No one has quilmes stock

    const moneys = state.players.map((p) => p.money);
    payStockholderBonuses(state, 'quilmes');
    state.players.forEach((p, i) => {
      expect(p.money).toBe(moneys[i]);
    });
  });
});

// ---------------------------------------------------------------------------
// Full merger flow through the reducer
// ---------------------------------------------------------------------------

describe('merger — full flow via applyAction', () => {
  it('merges smaller chain into larger, pays bonuses, resolves stock', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Arcor has 4 tiles, quilmes has 2 → arcor survives
    setupChain(state, 'arcor', ['C1', 'C2', 'C3', 'C4']);
    setupChain(state, 'quilmes', ['E1', 'E2']);

    // D1 connects C1 (arcor) and E1 (quilmes) → merger
    // But we need them to be adjacent via D1
    // C1 neighbors: B1, D1, C2 — yes D1 is adjacent to C1
    // E1 neighbors: D1, F1, E2 — yes D1 is adjacent to E1

    // Give players stocks in quilmes
    getPlayer(state, 'p_Juan').stocks.quilmes = 5;
    getPlayer(state, 'p_Sofi').stocks.quilmes = 3;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 8;

    // Player Juan places D1
    state.players[0].hand = ['D1', 'A1', 'B2', 'B3', 'B4', 'B5'];
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    let s = applyAction(state, { type: 'place_tile', tile: 'D1' }, 'p_Juan').state;

    // Arcor is bigger, so it survives. Quilmes is acquired.
    // Bonuses should have been paid. Now we should be resolving acquired stock.
    expect(s.turnPhase).toBe('awaiting_acquired_stock');
    expect(s.pendingDecisions.length).toBeGreaterThan(0);

    // Juan resolves: sell all 5
    const juanDecision = s.pendingDecisions[0];
    expect(juanDecision.playerId).toBe('p_Juan');
    expect(juanDecision.decision.type).toBe('acquired_stock');

    s = applyAction(
      s,
      { type: 'resolve_acquired_stock', keep: 0, sell: 5, trade: 0 },
      'p_Juan',
    ).state;

    // Sofi resolves: keep all 3
    expect(s.pendingDecisions[0]?.playerId).toBe('p_Sofi');
    s = applyAction(
      s,
      { type: 'resolve_acquired_stock', keep: 3, sell: 0, trade: 0 },
      'p_Sofi',
    ).state;

    // Should now be in buy phase
    expect(s.turnPhase).toBe('awaiting_buy');

    // Quilmes should be deactivated, tiles transferred to arcor
    expect(s.chains.quilmes.active).toBe(false);
    expect(s.chains.quilmes.tiles).toHaveLength(0);
    expect(s.chains.arcor.tiles).toContain('E1');
    expect(s.chains.arcor.tiles).toContain('E2');
    expect(s.chains.arcor.tiles).toContain('D1');
  });

  it('tied merger requires survivor choice', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);

    // Both chains have 3 tiles → tie
    setupChain(state, 'arcor', ['C1', 'C2', 'C3']);
    setupChain(state, 'quilmes', ['E1', 'E2', 'E3']);

    state.players[0].hand = ['D1', 'A1', 'B2', 'B3', 'B4', 'B5'];

    let s = applyAction(state, { type: 'place_tile', tile: 'D1' }, 'p_Juan').state;

    expect(s.turnPhase).toBe('awaiting_merger_survivor');
    const decision = s.pendingDecisions[0].decision;
    expect(decision.type).toBe('merger_survivor');
    if (decision.type === 'merger_survivor') {
      expect(decision.tiedChainIds).toContain('arcor');
      expect(decision.tiedChainIds).toContain('quilmes');
    }

    // Choose arcor as survivor
    s = applyAction(
      s,
      { type: 'choose_merger_survivor', chainId: 'arcor' },
      'p_Juan',
    ).state;

    // Should proceed to buy (nobody holds quilmes stock)
    expect(s.turnPhase).toBe('awaiting_buy');
    expect(s.chains.quilmes.active).toBe(false);
    expect(s.chains.arcor.active).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Stock trade during merger
// ---------------------------------------------------------------------------

describe('resolve_acquired_stock — trade', () => {
  it('trades 2 acquired for 1 survivor', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    setupChain(state, 'arcor', ['C1', 'C2', 'C3', 'C4']);
    setupChain(state, 'quilmes', ['E1', 'E2']);

    getPlayer(state, 'p_Juan').stocks.quilmes = 6;
    state.chains.quilmes.stocksRemaining = STOCKS_PER_CHAIN - 6;

    state.players[0].hand = ['D1', 'A1', 'B2', 'B3', 'B4', 'B5'];
    state.players[1].hand = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6'];

    let s = applyAction(state, { type: 'place_tile', tile: 'D1' }, 'p_Juan').state;

    // Trade 4, sell 2
    s = applyAction(
      s,
      { type: 'resolve_acquired_stock', keep: 0, sell: 2, trade: 4 },
      'p_Juan',
    ).state;

    expect(getPlayer(s, 'p_Juan').stocks.quilmes).toBe(0);
    expect(getPlayer(s, 'p_Juan').stocks.arcor).toBe(2); // 4/2 = 2
    expect(s.turnPhase).toBe('awaiting_buy');
  });

  it('rejects odd trade count', () => {
    const state = makePlayingState(['Juan', 'Sofi', 'Mati']);
    state.turnPhase = 'awaiting_acquired_stock';
    state.pendingDecisions = [{
      playerId: 'p_Juan',
      decision: { type: 'acquired_stock', chainId: 'quilmes', survivorId: 'arcor', pricePerShare: 300 },
    }];
    getPlayer(state, 'p_Juan').stocks.quilmes = 5;

    const result = applyAction(
      state,
      { type: 'resolve_acquired_stock', keep: 2, sell: 0, trade: 3 },
      'p_Juan',
    );
    expect(result.error).toBe('El intercambio debe ser un número par');
  });
});
