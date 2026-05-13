import { describe, it, expect } from 'vitest';
import { STARTING_MONEY, HAND_SIZE, SAFE_CHAIN_SIZE, END_GAME_CHAIN_SIZE, CHAINS } from '@/lib/engine/constants';
import { getPriceBand } from '@/lib/engine/prices';
import type { ChainId, Tier } from '@/lib/engine/types';

describe('vitest setup', () => {
  it('should run a trivial assertion', () => {
    expect(1 + 1).toBe(2);
  });

  it('should import engine constants', () => {
    expect(STARTING_MONEY).toBe(6000);
    expect(HAND_SIZE).toBe(6);
    expect(SAFE_CHAIN_SIZE).toBe(10);
    expect(END_GAME_CHAIN_SIZE).toBe(38);
    expect(CHAINS).toHaveLength(7);
  });

  it('should import price lookup', () => {
    // Havanna (economica) at size 5 -> row 3 -> $500
    const band = getPriceBand('economica', 5);
    expect(band.buySell).toBe(500);
    expect(band.primary).toBe(5000);
  });

  it('should import types without error', () => {
    const chainId: ChainId = 'quilmes';
    const tier: Tier = 'standard';
    expect(chainId).toBe('quilmes');
    expect(tier).toBe('standard');
  });
});
