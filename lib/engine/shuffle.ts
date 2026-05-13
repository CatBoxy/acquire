// lib/engine/shuffle.ts
//
// Deterministic seeded shuffle (Fisher-Yates) for replayability.
// Uses a simple splitmix32 PRNG seeded from a numeric value.

/** 32-bit splitmix PRNG — fast, good distribution, deterministic. */
function splitmix32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    z = (z ^ (z >>> 16)) >>> 0;
    return z / 0x100000000; // [0, 1)
  };
}

/**
 * Return a new array with elements shuffled using Fisher-Yates.
 * The same seed always produces the same permutation.
 */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  const rng = splitmix32(seed);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
