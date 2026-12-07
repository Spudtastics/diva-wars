# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/); versions follow the alpha milestones.

## [Unreleased]

### Added
- **Spudtastics starter battle** as a separate static page at `/spudtastics/game/index.html` (files in `public/spudtastics/`). Two players on one screen; it does not use the Diva Wars engine or server.
- Spudtastics: optional computer opponent for Player 2 (choose it on the menu).
- Spudtastics: new main menu with full-screen arena slides and Player vs Player / Player vs Computer choice.
- Spudtastics: against the computer you can play either team (Mash Attack or Spud Defenders).
- Spudtastics: **online play with room codes**. One player creates a room and shares the 6-letter code or invite link; the other joins. The server (`server/spud-server.ts`, WebSocket `/ws/spudtastics`) runs the same rules file, flips the coin and checks every move. Reconnecting within 60 seconds resumes the match; staying away concedes. Rematches need both players.
- Spudtastics: painted home menu artwork with tappable tiles ( Spud Showdown, My Collection with all 22 cards; Adventure, Deck Builder, Learn to Play and Settings marked coming soon).
- Spudtastics: the whole arena mat now fits on screen, including a side-by-side layout for phones held sideways.
- Spudtastics: all 24 Spuds now use the names, stats and abilities printed on the cards, and every ability works (Mashed Knight's card has no ability text yet).
- Spudtastics: **Deck Builder**. Pick 4 different Spuds, save them on this device, and choose "My Deck" in Spud Showdown, including online rooms (the server checks the deck).
- Spudtastics: **Learn to Play** with the rules, a practice button and every Spud's ability. Tap any card in the ability list to see it full-screen; tap again to put it back.
- Spudtastics: **Settings** for menu music, volume and computer speed.
- Spudtastics: **Spud Adventure**, a 5-chapter, 25-battle campaign against the computer (`public/spudtastics/data/adventure.json`, rules in `game/adventure.js`). Story, world map, 3 stars per battle, Spud Coins, Spud unlocks, Crown Fragments, achievements, My Team, victory and defeat screens, and Champion's Challenge after the final boss. Progress is saved on the device.
- Spudtastics: computer skill levels Easy, Normal, Hard and Boss (Hard and Boss test each legal move a few turns ahead). They only make legal moves.

## [0.3.0] — 2026-12-05

### Added
- **Two-Player Starter Kit (alpha-0.1)** from the designer, archived byte-for-byte in `design-archive/starter-kit-alpha-0.1/` and playable: decks "Inferno Dominion" (KIT-A) and "Tidal Sovereignty" (KIT-B), 40 cards each, in local and online duels. Kit cards are alpha proxies with placeholder art; Diva abilities stay off.
- **Support card engine**: Songs, Quick Songs, Traps, Albums (tracks advance at Standby), Stages (one per player). Five support zones plus a Stage zone. Response windows after summons, attacks and destructions; chains resolve last-in, first-out. A player with no possible response passes automatically.
- Each support card runs a registered handler (`EFFECT_IDS` in `src/engine/support.ts`) that implements only the kit's printed text. An unknown handler id stops the catalog from loading. Clauses that name Divas outside the kit are not active.
- The computer opponent plays support cards and responds in windows.
- **Optional site password** (`SITE_PASSWORD`, off by default): when set, every page, asset and the online server need the password. Login attempts are limited to 10 per minute per address. The deployed site runs without it, as before.
- The board shows support rows, the Stage, the chain, response, Standby and choice prompts, and live ATK/DEF changes (green up, red down).
- Tests: 77 (all 9 starter kit checks, per-card tests, 30 computer-vs-computer kit duels, password gate).

## [0.2.1] — 2026-12-05

### Added
- Brandon's v2.0 developer handoff (Official Rulebook v1.0, GDD v2.0, card database v2.0, engine spec, test cases, artwork manifest, roadmap, decision register) archived byte-for-byte in `design-archive/v2.0-handoff/`. The game does not load it; every card in it is still marked "audit required", so play stays on the sandbox cards.
- First public deployment on Render (`render.yaml`).
- Main menu theme music (`public/theme.mp3`, "Diva Wars Theme", made by the project owner with Suno). Loops on the menu screens, pauses in duels, starts on the first click or key press (browser autoplay rules), and has a Music on/off button that is remembered.
- The production server answers byte-range requests, which Safari needs to play audio.

### Changed
- Ruleset `alpha-0.2.1-rulebook-v1.0` follows the approved Rulebook v1.0 where it differs from the old prototype values:
  - Hand limit 7 (was 6).
  - Tributes: Lv7–8 two, Lv9–10 three; Lv11–12 cannot be Normal Summoned (was: Lv7+ two).
  - Zero ATK vs zero ATK: both survive (was: both destroyed).
  - The discard pile is shown as the **Hall of Fame (HOF)** (was "Graveyard").
- Tests: 51 (new: Rulebook tribute table, zero-vs-zero combat; hand-limit test updated to 7).

## [0.2.0] — 2026-12-04

### Added
- Private online duels: **Online Duel** menu, create a room for a 6-letter code, join with the code, choose name and deck.
- Authoritative game server (`server/game-server.ts`, WebSocket at `/ws`): server-side seed, actor taken from the connection, each player receives only their own projection, 8 KB message limit, 30 messages/second limit, name sanitizing.
- Reconnect: refreshing or a dropped connection resumes the duel with a per-tab seat token. A disconnected player forfeits after 60 s (configurable `graceMs`). Opponent connection banner.
- Rematch when both players agree; leaving a running duel concedes.
- `npm start` production server (static client + game server on one port, LAN addresses printed). The dev server runs the game server too.
- 7 server integration tests (room flow, hidden information over the wire, illegal/stale/junk actions, full and unknown rooms, resume, forfeit, rematch, leave).

### Changed
- Battlefield extracted into a shared `Board` used by both the computer duel and online duel.
- `createGame` takes an optional `matchId`; it is no longer derived from the seed (the old ID would have revealed the seed to online clients).
- Engine imports use explicit `.ts` extensions so Node runs the engine without a build step.

## [0.1.0] — 2026-12-04

### Added
- Deterministic TypeScript rules engine (`src/engine`): seeded RNG, immutable state, legal-action list, action envelopes with revision checks, hidden-information projection.
- Prototype ruleset `alpha-0.1-sandbox`: 8000 Fame, 5-card opening hand, first-turn draw/battle skip, normal and tribute summoning, set and flip summon, position changes, combat, hand limit, Fame / deck-out / concede victory. All values configurable in `RulesConfig`.
- Computer opponent that plays only legal moves from its own view of the game.
- React UI: main menu, duel vs computer, battlefield, hand, phase track, action bar, duel log, card inspection, graveyard viewer, card gallery, how-to-play, result screens. Responsive layout for phone, tablet and desktop.
- 16 fictional sandbox cards and two 40-card test decks in `CARDS.json`.
- 42 automated tests (summoning, combat, turns, victory, determinism, hidden info, catalog/deck validation, AI-vs-AI completion).
- Project docs: README, ROADMAP, DECISIONS, GAME-DESIGN, CHANGELOG. GitHub Actions CI and pull request template.
- Original design archive preserved unchanged in `design-archive/`.
