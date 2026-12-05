# Game Design — Alpha 0.3 Ruleset

This document describes the rules **as implemented** in ruleset `alpha-0.2.1-rulebook-v1.0`. They follow the approved Official Rulebook v1.0 (`design-archive/v2.0-handoff/`) where it covers them, the older prototype baseline otherwise, and are configurable in `src/engine/rules.ts`. For what is established, proposed or open, see [DECISIONS.md](DECISIONS.md).

## Concept

Two performers duel for the Crown. Each summons Divas onto their stage and battles. Reduce your rival's Fame from 8000 to 0 to win.

## Zones

Per player: deck, hand, 5 Diva zones, Hall of Fame (HOF, the public discard pile). 5 support zones and 1 Stage zone (starter kit decks). The Extra Deck and the Silent Void are not active in this build.

## Support cards (starter kit)

- **Song**: played from hand in your Main Phase, resolves, goes to the HOF. **Quick Song**: as a Song, and also as a response on your own turn from hand, or from a Set position from the turn after it was Set.
- **Trap**: Set first; from the turn after, it can respond when its trigger happens (summon, attack, destruction).
- **Album**: stays on the field; advances one track at each of its owner's Standby Phases (optional), unlocking the next effect. Track II effects may cost Fame.
- **Stage**: one per player; a new one replaces the old. Some Stages have a once-per-turn ability.
- **Response windows** open after a card is activated, a Diva is summoned, an attack is declared, or a Diva is destroyed in battle. The turn player gets priority first; two passes in a row resolve the chain last-in, first-out. Players with no legal response pass automatically.
- **Costs** are paid in Fame and need more Fame than the cost.
- Temporary ATK/DEF changes last until the End Phase named on the card. Rulings are listed as K1–K10 in DECISIONS.md.

## Setup

1. Each player's 40–60-card deck is validated (max 3 copies; only enabled catalog cards) and shuffled with the seeded RNG.
2. The RNG picks the first player.
3. Both draw 5. No mulligan.

## Turn

| Phase | What happens |
|---|---|
| Draw | Active player draws 1 (skipped by the first player on turn 1). Drawing from an empty deck loses. |
| Standby | Passes automatically (no scheduled effects exist yet). |
| Main 1 | Normal summon or set (once per turn), change positions, flip summon. |
| Battle | Attack. Not available on turn 1. Optional. |
| Main 2 | As Main 1, sharing the once-per-turn summon. Only reachable from Battle. |
| End | If hand > 7, discard (player's choice) down to 7. Turn passes. |

From Main 1 a player may go to Battle or end the turn. From Battle they may go to Main 2 or end the turn.

## Summoning

| Level | Tributes |
|---|---|
| 1–4 | 0 |
| 5–6 | 1 |
| 7–8 | 2 |
| 9–10 | 3 |
| 11–12 | Special procedure only (not in this build) |

- **Summon**: face-up, attack position. **Set**: face-down, defense position. Both use the one normal summon per turn.
- Tributes are your own Divas on the field and go to the Hall of Fame. Tributed zones free up for the new Diva.
- A summon needs a free zone after tributes.

## Positions

- Once per turn per Diva, from the turn after it was summoned: switch a face-up Diva between attack and defense (not if it attacked this turn), **or** flip summon a face-down Diva to face-up attack.

## Combat

Each face-up attack-position Diva may attack once per Battle Phase.

| Attacker vs | Result |
|---|---|
| Attack, higher ATK | Target destroyed. Target's controller loses the difference. |
| Attack, lower ATK | Attacker destroyed. Attacker's controller loses the difference. |
| Attack, equal ATK | Both destroyed. No Fame lost. If both have 0 ATK, both survive. |
| Defense, ATK > DEF | Target destroyed. No Fame lost (no piercing). |
| Defense, ATK < DEF | Nothing destroyed. Attacker's controller loses the difference. |
| Defense, ATK = DEF | Nothing happens. |
| No Divas on rival's field | Direct attack: rival loses the attacker's ATK. |

A face-down defender is revealed when attacked. Fame never drops below 0.

## Ending the duel

Checked after each combat and draw:

- Rival's Fame 0: you win. Both at 0: draw.
- A mandatory draw from an empty deck loses.
- Conceding loses. After the duel ends, no actions are accepted.

## Online duels

- Rooms hold two players. The creator shares a 6-character code; the second player joins with it and the duel starts at once.
- Each player picks a name (max 20 characters) and a sandbox deck. The server's secret seed picks who goes first.
- Disconnects: the opponent sees a banner. Reconnecting within 60 seconds resumes the duel; otherwise the absent player concedes. (Proposal P17.)
- After a duel, both players must press Rematch to start a new one. Leaving a running duel concedes it.

## Computer opponent

Deterministic and greedy. It sees only what a human in its seat would see, and picks only from the legal action list. It summons its strongest worthwhile Diva (tributing the weakest), sets when outmatched, shields weak attackers, attacks only into fights it wins (assuming 1500 DEF for unknown face-down cards), and attacks directly when possible. In 200 AI-vs-AI test duels with the two sandbox decks: 110–90 split, all won by Fame, average 11.8 turns.

## CARDS.json schema (sandbox catalog)

```jsonc
{
  "schemaVersion": "0.1.0",
  "kind": "sandbox",            // the loader refuses anything else
  "cards": [{
    "id": "SBX-001",            // unique
    "name": "…", "title": "…",
    "type": "diva",             // only type supported
    "level": 2,                 // 1–12
    "elements": ["fire"],       // 1+ of the ten official elements
    "atk": 900, "def": 600,     // non-negative integers
    "effects": [],              // must be empty in Alpha 0.1 (fail closed)
    "sandbox": true,
    "enabled": true             // disabled cards cannot enter decks
  }],
  "decks": [{ "id": "SBX-DECK-A", "name": "…", "label": "…", "cards": { "SBX-001": 3 } }]
}
```

The design archive's richer schema (status, transcriptions, variants) stays in `design-archive/` until cards are approved. Then they will need a reviewed effect DSL or registered handlers (MGD §10), never evaluated card text.

## Sandbox decks

| Deck | Theme | Lv1–4 | Lv5–6 | Lv7+ |
|---|---|---|---|---|
| Crimson Overture | Fire / Light / Lightning | 24 | 11 | 5 |
| Midnight Requiem | Shadow / Water / Chaos | 24 | 11 | 5 |

These are **test decks**, not legal Generation I decks.
