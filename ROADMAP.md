# Roadmap

## ✅ Alpha 0.1: local prototype
Deterministic engine, player vs computer, sandbox cards, core summon/position/combat/turn/victory rules, responsive UI, tests, CI.

## ✅ Alpha 0.2: private online duel
Room codes, authoritative WebSocket server, per-player hidden-information views, refresh/reconnect resume, 60 s forfeit, rematch, size and rate limits, integration tests with two real clients. One `npm start` serves game + server.

### Deferred from 0.2
- [ ] Turn timer (proposal pending).
- [ ] Room persistence across server restarts (rooms live in memory; a restart ends open duels).

## ✅ Alpha 0.3: starter kit (this release)
Two-Player Starter Kit decks, support card engine (Songs, Quick Songs, Traps, Albums, Stages), response windows and chains, registered effect handlers that fail closed, computer uses support cards, site password gate, Render deployment.

## ⏭ Alpha 0.4: deck builder and catalog (next)
- [ ] Deck builder with live validation (`validateDeck`).
- [ ] Reviewed catalog pipeline: designer-approved cards move from the archive into a versioned playable catalog.
- [ ] Diva abilities (once the designer approves the text).

## Beta
- [ ] Songs, Traps, Stages (after timing rules are approved).
- [ ] Divine Goddesses, Forbidden victory, Fusion, Ascension (after the designer defines them).
- [ ] Balance passes, accessibility audit, approved artwork and official element icons.

## Release (only after rights review)
Collection, boosters, ranked, tournaments, animation and audio.
