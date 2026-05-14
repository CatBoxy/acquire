// lib/engine/validation.ts
//
// Per-action validators. Each returns an error string (Spanish) or null if valid.

import { isValidTile } from './board';
import { classifyPlacement } from './chains';
import {
  MIN_PLAYERS,
  MAX_PLAYERS,
  MAX_STOCK_PURCHASE_PER_TURN,
  CHAIN_BY_ID,
} from './constants';
import { getBuySellPrice } from './prices';
import type { GameState, Action, Player, ChainId } from './types';

function currentPlayer(state: GameState): Player {
  return state.players.find((p) => p.seat === state.currentSeat)!;
}

function isCurrentPlayer(state: GameState, actorId: string): boolean {
  return currentPlayer(state).id === actorId;
}

export function validateAction(
  state: GameState,
  action: Action,
  actorId: string,
): string | null {
  switch (action.type) {
    case 'join':
      return validateJoin(state, action.name);
    case 'start_game':
      return validateStartGame(state, actorId);
    case 'set_public_stocks':
      return validateSetPublicStocks(state, actorId);
    case 'set_dividends_enabled':
      return validateSetDividendsEnabled(state, actorId);
    case 'set_online_mode':
      return validateSetOnlineMode(state, actorId);
    case 'set_tile_market_enabled':
      return validateSetTileMarketEnabled(state, actorId);
    case 'place_tile':
      return validatePlaceTile(state, action.tile, actorId);
    case 'choose_founding_chain':
      return validateChooseFoundingChain(state, action.chainId, actorId);
    case 'choose_merger_survivor':
      return validateChooseMergerSurvivor(state, action.chainId, actorId);
    case 'resolve_acquired_stock':
      return validateResolveAcquiredStock(state, action, actorId);
    case 'buy_stocks':
      return validateBuyStocks(state, action.purchases, actorId);
    case 'draw_tile':
      return validateDrawTile(state, action.tile, actorId);
    case 'discard_unplayable':
      return validateDiscardUnplayable(state, action, actorId);
    case 'announce_end':
      return validateAnnounceEnd(state, actorId);
    case 'end_turn':
      return validateEndTurn(state, actorId);
    case 'revert_placement':
      return validateRevertPlacement(state, actorId);
    default:
      return 'Acción desconocida';
  }
}

function validateRevertPlacement(state: GameState, actorId: string): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (!state._snapshot) return 'No hay colocación para revertir';
  if (
    state.turnPhase !== 'awaiting_buy' &&
    state.turnPhase !== 'awaiting_found_chain'
  )
    return 'No se puede revertir en esta fase';
  return null;
}

function validateJoin(state: GameState, name: string): string | null {
  if (state.phase !== 'lobby') return 'La partida ya empezó';
  if (!name || name.trim().length === 0) return 'Ingresá tu nombre';
  if (state.players.length >= MAX_PLAYERS) return 'La sala está completa';
  if (state.players.some((p) => p.name === name.trim()))
    return 'Ese nombre ya está en uso en esta sala';
  return null;
}

function validateSetPublicStocks(state: GameState, actorId: string): string | null {
  if (state.phase !== 'lobby') return 'Solo se puede cambiar en el lobby';
  if (state.hostId !== actorId) return 'Solo el anfitrión puede cambiar esta opción';
  return null;
}

function validateSetDividendsEnabled(state: GameState, actorId: string): string | null {
  if (state.phase !== 'lobby') return 'Solo se puede cambiar en el lobby';
  if (state.hostId !== actorId) return 'Solo el anfitrión puede cambiar esta opción';
  return null;
}

function validateSetOnlineMode(state: GameState, actorId: string): string | null {
  if (state.phase !== 'lobby') return 'Solo se puede cambiar en el lobby';
  if (state.hostId !== actorId) return 'Solo el anfitrión puede cambiar esta opción';
  return null;
}

function validateSetTileMarketEnabled(state: GameState, actorId: string): string | null {
  if (state.phase !== 'lobby') return 'Solo se puede cambiar en el lobby';
  if (state.hostId !== actorId) return 'Solo el anfitrión puede cambiar esta opción';
  return null;
}

function validateStartGame(state: GameState, actorId: string): string | null {
  if (state.phase !== 'lobby') return 'La partida ya empezó';
  if (state.hostId !== actorId)
    return 'Solo el anfitrión puede iniciar la partida';
  if (state.players.length < MIN_PLAYERS)
    return 'Se necesitan al menos 3 jugadores para empezar';
  return null;
}

function validatePlaceTile(
  state: GameState,
  tile: string,
  actorId: string,
): string | null {
  if (state.phase !== 'playing') return 'La partida todavía no empezó';
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_place') return 'No es tu turno';
  if (!isValidTile(tile)) return 'Esa ficha no es válida';
  const player = currentPlayer(state);
  if (!player.hand.includes(tile)) return 'No tenés esa ficha en la mano';

  const effect = classifyPlacement(state, tile);
  if (effect.type === 'illegal_safe_merger')
    return 'Esa jugada fusionaría dos cadenas seguras. Imposible.';
  if (effect.type === 'illegal_no_inactive_chain')
    return 'No hay cadenas disponibles para fundar. Todas las sedes están en uso.';

  return null;
}

function validateChooseFoundingChain(
  state: GameState,
  chainId: ChainId,
  actorId: string,
): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_found_chain') return 'No es tu turno';
  const pending = state.pendingDecisions[0];
  if (!pending || pending.decision.type !== 'found_chain')
    return 'No es tu turno';
  if (pending.playerId !== actorId) return 'No es tu turno';
  if (!CHAIN_BY_ID[chainId]) return 'Cadena inválida';
  if (state.chains[chainId].active) return 'Esa cadena ya está activa';
  return null;
}

