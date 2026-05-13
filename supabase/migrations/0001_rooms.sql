-- Migration: 0001_rooms.sql
-- Acquire Companion — rooms table
--
-- Single-table model. All game state lives in a JSONB column. Server (using the
-- service-role key) is the only writer. Clients subscribe read-only via Realtime
-- and the API never mutates state outside the reducer.

create table public.rooms (
  code        text primary key,
  state       jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index rooms_updated_at_idx on public.rooms (updated_at);

-- Auto-bump updated_at on any update. Used both for TTL cleanup and to
-- guarantee Realtime fires for every state change (JSONB equality is fiddly).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger rooms_set_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

-- Enable Realtime broadcasting on this table.
alter publication supabase_realtime add table public.rooms;

-- TTL cleanup. Call from a Vercel cron job or pg_cron schedule:
--   select cron.schedule('cleanup-stale-rooms', '0 4 * * *', 'select public.cleanup_stale_rooms()');
create or replace function public.cleanup_stale_rooms()
returns integer
language plpgsql
as $$
declare
  deleted_count integer;
begin
  delete from public.rooms
   where updated_at < now() - interval '24 hours'
  returning 1 into deleted_count;

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

-- No RLS for v1. Server writes via service-role key; clients read via Realtime
-- only. If/when accounts are added, gate writes behind RLS using a session JWT.
