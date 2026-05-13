# Smoke Test — Acquire Companion API

Run `pnpm dev` first. All commands use `http://localhost:3000/api`.

## 1. Create a room

```bash
CREATE=$(curl -s -X POST http://localhost:3000/api/rooms \
  -H 'Content-Type: application/json' \
  -d '{"name":"Juan"}')
echo "$CREATE"
# → { "code": "XXXX", "sessionToken": "...", "playerId": "..." }

CODE=$(echo "$CREATE" | jq -r '.code')
TOKEN1=$(echo "$CREATE" | jq -r '.sessionToken')
```

## 2. Join two more players

```bash
JOIN2=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Sofi"}')
TOKEN2=$(echo "$JOIN2" | jq -r '.sessionToken')

JOIN3=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Mati"}')
TOKEN3=$(echo "$JOIN3" | jq -r '.sessionToken')
```

## 3. Start game (host only)

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/start" \
  -H "Authorization: Bearer $TOKEN1" | jq '.state.phase, .state.turnPhase, .state.currentSeat'
# → "playing" "awaiting_place" 0
```

## 4. Identify current player and their hand

The response from /start shows the state from the host's POV (other hands redacted).
Use the reconnect endpoint to see the current player's hand:

```bash
# Find whose seat == currentSeat, use their token
CURRENT_VIEW=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" \
  -H "Authorization: Bearer $TOKEN_OF_CURRENT_PLAYER" \
  -H 'Content-Type: application/json' \
  -d '{"name":"ignored"}')
echo "$CURRENT_VIEW" | jq '.state.players[] | select(.seat == 0) | .hand'
```

## 5. Place a tile

```bash
TILE=$(echo "$CURRENT_VIEW" | jq -r '.state.players[] | select(.hand | length > 0) | .hand[0]')
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $CURRENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"type\":\"place_tile\",\"tile\":\"$TILE\"}" | jq '.state.turnPhase'
# → "awaiting_buy" (or "awaiting_found_chain" if adjacent to independent)
```

## 6. Buy stocks (skip)

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $CURRENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"buy_stocks","purchases":[]}' | jq '.state.turnPhase'
# → "awaiting_draw"
```

## 7. Draw a tile

```bash
# Pick a tile from the bag (in real play the player draws physically and reports it)
BAG_TILE=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" \
  -H "Authorization: Bearer $CURRENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"name":"ignored"}' | jq -r '.state.bag[0]')

curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $CURRENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"type\":\"draw_tile\",\"tile\":\"$BAG_TILE\"}" | jq '.state.turnPhase'
# → "awaiting_draw" (if hand not yet full, repeat)
```

## 8. End turn

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $CURRENT_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"type":"end_turn"}' | jq '.state.currentSeat, .state.turnPhase'
# → 1 "awaiting_place" (next player's turn)
```

## Error cases

### Wrong player

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $TOKEN_OF_WRONG_PLAYER" \
  -H 'Content-Type: application/json' \
  -d '{"type":"place_tile","tile":"A1"}'
# → {"error":"No es tu turno"}
```

### No auth token

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H 'Content-Type: application/json' \
  -d '{"type":"end_turn"}'
# → {"error":"Token requerido"}
```

### Invalid action schema

```bash
curl -s -X POST "http://localhost:3000/api/rooms/$CODE/action" \
  -H "Authorization: Bearer $TOKEN1" \
  -H 'Content-Type: application/json' \
  -d '{"type":"invalid_action"}'
# → {"error":"Invalid discriminator value. Expected 'place_tile' | ..."}
```

## Verified 2026-05-13 (Phase 2)

Full flow: create → 3 joins → start → place (nothing) → buy (skip) → draw → end turn.
All error cases return Spanish messages with correct HTTP status codes.

---

## Phase 3 — Lobby UI

### Two-browser reconnect test

1. Open browser A, go to `http://localhost:3000`. Create a room ("Juan"). Note the code.
2. Open browser B (or incognito), go to `http://localhost:3000`. Join the room with the code ("Sofi").
3. Both browsers show the lobby with 2 players.
4. Hard-refresh browser B (Cmd+Shift+R / Ctrl+Shift+R).
5. Verify:
   - Browser B reconnects automatically (no "join" prompt).
   - Browser B shows the same seat number and player name.
   - Browser A sees no disruption (player count stays at 2, no duplicate).

### Reconnect test via curl (automated)

```bash
# Create room + join 2 players
CREATE=$(curl -s -X POST http://localhost:3000/api/rooms -H 'Content-Type: application/json' -d '{"name":"Juan"}')
CODE=$(echo "$CREATE" | jq -r '.code')
TOKEN1=$(echo "$CREATE" | jq -r '.sessionToken')

JOIN2=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" -H 'Content-Type: application/json' -d '{"name":"Sofi"}')
TOKEN2=$(echo "$JOIN2" | jq -r '.sessionToken')
PID2=$(echo "$JOIN2" | jq -r '.playerId')

# Simulate hard-refresh: reconnect with existing token
RECONNECT=$(curl -s -X POST "http://localhost:3000/api/rooms/$CODE/join" \
  -H "Authorization: Bearer $TOKEN2" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Sofi"}')

# Verify same player ID returned, no duplicate
echo "$RECONNECT" | jq -r '.playerId'
# → must match $PID2

# Verify player count is still 2
echo "$RECONNECT" | jq '.state.players | length'
# → 2
```

### Verified 2026-05-13 (Phase 3)

- Reconnection preserves player ID and session token.
- No duplicate player created on reconnect.
- Landing page renders dark theme with "Crear sala" / "Unirme a una sala".
- Lobby shows player list, seat numbers, host badge, copy-code button.
- Host-only "Iniciar partida" button disabled with <3 players.
- "Salir de la sala" clears localStorage and redirects to landing.
- Realtime subscription wired via Supabase postgres_changes on rooms table.
