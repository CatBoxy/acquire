// lib/room.ts
//
// Room code generation and session token utilities.

import { randomBytes } from 'crypto';
import { supabaseAdmin } from './supabase/server';

// Allowed chars for room codes: uppercase letters minus ambiguous I, O, Q
const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ';

/** Generate a random 4-letter room code. */
function randomCode(): string {
  const bytes = randomBytes(4);
  return Array.from(bytes)
    .map((b) => CODE_CHARS[b % CODE_CHARS.length])
    .join('');
}

/**
 * Generate a unique room code, retrying on collision.
 * Checks the DB to ensure no active room uses the code.
 */
export async function generateRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomCode();
    const { data } = await supabaseAdmin
      .from('rooms')
      .select('code')
      .eq('code', code)
      .maybeSingle();
    if (!data) return code;
  }
  throw new Error('Failed to generate unique room code after 10 attempts');
}

/** Generate a 32-char hex session token. */
export function generateSessionToken(): string {
  return randomBytes(16).toString('hex'); // 16 bytes → 32 hex chars
}
