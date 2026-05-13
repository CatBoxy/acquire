// lib/supabase/client.ts
//
// Browser-side Supabase client using the anon (publishable) key.
// Read-only: used for Realtime subscriptions on the rooms table.
// Never use this client to write — all writes go through API routes.

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(url, anonKey);
