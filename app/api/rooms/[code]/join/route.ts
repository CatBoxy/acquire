// POST /api/rooms/[code]/join — Join an existing room
//
// Body: { name: string }
// Returns { sessionToken, playerId, state (redacted) }
// Also handles reconnection: if session token is in Authorization header
// and matches an existing player, rejoin that seat.

import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase/server';
import { generateSessionToken } from '@/lib/room';
import { CHAIN_IDS } from '@/lib/engine/constants';
import type { GameState, ChainId } from '@/lib/engine/types';

const Body = z.object({
  name: z.string().min(1, 'Ingresá tu nombre'),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;

  // Check for reconnection via existing session token
  const authHeader = request.headers.get('authorization');
  const existingToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice(7)
    : null;

  // Load current state with row lock (FOR UPDATE via RPC or just read + conditional update)
  const { data: room, error: fetchError } = await supabaseAdmin
    .from('rooms')
    .select('state')
    .eq('code', code)
    .maybeSingle();

  if (fetchError || !room) {
    return Response.json({ error: 'Sala no encontrada' }, { status: 404 });
  }

  const state = room.state as GameState;

  // Reconnection: if token matches an existing player, rejoin
  if (existingToken) {
    const existingPlayer = state.players.find((p) => p.session === existingToken);
    if (existingPlayer) {
      existingPlayer.connected = true;
      await supabaseAdmin
        .from('rooms')
        .update({ state })
        .eq('code', code);

      return Response.json({
        sessionToken: existingToken,
        playerId: existingPlayer.id,
        state: redactState(state, existingPlayer.id),
      });
    }
  }

  // New join
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos inválidos' },
      { status: 400 },
    );
  }

  const { name } = parsed.data;

  if (state.phase !== 'lobby') {
    return Response.json({ error: 'La partida ya empezó' }, { status: 400 });
  }
  if (state.players.length >= 6) {
    return Response.json({ error: 'La sala está completa' }, { status: 400 });
  }
  if (state.players.some((p) => p.name === name.trim())) {
    return Response.json({ error: 'Ese nombre ya está en uso en esta sala' }, { status: 400 });
  }

  const sessionToken = generateSessionToken();
  const playerId = crypto.randomUUID();

  state.players.push({
    id: playerId,
    name: name.trim(),
    seat: state.players.length,
    money: 0,
    stocks: Object.fromEntries(CHAIN_IDS.map((id) => [id, 0])) as Record<ChainId, number>,
    hand: [],
    session: sessionToken,
    connected: true,
  });

  state.log.push({
    ts: new Date().toISOString(),
    playerId,
    type: 'player_joined',
    summary: `${name.trim()} se unió a la sala`,
  });

  const { error: updateError } = await supabaseAdmin
    .from('rooms')
    .update({ state })
    .eq('code', code);

  if (updateError) {
    console.error('Failed to join room:', updateError);
    return Response.json({ error: 'No se pudo unir a la sala' }, { status: 500 });
  }

  return Response.json({
    sessionToken,
    playerId,
    state: redactState(state, playerId),
  });
}

/** Remove other players' hands and session tokens from the state. */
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
      session: '', // never leak session tokens
    })),
  };
}