function validateChooseMergerSurvivor(
  state: GameState,
  chainId: ChainId,
  actorId: string,
): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_merger_survivor') return 'No es tu turno';
  const pending = state.pendingDecisions[0];
  if (
    !pending ||
    pending.decision.type !== 'merger_survivor' ||
    pending.playerId !== actorId
  )
    return 'No es tu turno';
  if (!pending.decision.tiedChainIds.includes(chainId))
    return 'Esa cadena no es una opción válida';
  return null;
}

function validateResolveAcquiredStock(
  state: GameState,
  action: { keep: number; sell: number; trade: number },
  actorId: string,
): string | null {
  if (state.turnPhase !== 'awaiting_acquired_stock') return 'No es tu turno';
  const pending = state.pendingDecisions[0];
  if (
    !pending ||
    pending.decision.type !== 'acquired_stock' ||
    pending.playerId !== actorId
  )
    return 'No es tu turno';

  const { keep, sell, trade } = action;
  if (keep < 0 || sell < 0 || trade < 0) return 'Los valores no pueden ser negativos';
  if (trade % 2 !== 0) return 'El intercambio debe ser un número par';

  const player = state.players.find((p) => p.id === actorId)!;
  const held = player.stocks[pending.decision.chainId];
  if (keep + sell + trade !== held)
    return `Total ${keep + sell + trade} no coincide con tus ${held} acciones`;

  // Check survivor has enough stock for the trade
  const survivorChain = state.chains[pending.decision.survivorId];
  if (trade / 2 > survivorChain.stocksRemaining)
    return 'Esa cadena no tiene acciones disponibles';

  return null;
}

function validateBuyStocks(
  state: GameState,
  purchases: { chainId: ChainId; count: number }[],
  actorId: string,
): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_buy') return 'No es tu turno';

  const total = purchases.reduce((s, p) => s + p.count, 0);
  if (total > MAX_STOCK_PURCHASE_PER_TURN)
    return 'Solo podés comprar hasta 3 acciones por turno';

  const player = currentPlayer(state);
  let totalCost = 0;

  for (const { chainId, count } of purchases) {
    if (count < 0) return 'Los valores no pueden ser negativos';
    if (count === 0) continue;
    const chain = state.chains[chainId];
    if (!chain.active) return `${CHAIN_BY_ID[chainId].name} no está activa`;
    if (chain.stocksRemaining < count)
      return `${CHAIN_BY_ID[chainId].name} no tiene acciones disponibles`;
    totalCost += getBuySellPrice(CHAIN_BY_ID[chainId].tier, chain.tiles.length) * count;
  }

  if (totalCost > player.money) return 'No te alcanza la plata';

  return null;
}

function validateDrawTile(
  state: GameState,
  tile: string | undefined,
  actorId: string,
): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_draw') return 'No es tu turno';
  // Market mode: tile required, must be in market
  if (state.tileMarketEnabled) {
    if (!tile) return 'Elegí una ficha del mercado';
    if (!state.market.includes(tile)) return 'Esa ficha no está en el mercado';
    return null;
  }
  // Online mode (no market): tile must be absent
  if (state.onlineMode) {
    if (tile) return 'En modo online no se puede elegir la ficha';
    if (state.bag.length === 0) return 'No quedan fichas en la bolsa';
    return null;
  }
  // Hybrid mode: tile is required, must be in bag
  if (!tile) return 'Esa ficha no es válida';
  if (!isValidTile(tile)) return 'Esa ficha no es válida';
  if (!state.bag.includes(tile))
    return 'Esa ficha no está en la bolsa. Verificá.';
  return null;
}

function validateDiscardUnplayable(
  state: GameState,
  action: { tile: string; replacement?: string },
  actorId: string,
): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_draw') return 'No es tu turno';
  const player = currentPlayer(state);
  if (!player.hand.includes(action.tile))
    return 'No tenés esa ficha en la mano';
  // Market mode: replacement required, must be in market
  if (state.tileMarketEnabled) {
    if (!action.replacement) return 'Elegí una ficha del mercado';
    if (!state.market.includes(action.replacement)) return 'Esa ficha no está en el mercado';
    return null;
  }
  // Online mode (no market): replacement must be absent
  if (state.onlineMode) {
    if (action.replacement) return 'En modo online no se puede elegir la ficha';
    if (state.bag.length === 0) return 'No quedan fichas en la bolsa';
    return null;
  }
  // Hybrid mode: replacement is required, must be in bag
  if (!action.replacement) return 'Esa ficha no es válida';
  if (!isValidTile(action.replacement)) return 'Esa ficha no es válida';
  if (!state.bag.includes(action.replacement))
    return 'Esa ficha no está en la bolsa. Verificá.';
  return null;
}

function validateAnnounceEnd(
  state: GameState,
  actorId: string,
): string | null {
  if (state.phase !== 'playing') return 'La partida todavía no empezó';
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  // Can only announce during your own turn phases (not during merger resolution by others)
  const activeChains = Object.values(state.chains).filter((c) => c.active);
  const allSafe = activeChains.length > 0 && activeChains.every((c) => c.tiles.length >= 10);
  const anyLarge = activeChains.some((c) => c.tiles.length >= 38);
  if (!allSafe && !anyLarge)
    return 'Las condiciones de fin de partida no se cumplen';
  return null;
}

function validateEndTurn(state: GameState, actorId: string): string | null {
  if (!isCurrentPlayer(state, actorId)) return 'No es tu turno';
  if (state.turnPhase !== 'awaiting_draw') return 'No es tu turno';
  return null;
}
