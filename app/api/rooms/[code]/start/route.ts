// POST /api/rooms/[code]/start — Host starts the game
//
// Auth: Bearer <sessionToken>
// Returns { state (redacted) }

import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { applyAction } from '@/lib/engine/reducer';
import type { GameState } from '@/lib/engine/types';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const { state, callerId, error: authError } = await loadRoomAndAuth(code, request);
  if (authError) return authError;

  const result = applyAction(state!, { type: 'start_game' }, callerId!);
  if (result.error) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  const { error: updateError } = await supabaseAdmin
    .from('rooms')
    .update({ state: result.state })
    .eq('code', code);

  if (updateError) {
    console.error('Failed to start game:', updateError);
    return Response.json({ error: 'No se pudo iniciar la partida' }, { status: 500 });
  }

  return Response.json({ state: redactState(result.state, callerId!) });
}

// --- Shared helpers (duplicated here to keep routes self-contained) ---------

async function loadRoomAndAuth(code: string, request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    return { state: null, callerId: null, error: Response.json({ error: 'Token requerido' }, { status: 401 }) };
  }

  const { data: room, error: fetchError } = await supabaseAdmin
    .from('rooms')
    .select('state')
    .eq('code', code)
    .maybeSingle();

  if (fetchError || !room) {
    return { state: null, callerId: null, error: Response.json({ error: 'Sala no encontrada' }, { status: 404 }) };
  }

  const state = room.state as GameState;
  const player = state.players.find((p) => p.session === token);

  if (!player) {
    return { state: null, callerId: null, error: Response.json({ error: 'Tu sesión expiró. Volvé a entrar a la sala.' }, { status: 401 }) };
  }

  return { state, callerId: player.id, error: null };
}

function redactState(state: GameState, callerId: string): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      hand: p.id === callerId ? p.hand : [],
      stocks:
        p.id === callerId || state.publicStocks
          ? p.stocks
          : (Object.fromEntries(
              Object.keys(p.stocks).map((k) => [k, 0]),
            ) as typeof p.stocks),
      session: '',
    })),
  };
}
