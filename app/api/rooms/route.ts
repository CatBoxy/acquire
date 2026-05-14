// POST /api/rooms — Create a new room
//
// Returns { code, sessionToken, playerId } for the host.

import { NextRequest } from 'next/server';
import { z } from 'zod';
import { supabaseAdmin } from '@/lib/supabase/server';
import { generateRoomCode, generateSessionToken } from '@/lib/room';
import { CHAIN_IDS, STOCKS_PER_CHAIN } from '@/lib/engine/constants';
import type { GameState, ChainId } from '@/lib/engine/types';

const Body = z.object({
  name: z.string().min(1, 'Ingresá tu nombre'),
});

export async function POST(request: NextRequest) {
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
  const code = await generateRoomCode();
  const sessionToken = generateSessionToken();
  const playerId = crypto.randomUUID();

  const emptyChains: Record<ChainId, GameState['chains'][ChainId]> = {} as Record<ChainId, GameState['chains'][ChainId]>;
  for (const id of CHAIN_IDS) {
    emptyChains[id] = {
      id,
      active: false,
      hqTile: null,
      tiles: [],
      stocksRemaining: STOCKS_PER_CHAIN,
    };
  }

  const state: GameState = {
    phase: 'lobby',
    hostId: playerId,
    players: [
      {
        id: playerId,
        name: name.trim(),
        seat: 0,
        money: 0,
        stocks: Object.fromEntries(CHAIN_IDS.map((id) => [id, 0])) as Record<ChainId, number>,
        hand: [],
        session: sessionToken,
        connected: true,
      },
    ],
    currentSeat: 0,
    turnPhase: 'awaiting_place',
    bag: [],
    board: {},
    chains: emptyChains,
    pendingDecisions: [],
    log: [
      {
        ts: new Date().toISOString(),
        playerId,
        type: 'player_joined',
        summary: `${name.trim()} se unió a la sala`,
      },
    ],
    endAnnouncedBy: null,
    publicStocks: true,
    dividendsEnabled: false,
    onlineMode: false,
    tileMarketEnabled: false,
    market: [],
  };

  const { error } = await supabaseAdmin
    .from('rooms')
    .insert({ code, state });

  if (error) {
    console.error('Failed to create room:', error);
    return Response.json({ error: 'No se pudo crear la sala' }, { status: 500 });
  }

  return Response.json({ code, sessionToken, playerId });
}
