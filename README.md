# DIVA WARS: Battle for the Crown — Alpha 0.3

A browser trading card game prototype. Two players summon Divas, battle on a five-zone stage and try to reduce the rival's **Fame** to zero.

> **Status: private test build.** Playable cards are the designer's Two-Player Starter Kit (alpha proxies, real artist names, placeholder art) and fictional sandbox cards (`SBX-…`). Rules are *prototype proposals* awaiting the designer's approval (see [DECISIONS.md](DECISIONS.md)). The site must stay behind a password: see [Site password](#site-password) and [Rights](#rights).

## Quick start

Requires Node.js 22.18+ (the server runs TypeScript directly).

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (default http://localhost:5173). The dev server also runs the online game server, so **Online Duel** works right away (open two browser tabs to try it alone).

| Command | What it does |
|---|---|
| `npm start` | Production: serves the built game and the online server on one port (`PORT`, default 8787). Run `npm run build` first |
| `npm test` | Runs the engine test suite (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Typecheck and build static files into `dist/` |

## Playing online (two computers)

1. One person starts the server where both can reach it (see below).
2. Player 1: **Online Duel → Create room**. A 6-letter code appears.
3. Player 2: opens the same address, **Online Duel**, types the code, **Join**.

The server deals, shuffles and checks every move; each browser only receives what that player may see. Refreshing the page or a dropped connection resumes the duel. A player who stays away for 60 seconds forfeits. After a duel both players can press **Rematch**.

**Where to run the server**

- **Same home network:** on one computer run `npm run build`, then `npm start`. It prints an address like `http://192.168.x.x:8787`. Both players open that address. (Allow Node through the firewall if asked.)
- **Different houses:** deploy to Render (free). Push this repo to a **private** GitHub repository, then in Render choose **New → Blueprint**, pick the repo and **Apply**; [render.yaml](render.yaml) holds the settings. Other Node hosts work too: build `npm ci && npm run build`, start `npm start`, Node 22; the host sets `PORT`. Keep the address private (see [Rights](#rights)).
  - Render's free plan sleeps after ~15 idle minutes; the first visit afterwards takes about a minute to wake, and any unfinished duel is lost.

## Site password

Set the environment variable `SITE_PASSWORD` and everyone must enter it before seeing any page or joining a duel. A correct password sets a cookie for 30 days. Without it the site is open locally, but on Render it stays locked until the variable is set. To set it on Render: **Dashboard → diva-wars → Environment → Add Environment Variable**, key `SITE_PASSWORD`, then **Save and deploy**. Never put the password in the repository.

## What's in Alpha 0.1

Main menu · player vs computer · interactive battlefield · draw and hand management (hand limit) · normal and tribute summoning · set / attack / defense positions and flip summon · combat resolution · Fame tracking · turn and phase management · duel log · victory / defeat / draw screens · card inspection and card gallery · Hall of Fame viewer. Responsive from phones to desktops; keyboard focusable; honors `prefers-reduced-motion`.

**Added in 0.3:** the Two-Player Starter Kit decks with Songs, Traps, Albums and Stages, response windows and chains, and the site password.

**Switched off on purpose** (designed but not approved): Diva abilities, Fusion, Ascension, Divine Goddesses, the Forbidden victory.

## Project layout

```
src/engine/       Deterministic rules engine. Pure TypeScript, no React, no randomness except the seeded RNG.
  types.ts        GameState, CardInstance, Action…
  rules.ts        RulesConfig: every proposed rule as a configurable value
  engine.ts       createGame, getLegalActions, applyAction
  projection.ts   projectState: what one player is allowed to see (hidden-info redaction)
  ai.ts           Computer opponent (reads only its own projection; picks only legal actions)
  cards.ts        Catalog loader and deck validation (fails closed)
src/data/         Loads CARDS.json
src/net/          Online client: wire protocol (shared with the server) and useOnline hook
src/ui/           React UI: Board (shared battlefield), Duel (vs computer), Online (lobby + online duel), App, Card, Modal
server/           game-server.ts (rooms, WebSocket, authoritative state), main.ts (production entry)
tests/            Engine tests + server integration tests (two real WebSocket clients)
CARDS.json        Fictional sandbox cards and the two test decks
design-archive/   The designer's original documents, byte-for-byte unchanged. Never loaded by the game.
```

## Architecture (and why it is ready for multiplayer)

The UI never changes game state directly. It sends an **action intent** to the engine:

```ts
applyAction(state, { actor: 0, action: { type: 'declareAttack', attacker: 'c12', target: 'c31' }, expectedRevision: 17 })
// → { ok: true, state: newState } or { ok: false, error, state: unchanged }
```

- `getLegalActions(state, player)` is the single source of truth. `applyAction` accepts only actions in that list (canonicalized), so the UI, the AI and a future server all share one rulebook. Unknown fields or malformed actions are rejected.
- The engine is **deterministic**: the same seed and actions always give the same state (tested). The RNG state lives in `GameState`, so matches can be replayed.
- `projectState(state, viewer)` removes everything that player may not see: deck contents and order, the opponent's hand, face-down cards, unseen card definitions, private log lines and the RNG seed. The UI and the AI render **only** projections, as an online client will.
- `expectedRevision` rejects stale or duplicated actions.

Online, the same `src/engine` runs in `server/game-server.ts`: the server holds the real state and the secret seed, sets `actor` from the connection (never from the client), calls `applyAction`, and sends each player only their own `projectState`. Messages are size- and rate-limited. The wire protocol is in [src/net/protocol.ts](src/net/protocol.ts).

## Documentation

| File | Contents |
|---|---|
| [GAME-DESIGN.md](GAME-DESIGN.md) | The rules as implemented in this build |
| [DECISIONS.md](DECISIONS.md) | Established decisions vs prototype proposals vs open questions, and every assumption made |
| [ROADMAP.md](ROADMAP.md) | Milestones from Alpha 0.2 (online) to release |
| [CHANGELOG.md](CHANGELOG.md) | Version history |
| [CARDS.json](CARDS.json) | Sandbox card catalog (schema described in GAME-DESIGN.md) |

## Contributing

1. Branch from `main` (`feature/…`, `fix/…`, `cards/…`).
2. Engine changes need tests in `tests/`. Run `npm test && npm run build` before opening a pull request; CI runs the same.
3. Never edit files in `design-archive/`. New official cards go through the designer's approval, then into a reviewed catalog. Do not invent missing official abilities.
4. A rule change goes in `RulesConfig` (not hard-coded) and gets an entry in DECISIONS.md and CHANGELOG.md.

## Rights

This is a private fan prototype. Real singer names, likenesses, music, lyrics, trademarks and artwork may need permission. Resolve those rights and get legal advice before any public release or monetization. The starter kit decks show real artist names, so the deployed site is kept behind `SITE_PASSWORD` and the address stays private; do not remove the password before rights are resolved. No third-party game assets or interfaces are used. The menu theme (`public/theme.mp3`) was made by the project owner with Suno; check the Suno plan's terms before any commercial use.
