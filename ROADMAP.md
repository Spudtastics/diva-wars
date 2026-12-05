# Roadmap

## ✅ Alpha 0.1: local prototype (this release)
Deterministic engine, player vs computer, sandbox cards, core summon/position/combat/turn/victory rules, responsive UI, tests, CI.

## ⏭ Alpha 0.2: private online duel (next)
Goal: two players on separate computers duel using a room code.

- [ ] `server/`: Node + WebSocket (e.g. `ws`), imports `src/engine` unchanged.
- [ ] Rooms: create returns a 6-character code; join with the code; two seats; spectators off.
- [ ] Server holds the authoritative `GameState`, sets `actor` from the socket, calls `applyAction`, and broadcasts each player's own `projectState` plus the new revision.
- [ ] Client sends `{ action, expectedRevision }` only. Stale or duplicated actions are rejected (already supported).
- [ ] Reconnect with a seat token: snapshot of the current projection. Grace period configurable (proposal: 60 s).
- [ ] Seed generated server-side and kept secret until the match ends (replay log).
- [ ] Rate limiting, input size limits; no chat in 0.2.
- [ ] Hosting: one small Node service (Render/Fly/Railway) plus static client. Keep it private (unlisted URL or password) because of the rights issues.
- [ ] Tests: two simulated clients play a full match, hidden info never sent to the wrong seat, reconnect mid-turn.

## Alpha 0.3: deck builder and catalog
- [ ] Deck builder with live validation (`validateDeck`).
- [ ] Reviewed catalog pipeline: designer-approved cards move from the archive into a versioned playable catalog.
- [ ] Effect system design: reviewed DSL or registered handler IDs; unknown effects fail closed; per-card tests.
- [ ] Response windows and chains (needed for Traps).

## Beta
- [ ] Songs, Traps, Stages (after timing rules are approved).
- [ ] Divine Goddesses, Forbidden victory, Fusion, Ascension (after the designer defines them).
- [ ] Balance passes, accessibility audit, approved artwork and official element icons.

## Release (only after rights review)
Collection, boosters, ranked, tournaments, animation and audio.
