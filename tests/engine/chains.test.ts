import { describe, it, expect } from 'vitest';
import {
  floodFill,
  getAdjacentIndependentTiles,
  getAdjacentChainIds,
  classifyPlacement,
  isPermanentlyUnplayable,
  hasLegalPlacement,
} from '@/lib/engine/chains';
import type { BoardCell, ChainId, GameState } from '@/lib/engine/types';
import { CHAIN_IDS } from '@/lib/engine/constants';
import { emptyChains } from './helpers';

// Helper: create an empty board record
function emptyBoard(): Record<string, BoardCell> {
  return {};
}

function ind(): BoardCell {
  return { state: 'independent' };
}

function chain(chainId: ChainId, isHQ = false): BoardCell {
  return { state: 'chain', chainId, isHQ };
}

// Minimal GameState factory for classifyPlacement
function makeState(
  board: Record<string, BoardCell>,
  chainsOverride?: Partial<Record<ChainId, { active: boolean; tiles: string[] }>>,
): GameState {
  const chains = emptyChains();
  for (const id of CHAIN_IDS) {
    const override = chainsOverride?.[id];
    if (override) {
      chains[id].active = override.active;
      chains[id].tiles = override.tiles;
    }
  }
  return {
    phase: 'playing',
    hostId: '',
    players: [],
    currentSeat: 0,
    turnPhase: 'awaiting_place',
    bag: [],
    board,
    chains,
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

describe('floodFill', () => {
  it('returns empty for an empty board', () => {
    expect(floodFill(emptyBoard(), 'A1', () => true)).toEqual([]);
  });

  it('finds a single independent tile', () => {
    const board = { A1: ind() };
    const result = floodFill(board, 'A1', (c) => c.state === 'independent');
    expect(result).toEqual(['A1']);
  });

  it('finds a connected group of independents', () => {
    const board = { A1: ind(), A2: ind(), A3: ind(), B3: ind() };
    const result = floodFill(board, 'A1', (c) => c.state === 'independent');
    expect(result.sort()).toEqual(['A1', 'A2', 'A3', 'B3'].sort());
  });

  it('does not cross gaps', () => {
    // A1 and A3 are independent, A2 is empty → not connected
    const board = { A1: ind(), A3: ind() };
    const result = floodFill(board, 'A1', (c) => c.state === 'independent');
    expect(result).toEqual(['A1']);
  });

  it('does not cross diagonals', () => {
    const board = { A1: ind(), B2: ind() };
    const result = floodFill(board, 'A1', (c) => c.state === 'independent');
    expect(result).toEqual(['A1']);
  });
});

describe('getAdjacentIndependentTiles', () => {
  it('returns adjacent independents', () => {
    const board = { A2: ind(), B1: ind(), B2: chain('arcor') };
    expect(getAdjacentIndependentTiles(board, 'A1').sort()).toEqual(['A2', 'B1'].sort());
  });

  it('ignores chain and empty neighbors', () => {
    const board = { A2: chain('arcor') };
    expect(getAdjacentIndependentTiles(board, 'A1')).toEqual([]);
  });
});

describe('getAdjacentChainIds', () => {
  it('returns unique adjacent chain IDs', () => {
    const board = {
      A2: chain('arcor'),
      B1: chain('arcor'),
      B3: chain('quilmes'),
    };
    const ids = getAdjacentChainIds(board, 'B2');
    expect(ids.sort()).toEqual(['arcor', 'quilmes'].sort());
  });

  it('deduplicates chains', () => {
    const board = {
      A2: chain('arcor'),
      B1: chain('arcor'),
    };
    const ids = getAdjacentChainIds(board, 'A1');
    expect(ids).toEqual(['arcor']);
  });
});

describe('classifyPlacement', () => {
  it('"nothing" when no adjacent occupied cells', () => {
    const state = makeState(emptyBoard());
    expect(classifyPlacement(state, 'E5')).toEqual({ type: 'nothing' });
  });

  it('"found" when adjacent to independents only', () => {
    const board = { E4: ind(), E6: ind() };
    const state = makeState(board);
    const effect = classifyPlacement(state, 'E5');
    expect(effect.type).toBe('found');
    if (effect.type === 'found') {
      expect(effect.connectedTiles.sort()).toEqual(['E4', 'E6'].sort());
    }
  });

  it('"found" gathers flood-filled independents', () => {
    // E4-E3-E2 are a chain of independents, E6 is separate
    const board = { E4: ind(), E3: ind(), E2: ind(), E6: ind() };
    const state = makeState(board);
    const effect = classifyPlacement(state, 'E5');
    expect(effect.type).toBe('found');
    if (effect.type === 'found') {
      expect(effect.connectedTiles.sort()).toEqual(['E2', 'E3', 'E4', 'E6'].sort());
    }
  });

  it('"illegal_no_inactive_chain" when all 7 chains active', () => {
    const board = { E4: ind() };
    const allActive: Partial<Record<ChainId, { active: boolean; tiles: string[] }>> = {};
    for (const id of CHAIN_IDS) {
      allActive[id] = { active: true, tiles: ['A1'] };
    }
    const state = makeState(board, allActive);
    expect(classifyPlacement(state, 'E5')).toEqual({ type: 'illegal_no_inactive_chain' });
  });

  it('"grow" when adjacent to exactly one chain', () => {
    const board = {
      E4: chain('arcor'),
      E3: chain('arcor'),
    };
    const state = makeState(board, {
      arcor: { active: true, tiles: ['E4', 'E3'] },
    });
    const effect = classifyPlacement(state, 'E5');
    expect(effect.type).toBe('grow');
    if (effect.type === 'grow') {
      expect(effect.chainId).toBe('arcor');
    }
  });

  it('"grow" also picks up adjacent independents', () => {
    const board = {
      E4: chain('arcor'),
      E6: ind(),
    };
    const state = makeState(board, {
      arcor: { active: true, tiles: ['E4'] },
    });
    const effect = classifyPlacement(state, 'E5');
    expect(effect.type).toBe('grow');
    if (effect.type === 'grow') {
      expect(effect.chainId).toBe('arcor');
      expect(effect.connectedIndependents).toEqual(['E6']);
    }
  });

  it('"merge" when adjacent to 2+ chains', () => {
    const board = {
      E4: chain('arcor'),
      E6: chain('quilmes'),
    };
    const state = makeState(board, {
      arcor: { active: true, tiles: ['E4'] },
      quilmes: { active: true, tiles: ['E6'] },
    });
    const effect = classifyPlacement(state, 'E5');
    expect(effect.type).toBe('merge');
    if (effect.type === 'merge') {
      expect(effect.chainIds.sort()).toEqual(['arcor', 'quilmes'].sort());
    }
  });

  it('"illegal_safe_merger" when merging 2 safe chains', () => {
    const arcorTiles = Array.from({ length: 10 }, (_, i) => `A${i + 1}`);
    const quilmesTiles = Array.from({ length: 10 }, (_, i) => `C${i + 1}`);
    const board: Record<string, BoardCell> = {};
    for (const t of arcorTiles) board[t] = chain('arcor');
    for (const t of quilmesTiles) board[t] = chain('quilmes');
    const state = makeState(board, {
      arcor: { active: true, tiles: arcorTiles },
      quilmes: { active: true, tiles: quilmesTiles },
    });
    // B1 is adjacent to A1 (arcor, safe) and C1 (quilmes, safe)
    expect(classifyPlacement(state, 'B1')).toEqual({ type: 'illegal_safe_merger' });
  });

  it('allows merging one safe + one unsafe chain', () => {
    const arcorTiles = Array.from({ length: 10 }, (_, i) => `A${i + 1}`);
    const board: Record<string, BoardCell> = {};
    for (const t of arcorTiles) board[t] = chain('arcor');
    board['C1'] = chain('quilmes');
    const state = makeState(board, {
      arcor: { active: true, tiles: arcorTiles },
      quilmes: { active: true, tiles: ['C1'] },
    });
    const effect = classifyPlacement(state, 'B1');
    expect(effect.type).toBe('merge');
  });
});

describe('isPermanentlyUnplayable', () => {
  it('returns true for safe merger tiles', () => {
    const arcorTiles = Array.from({ length: 10 }, (_, i) => `A${i + 1}`);
    const quilmesTiles = Array.from({ length: 10 }, (_, i) => `C${i + 1}`);
    const board: Record<string, BoardCell> = {};
    for (const t of arcorTiles) board[t] = chain('arcor');
    for (const t of quilmesTiles) board[t] = chain('quilmes');
    const state = makeState(board, {
      arcor: { active: true, tiles: arcorTiles },
      quilmes: { active: true, tiles: quilmesTiles },
    });
    expect(isPermanentlyUnplayable(state, 'B1')).toBe(true);
  });

  it('returns false for normal tiles', () => {
    const state = makeState(emptyBoard());
    expect(isPermanentlyUnplayable(state, 'E5')).toBe(false);
  });
});

describe('hasLegalPlacement', () => {
  it('returns true when at least one tile is legal', () => {
    const state = makeState(emptyBoard());
    expect(hasLegalPlacement(state, ['A1', 'B2'])).toBe(true);
  });

  it('returns false when all tiles are blocked', () => {
    // All 7 chains active, all tiles in hand adjacent to independents → all would found
    const board: Record<string, BoardCell> = {};
    const allActive: Partial<Record<ChainId, { active: boolean; tiles: string[] }>> = {};
    for (const id of CHAIN_IDS) {
      allActive[id] = { active: true, tiles: ['A1'] };
    }
    // Each tile in hand is adjacent to an independent → would need to found
    board['E4'] = ind();
    board['F4'] = ind();
    const state = makeState(board, allActive);
    // E5 and F5 are each adjacent to an independent → illegal_no_inactive_chain
    expect(hasLegalPlacement(state, ['E5', 'F5'])).toBe(false);
  });
});
