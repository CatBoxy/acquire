// lib/engine/chains.ts
//
// Flood-fill and chain detection on the board.
// Given a board state, determines connected components of occupied tiles,
// identifies which tiles belong to chains, and classifies placement effects.

import { getNeighbors } from './board';
import { SAFE_CHAIN_SIZE } from './constants';
import type { TileCode, BoardCell, ChainId, GameState } from './types';

/**
 * BFS flood-fill from a starting tile, visiting only occupied cells
 * (independent or chain) that match the predicate.
 */
export function floodFill(
  board: Record<TileCode, BoardCell>,
  start: TileCode,
  predicate: (cell: BoardCell) => boolean,
): TileCode[] {
  const cell = board[start];
  if (!cell || !predicate(cell)) return [];

  const visited = new Set<TileCode>();
  const queue: TileCode[] = [start];
  visited.add(start);

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const neighbor of getNeighbors(current)) {
      if (visited.has(neighbor)) continue;
      const ncell = board[neighbor];
      if (ncell && predicate(ncell)) {
        visited.add(neighbor);
        queue.push(neighbor);
      }
    }
  }

  return [...visited];
}

/** All tiles connected to `start` that are occupied (independent or chain). */
export function getConnectedOccupied(
  board: Record<TileCode, BoardCell>,
  tile: TileCode,
): TileCode[] {
  return floodFill(board, tile, (c) => c.state !== 'empty');
}

/** Get all independent tiles orthogonally adjacent to `tile`. */
export function getAdjacentIndependentTiles(
  board: Record<TileCode, BoardCell>,
  tile: TileCode,
): TileCode[] {
  return getNeighbors(tile).filter((n) => {
    const cell = board[n];
    return cell && cell.state === 'independent';
  });
}

/** Get the set of unique active chain IDs adjacent to a tile. */
export function getAdjacentChainIds(
  board: Record<TileCode, BoardCell>,
  tile: TileCode,
): ChainId[] {
  const ids = new Set<ChainId>();
  for (const n of getNeighbors(tile)) {
    const cell = board[n];
    if (cell && cell.state === 'chain') {
      ids.add(cell.chainId);
    }
  }
  return [...ids];
}

export type PlacementEffect =
  | { type: 'nothing' }
  | { type: 'grow'; chainId: ChainId; connectedIndependents: TileCode[] }
  | { type: 'found'; connectedTiles: TileCode[] }
  | { type: 'merge'; chainIds: ChainId[]; connectedIndependents: TileCode[] }
  | { type: 'illegal_safe_merger' }
  | { type: 'illegal_no_inactive_chain' };

/**
 * Determine the effect of placing a tile on the board.
 * The tile itself is NOT yet on the board when this is called.
 */
export function classifyPlacement(
  state: GameState,
  tile: TileCode,
): PlacementEffect {
  const { board, chains } = state;

  const adjacentChainIds = getAdjacentChainIds(board, tile);
  const adjacentIndependents = getAdjacentIndependentTiles(board, tile);

  if (adjacentChainIds.length === 0 && adjacentIndependents.length === 0) {
    return { type: 'nothing' };
  }

  if (adjacentChainIds.length === 0 && adjacentIndependents.length > 0) {
    // Would found a new chain — check if any inactive chain is available
    const hasInactive = Object.values(chains).some((c) => !c.active);
    if (!hasInactive) {
      return { type: 'illegal_no_inactive_chain' };
    }
    // Gather all connected independents via flood-fill from each adjacent independent
    const allConnected = new Set<TileCode>();
    for (const ind of adjacentIndependents) {
      for (const t of floodFill(board, ind, (c) => c.state === 'independent')) {
        allConnected.add(t);
      }
    }
    return { type: 'found', connectedTiles: [...allConnected] };
  }

  if (adjacentChainIds.length === 1) {
    return {
      type: 'grow',
      chainId: adjacentChainIds[0],
      connectedIndependents: adjacentIndependents,
    };
  }

  // 2+ chains adjacent → merger
  // Check if it would merge two or more safe chains
  const safeChains = adjacentChainIds.filter(
    (id) => chains[id].tiles.length >= SAFE_CHAIN_SIZE,
  );
  if (safeChains.length >= 2) {
    return { type: 'illegal_safe_merger' };
  }

  return {
    type: 'merge',
    chainIds: adjacentChainIds,
    connectedIndependents: adjacentIndependents,
  };
}

/**
 * Check whether a tile is permanently unplayable (would merge 2+ safe chains).
 */
export function isPermanentlyUnplayable(state: GameState, tile: TileCode): boolean {
  const effect = classifyPlacement(state, tile);
  return effect.type === 'illegal_safe_merger';
}

/**
 * Check whether a player has any legal tile to place.
 * A tile is legal if its effect is not illegal_safe_merger and not illegal_no_inactive_chain.
 */
export function hasLegalPlacement(state: GameState, hand: TileCode[]): boolean {
  return hand.some((tile) => {
    const effect = classifyPlacement(state, tile);
    return effect.type !== 'illegal_safe_merger' && effect.type !== 'illegal_no_inactive_chain';
  });
}
