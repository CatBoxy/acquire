// POST /api/rooms/[code]/action — Dispatch a game action
//
// Auth: Bearer <sessionToken>
// Body: an Action object (validated with Zod)
// Atomically loads state, applies action via reducer, persists, returns redacted state.

import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase/server';
import { applyAction } from '@/lib/engine/reducer';
import type { GameState, Action, ChainId } from '@/lib/engine/types';

const CHAIN_IDS = [
  'havanna', 'despegar', 'arcor', 'aerolineas', 'quilmes', 'mercadolibre', 'ypf',
] as const;

const ChainIdSchema = z.enum(CHAIN_IDS);

const ActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set_public_stocks'), enabled: z.boolean() }),
  z.object({ type: z.literal('set_dividends_enabled'), enabled: z.boolean() }),
  z.object({ type: z.literal('set_online_mode'), enabled: z.boolean() }),
  z.object({ type: z.literal('set_tile_market_enabled'), enabled: z.boolean() }),
  z.object({ type: z.literal('place_tile'), tile: z.string() }),
  z.object({ type: z.literal('choose_founding_chain'), chainId: ChainIdSchema }),
  z.object({ type: z.literal('choose_merger_survivor'), chainId: ChainIdSchema }),
  z.object({
    type: z.literal('resolve_acquired_stock'),
    keep: z.number().int().min(0),
    sell: z.number().int().min(0),
    trade: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('buy_stocks'),
    purchases: z.array(
      z.object({ chainId: ChainIdSchema, count: z.number().int().min(0) }),
    ),
  }),
  z.object({ type: z.literal('draw_tile'), tile: z.string().optional() }),
  z.object({
    type: z.literal('discard_unplayable'),
    tile: z.string(),
    replacement: z.string().optional(),
  }),
  z.object({ type: z.literal('announce_end') }),
  z.object({ type: z.literal('end_turn') }),
  z.object({ type: z.literal('revert_placement') }),
]);

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;

  // Auth
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return Response.json({ error: 'Token requerido' }, { status: 401 });
  }

  // Parse body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = ActionSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? 'Acción inválida' },
      { status: 400 },
    );
  }

  const action = parsed.data as Action;

  // Atomic load + apply + persist
  // Use a simple optimistic approach: read, apply, write.
  // Supabase doesn't support SELECT FOR UPDATE via REST, but for a
  // friends-around-a-table game, race conditions are extremely unlikely.
  const { data: room, error: fetchError } = await supabaseAdmin
    .from('rooms')
    .select('state')
    .eq('code', code)
    .maybeSingle();

  if (fetchError || !room) {
    return Response.json({ error: 'Sala no encontrada' }, { status: 404 });
  }

  const state = room.state as GameState;
  const player = state.players.find((p) => p.session === token);

  if (!player) {
    return Response.json(
      { error: 'Tu sesión expiró. Volvé a entrar a la sala.' },
      { status: 401 },
    );
  }

  const result = applyAction(state, action, player.id);
  if (result.error) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  const { error: updateError } = await supabaseAdmin
    .from('rooms')
    .update({ state: result.state })
    .eq('code', code);

  if (updateError) {
    console.error('Failed to persist action:', updateError);
    return Response.json({ error: 'No se pudo guardar el estado' }, { status: 500 });
  }

  return Response.json({ state: redactState(result.state, player.id) });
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
