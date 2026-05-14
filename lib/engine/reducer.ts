// lib/engine/reducer.ts
//
// applyAction — the single entry point for all game mutations.
// Pure function: never mutates input, never performs I/O.

import { validateAction } from './validation';
import {
  initGame,
  applyPlaceTile,
  applyRevertPlacement,
  applyFoundChain,
  applyChooseMergerSurvivor,
  applyResolveAcquiredStock,
  applyBuyStocks,
  applyDrawTile,
  applyDiscardUnplayable,
  applyEndTurn,
  applyAnnounceEnd,
  cloneState,
} from './effects';
import type { GameState, Action } from './types';

export type ActionResult = {
  state: GameState;
  error?: string;
};

export function applyAction(
  state: GameState,
  action: Action,
  actorId: string,
): ActionResult {
  const error = validateAction(state, action, actorId);
  if (error) {
    return { state, error };
  }

  let result: GameState;

  switch (action.type) {
    case 'join': {
      const s = cloneState(state);
      const id = actorId;
      s.players.push({
        id,
        name: action.name.trim(),
        seat: s.players.length,
        money: 0,
        stocks: {
          havanna: 0, despegar: 0, arcor: 0, aerolineas: 0,
          quilmes: 0, mercadolibre: 0, ypf: 0,
        },
        hand: [],
        session: '', // set by the API layer
        connected: true,
      });
      s.log.push({
        ts: new Date().toISOString(),
        playerId: id,
        type: 'player_joined',
        summary: `${action.name.trim()} se unió a la sala`,
      });
      result = s;
      break;
    }

    case 'start_game':
      result = initGame(state);
      break;

    case 'set_public_stocks': {
      const s = cloneState(state);
      s.publicStocks = action.enabled;
      result = s;
      break;
    }

    case 'set_dividends_enabled': {
      const s = cloneState(state);
      s.dividendsEnabled = action.enabled;
      result = s;
      break;
    }

    case 'set_online_mode': {
      const s = cloneState(state);
      s.onlineMode = action.enabled;
      result = s;
      break;
    }

    case 'set_tile_market_enabled': {
      const s = cloneState(state);
      s.tileMarketEnabled = action.enabled;
      result = s;
      break;
    }

    case 'place_tile':
      // place_tile sets its own _snapshot; return directly
      return { state: applyPlaceTile(state, action.tile, actorId) };

    case 'revert_placement':
      // revert_placement restores the snapshot; return directly
      return { state: applyRevertPlacement(state, actorId) };

    case 'choose_founding_chain':
      result = applyFoundChain(state, action.chainId, actorId);
      break;

    case 'choose_merger_survivor':
      result = applyChooseMergerSurvivor(state, action.chainId, actorId);
      break;

    case 'resolve_acquired_stock':
      result = applyResolveAcquiredStock(
        state, action.keep, action.sell, action.trade, actorId,
      );
      break;

    case 'buy_stocks':
      result = applyBuyStocks(state, action.purchases, actorId);
      break;

    case 'draw_tile':
      result = applyDrawTile(state, action.tile, actorId);
      break;

    case 'discard_unplayable':
      result = applyDiscardUnplayable(
        state, action.tile, action.replacement, actorId,
      );
      break;

    case 'announce_end':
      result = applyAnnounceEnd(state, actorId);
      break;

    case 'end_turn':
      result = applyEndTurn(state, actorId);
      break;

    default:
      return { state, error: 'Acción desconocida' };
  }

  // Clear snapshot on any action that progresses past placement
  result._snapshot = null;
  return { state: result };
}
