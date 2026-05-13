import { describe, it, expect } from 'vitest';
import { getPriceBand, getBuySellPrice, getStockholderBonus, getPriceBandForChain } from '@/lib/engine/prices';
import type { Tier } from '@/lib/engine/types';

// The full 11-row price table from SPEC.md §2.6
const TABLE: [number, number, number, number][] = [
  //  buySell, primary, secondary, tertiary
  [200,  2000,  1500, 1000],  // row 0
  [300,  3000,  2200, 1500],  // row 1
  [400,  4000,  3000, 2000],  // row 2
  [500,  5000,  3700, 2500],  // row 3
  [600,  6000,  4200, 3000],  // row 4
  [700,  7000,  5000, 3500],  // row 5
  [800,  8000,  5700, 4000],  // row 6
  [900,  9000,  6200, 4500],  // row 7
  [1000, 10000, 7000, 5000],  // row 8
  [1100, 11000, 7700, 5500],  // row 9
  [1200, 12000, 8200, 6000],  // row 10
];

// Size → bucket mapping: [size, bucket]
const SIZE_BUCKETS: [number, number][] = [
  [2, 0],
  [3, 1],
  [4, 2],
  [5, 3],
  [6, 4], [7, 4],
  [8, 5], [10, 5], [17, 5],
  [18, 6], [20, 6], [27, 6],
  [28, 7], [35, 7], [37, 7],
  [38, 8], [40, 8], [50, 8], [100, 8],
];

const TIERS: { tier: Tier; offset: number }[] = [
  { tier: 'economica', offset: 0 },
  { tier: 'standard', offset: 1 },
  { tier: 'premium', offset: 2 },
];

describe('getPriceBand — exhaustive table verification', () => {
  for (const { tier, offset } of TIERS) {
    for (const [size, bucket] of SIZE_BUCKETS) {
      const expectedRow = Math.min(bucket + offset, 10);
      const [buySell, primary, secondary, tertiary] = TABLE[expectedRow];

      it(`${tier} size=${size} → row ${expectedRow} ($${buySell})`, () => {
        const band = getPriceBand(tier, size);
        expect(band.buySell).toBe(buySell);
        expect(band.primary).toBe(primary);
        expect(band.secondary).toBe(secondary);
        expect(band.tertiary).toBe(tertiary);
      });
    }
  }
});

describe('SPEC.md §2.6 worked examples', () => {
  it('Havanna (economica) at size 5 → row 3', () => {
    const band = getPriceBand('economica', 5);
    expect(band.buySell).toBe(500);
    expect(band.primary).toBe(5000);
    expect(band.secondary).toBe(3700);
    expect(band.tertiary).toBe(2500);
  });

  it('Arcor (standard) at size 5 → row 4', () => {
    const band = getPriceBand('standard', 5);
    expect(band.buySell).toBe(600);
    expect(band.primary).toBe(6000);
    expect(band.secondary).toBe(4200);
    expect(band.tertiary).toBe(3000);
  });

  it('YPF (premium) at size 5 → row 5', () => {
    const band = getPriceBand('premium', 5);
    expect(band.buySell).toBe(700);
    expect(band.primary).toBe(7000);
    expect(band.secondary).toBe(5000);
    expect(band.tertiary).toBe(3500);
  });

  it('YPF (premium) at size 40 → row 10 (capped)', () => {
    const band = getPriceBand('premium', 40);
    expect(band.buySell).toBe(1200);
    expect(band.primary).toBe(12000);
    expect(band.secondary).toBe(8200);
    expect(band.tertiary).toBe(6000);
  });
});

describe('convenience functions', () => {
  it('getBuySellPrice returns just the price', () => {
    expect(getBuySellPrice('economica', 2)).toBe(200);
    expect(getBuySellPrice('premium', 38)).toBe(1200);
  });

  it('getStockholderBonus returns primary/secondary/tertiary', () => {
    const bonus = getStockholderBonus('standard', 10);
    // standard size 10 → bucket 5 + offset 1 = row 6
    expect(bonus).toEqual({ primary: 8000, secondary: 5700, tertiary: 4000 });
  });

  it('getPriceBandForChain looks up by chain id', () => {
    // havanna is economica, quilmes is standard, ypf is premium
    expect(getPriceBandForChain('havanna', 3).buySell).toBe(300);
    expect(getPriceBandForChain('quilmes', 3).buySell).toBe(400);
    expect(getPriceBandForChain('ypf', 3).buySell).toBe(500);
  });
});

describe('edge cases', () => {
  it('throws for size < 2', () => {
    expect(() => getPriceBand('economica', 1)).toThrow();
    expect(() => getPriceBand('economica', 0)).toThrow();
    expect(() => getPriceBand('economica', -1)).toThrow();
  });

  it('throws for non-integer size', () => {
    expect(() => getPriceBand('economica', 2.5)).toThrow();
  });

  it('premium at max bucket caps at row 10', () => {
    // bucket 8 + offset 2 = 10 (capped)
    const band = getPriceBand('premium', 100);
    expect(band.buySell).toBe(1200);
  });
});
