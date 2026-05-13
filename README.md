# Acquire Companion

A real-time companion web app for the board game **Acquire** (Avalon Hill 2015 edition). Players use their physical boards and tiles; the app replaces the money, stock cards, and stockholder info card — handling turn order, merger resolution, bonus calculations, and end-game detection. Spanish UI (es-AR) by default. See [SPEC.md](./SPEC.md) for the full game rules and design decisions.

## Setup

### 1. Supabase project

Create a [Supabase](https://supabase.com) project. In the **SQL Editor**, run the migration at `supabase/migrations/0001_rooms.sql` to create the `rooms` table.

### 2. Environment variables

Copy `.env.local.example` or create `.env.local` with:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-secret-or-service-role-key
```

### 3. Install and run

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). Create a room, share the 4-letter code with friends.

### 4. Run tests

```bash
pnpm test           # unit tests (vitest)
pnpm test --coverage # with coverage report
pnpm tsc --noEmit   # type check
```

## Vercel deployment

1. Push to a Git repository connected to [Vercel](https://vercel.com).
2. In the Vercel project settings, add the same three environment variables from `.env.local`.
3. Deploy. The app uses Next.js App Router — no special build configuration needed.

## Tech stack

- **Next.js 15** (App Router, TypeScript strict)
- **Supabase** (Postgres + Realtime, no Auth)
- **Tailwind CSS** + **shadcn/ui**
- **Zod** (runtime validation)
- **Vitest** (unit tests)

## Project structure

```
app/            → Pages and API routes
components/     → UI components (board, hand, chains, decisions, etc.)
lib/engine/     → Pure game engine (types, reducer, effects, prices, board)
lib/supabase/   → Supabase client wrappers
lib/hooks/      → React hooks (useRoomState)
lib/i18n/       → Spanish UI strings
tests/engine/   → Engine unit tests
supabase/       → Database migrations
```

See [SPEC.md](./SPEC.md) for the full specification.
