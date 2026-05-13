import { describe, it, expect } from 'vitest';
import { parseTile, isValidTile, getNeighbors, compareTiles } from '@/lib/engine/board';
import { ALL_TILES } from '@/lib/engine/constants';

describe('parseTile', () => {
  it('parses simple tile codes', () => {
    expect(parseTile('A1')).toEqual({ row: 'A', col: 1 });
    expect(parseTile('F5')).toEqual({ row: 'F', col: 5 });
    expect(parseTile('J10')).toEqual({ row: 'J', col: 10 });
  });

  it('returns null for invalid tiles', () => {
    expect(parseTile('K1')).toBeNull();   // row out of range
    expect(parseTile('A0')).toBeNull();   // col 0
    expect(parseTile('A11')).toBeNull();  // col 11
    expect(parseTile('')).toBeNull();
    expect(parseTile('a1')).toBeNull();   // lowercase
    expect(parseTile('AA')).toBeNull();   // non-numeric col
    expect(parseTile('1A')).toBeNull();   // reversed
  });
});

describe('isValidTile', () => {
  it('accepts all 100 board tiles', () => {
    for (const tile of ALL_TILES) {
      expect(isValidTile(tile)).toBe(true);
    }
  });

  it('rejects invalid codes', () => {
    expect(isValidTile('Z9')).toBe(false);
    expect(isValidTile('A100')).toBe(false);
  });
});

describe('getNeighbors — adjacency', () => {
  it('corner A1 has exactly 2 neighbors (right, down)', () => {
    const n = getNeighbors('A1');
    expect(n).toHaveLength(2);
    expect(n).toContain('B1');
    expect(n).toContain('A2');
  });

  it('corner A10 has exactly 2 neighbors (down, left)', () => {
    const n = getNeighbors('A10');
    expect(n).toHaveLength(2);
    expect(n).toContain('B10');
    expect(n).toContain('A9');
  });

  it('corner J1 has exactly 2 neighbors (up, right)', () => {
    const n = getNeighbors('J1');
    expect(n).toHaveLength(2);
    expect(n).toContain('I1');
    expect(n).toContain('J2');
  });

  it('corner J10 has exactly 2 neighbors (up, left)', () => {
    const n = getNeighbors('J10');
    expect(n).toHaveLength(2);
    expect(n).toContain('I10');
    expect(n).toContain('J9');
  });

  it('top edge A5 has exactly 3 neighbors', () => {
    const n = getNeighbors('A5');
    expect(n).toHaveLength(3);
    expect(n).toContain('B5');
    expect(n).toContain('A4');
    expect(n).toContain('A6');
  });

  it('bottom edge J5 has exactly 3 neighbors', () => {
    const n = getNeighbors('J5');
    expect(n).toHaveLength(3);
    expect(n).toContain('I5');
    expect(n).toContain('J4');
    expect(n).toContain('J6');
  });

  it('left edge E1 has exactly 3 neighbors', () => {
    const n = getNeighbors('E1');
    expect(n).toHaveLength(3);
    expect(n).toContain('D1');
    expect(n).toContain('F1');
    expect(n).toContain('E2');
  });

  it('right edge E10 has exactly 3 neighbors', () => {
    const n = getNeighbors('E10');
    expect(n).toHaveLength(3);
    expect(n).toContain('D10');
    expect(n).toContain('F10');
    expect(n).toContain('E9');
  });

  it('interior E5 has exactly 4 neighbors', () => {
    const n = getNeighbors('E5');
    expect(n).toHaveLength(4);
    expect(n).toContain('D5');
    expect(n).toContain('F5');
    expect(n).toContain('E4');
    expect(n).toContain('E6');
  });

  it('interior B2 has exactly 4 neighbors', () => {
    const n = getNeighbors('B2');
    expect(n).toHaveLength(4);
    expect(n).toContain('A2');
    expect(n).toContain('C2');
    expect(n).toContain('B1');
    expect(n).toContain('B3');
  });

  it('never includes diagonal neighbors', () => {
    const n = getNeighbors('E5');
    expect(n).not.toContain('D4');
    expect(n).not.toContain('D6');
    expect(n).not.toContain('F4');
    expect(n).not.toContain('F6');
  });

  it('returns empty array for invalid tile', () => {
    expect(getNeighbors('Z1')).toEqual([]);
  });

  it('all 100 tiles have the right neighbor count', () => {
    let corners = 0, edges = 0, interior = 0;
    for (const tile of ALL_TILES) {
      const count = getNeighbors(tile).length;
      if (count === 2) corners++;
      else if (count === 3) edges++;
      else if (count === 4) interior++;
      else throw new Error(`Unexpected neighbor count ${count} for ${tile}`);
    }
    // 10×10 grid: 4 corners, 32 edges (4×8), 64 interior (8×8)
    expect(corners).toBe(4);
    expect(edges).toBe(32);
    expect(interior).toBe(64);
  });
});

describe('compareTiles — seat order (closest to A1)', () => {
  it('A1 < A2 (same row, lower col wins)', () => {
    expect(compareTiles('A1', 'A2')).toBeLessThan(0);
  });

  it('A10 < B1 (lower row wins over any col)', () => {
    expect(compareTiles('A10', 'B1')).toBeLessThan(0);
  });

  it('equal tiles compare as 0', () => {
    expect(compareTiles('E5', 'E5')).toBe(0);
  });

  it('J10 > A1', () => {
    expect(compareTiles('J10', 'A1')).toBeGreaterThan(0);
  });

  it('sorts a set of tiles correctly', () => {
    const tiles = ['C3', 'A10', 'B1', 'A1', 'J10'];
    tiles.sort(compareTiles);
    expect(tiles).toEqual(['A1', 'A10', 'B1', 'C3', 'J10']);
  });
});
