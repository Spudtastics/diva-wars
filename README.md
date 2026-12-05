# DIVA WARS: Battle for the Crown — Alpha 0.1

A browser trading card game prototype. Two players summon Divas, battle on a five-zone stage and try to reduce the rival's **Fame** to zero.

> **Status: private sandbox prototype.** Every playable card is a fictional test card (`SBX-…`) with placeholder art. All rules are *prototype proposals* awaiting the designer's approval (see [DECISIONS.md](DECISIONS.md)). Do not deploy publicly: see [Rights](#rights).

## Quick start

Requires Node.js 20+.

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (default http://localhost:5173). Other scripts:

| Command | What it does |
|---|---|
| `npm test` | Runs the engine test suite (Vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Typecheck and build static files into `dist/` |

## What's in Alpha 0.1

Main menu · player vs computer · interactive battlefield · draw and hand management (hand limit) · normal and tribute summoning · set / attack / defense positions and flip summon · combat resolution · Fame tracking · turn and phase management · duel log · victory / defeat / draw screens · card inspection and card gallery · graveyard viewer. Responsive from phones to desktops; keyboard focusable; honors `prefers-reduced-motion`.

**Switched off on purpose** (designed but not approved): Songs, Traps, Stages, card abilities, Fusion, Ascension, Divine Goddesses, the Forbidden victory, Hall of Fame.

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
src/ui/           React UI (App, Duel, Card, Modal, styles.css)
tests/            Engine tests: summoning, combat, turns, victory, determinism, hidden info, catalog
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

For Alpha 0.2 (private online duel with a room code) the same `src/engine` runs on a small Node WebSocket server: the server holds the real state, sets `actor` from the connection, calls `applyAction`, and sends each player their own `projectState`. See [ROADMAP.md](ROADMAP.md).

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

This is a private fan prototype. Real singer names, likenesses, music, lyrics, trademarks and artwork may need permission. Resolve those rights and get legal advice before any public release or monetization. The design archive contains real artist names and is kept for reference only. No third-party game assets or interfaces are used.
