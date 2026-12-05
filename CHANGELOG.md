# Changelog

All notable changes to this project. Format: [Keep a Changelog](https://keepachangelog.com/); versions follow the alpha milestones.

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
