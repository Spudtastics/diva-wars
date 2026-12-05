# Roadmap

## ✅ Alpha 0.1: local prototype
Deterministic engine, player vs computer, sandbox cards, core summon/position/combat/turn/victory rules, responsive UI, tests, CI.

## ✅ Alpha 0.2: private online duel (this release)
Room codes, authoritative WebSocket server, per-player hidden-information views, refresh/reconnect resume, 60 s forfeit, rematch, size and rate limits, integration tests with two real clients. One `npm start` serves game + server.

### Deferred from 0.2
- [ ] Deployment to a host (needs the team's go-ahead and a private URL; see README).
- [ ] Turn timer (proposal pending).
- [ ] Room persistence across server restarts (rooms live in memory; a restart ends open duels).

## ⏭ Alpha 0.3: deck builder and catalog (next)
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
