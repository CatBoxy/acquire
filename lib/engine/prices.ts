// lib/engine/prices.ts
//
// Stock price and stockholder-bonus lookup for the Avalon Hill 2015 edition.
//
// The rulebook prices chains by a single table where each row contains a
// buy/sell price and the primary/secondary/tertiary bonuses. The "size"
// columns differ per tier:
//
//   Tier         | Sizes that map to row 0
//   ------------ | -----------------------
//   económica    | 2
//   standard     | (no size — minimum 3)
//   premium      | (no size — minimum 4)
//
// Equivalently, each tier shifts the size→row mapping by a fixed offset.
// Cheap=0, standard=+1, premium=+2. The final row index is capped at the
// table's last row.

import type { Tier, ChainId } from './types';
import { CHAIN_BY_ID } from './constants';

export type PriceBand = {
  buySell: number;
  primary: number;
  secondary: number;
  tertiary: number;
};

const PRICE_BANDS: readonly PriceBand[] = [
  { buySell: 200,  primary: 2000,  secondary: 1500, tertiary: 1000 },
  { buySell: 300,  primary: 3000,  secondary: 2200, tertiary: 1500 },
  { buySell: 400,  primary: 4000,  secondary: 3000, tertiary: 2000 },
  { buySell: 500,  primary: 5000,  secondary: 3700, tertiary: 2500 },
  { buySell: 600,  primary: 6000,  secondary: 4200, tertiary: 3000 },
  { buySell: 700,  primary: 7000,  secondary: 5000, tertiary: 3500 },
  { buySell: 800,  primary: 8000,  secondary: 5700, tertiary: 4000 },
  { buySell: 900,  primary: 9000,  secondary: 6200, tertiary: 4500 },
  { buySell: 1000, primary: 10000, secondary: 7000, tertiary: 5000 },
  { buySell: 1100, primary: 11000, secondary: 7700, tertiary: 5500 },
  { buySell: 1200, primary: 12000, secondary: 8200, tertiary: 6000 },
] as const;

const TIER_OFFSET: Record<Tier, number> = {
  economica: 0,
  standard:  1,
  premium:   2,
};

/** Map a chain size to a raw bucket index (0-8) using económica-tier breaks. */
function bucketForSize(size: number): number {
  if (!Number.isInteger(size) || size < 2) {
    throw new Error(`bucketForSize: invalid size ${size} (minimum is 2)`);
  }
  if (size === 2) return 0;
  if (size === 3) return 1;
  if (size === 4) return 2;
  if (size === 5) return 3;
  if (size <= 7)  return 4; // 6–7
  if (size <= 17) return 5; // 8–17
  if (size <= 27) return 6; // 18–27
  if (size <= 37) return 7; // 28–37
  return 8;                 // 38+
}

/** Look up the full price band for a given tier and chain size. */
export function getPriceBand(tier: Tier, size: number): PriceBand {
  const idx = Math.min(bucketForSize(size) + TIER_OFFSET[tier], PRICE_BANDS.length - 1);
  return PRICE_BANDS[idx];
}

/** Per-share buy/sell price for a chain of this tier and size. */
export const getBuySellPrice = (tier: Tier, size: number): number =>
  getPriceBand(tier, size).buySell;

/** Primary/secondary/tertiary stockholder bonuses for a chain of this size. */
export const getStockholderBonus = (
  tier: Tier,
  size: number,
): Pick<PriceBand, 'primary' | 'secondary' | 'tertiary'> => {
  const band = getPriceBand(tier, size);
  return { primary: band.primary, secondary: band.secondary, tertiary: band.tertiary };
};

/** Convenience: look up by chain id instead of tier. */
export const getPriceBandForChain = (chainId: ChainId, size: number): PriceBand =>
  getPriceBand(CHAIN_BY_ID[chainId].tier, size);

// --- Worked examples from SPEC.md §2.6, for reference in tests ---------------
//
//   getPriceBand('economica', 5)  → row 3 → $500  / $5,000  / $3,700 / $2,500
//   getPriceBand('standard',  5)  → row 4 → $600  / $6,000  / $4,200 / $3,000
//   getPriceBand('premium',   5)  → row 5 → $700  / $7,000  / $5,000 / $3,500
//   getPriceBand('premium',  40)  → row 10 → $1,200 / $12,000 / $8,200 / $6,000
