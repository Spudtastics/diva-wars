# Decision Log

Three categories, kept separate on purpose:

- **Established**: chosen by the creator (Geoff). Do not change without the creator.
- **Prototype proposal**: chosen by the dev team so the alpha can run. Configurable, not canon. Needs approval.
- **Open**: unresolved. Not implemented; nothing invented.

Sources: `design-archive/DIVA_WARS_Master_Game_Design.md` (MGD) §1–15, and Brandon's v2.0 handoff in `design-archive/v2.0-handoff/`, whose **Official Rulebook v1.0** (RB) is the approved baseline and supersedes the MGD where they differ. Rows marked *RB v1.0* are confirmed by it.

## Established (from the creator)

| # | Decision | Where it shows up in Alpha 0.1 |
|---|---|---|
| E1 | Name: DIVA WARS: Battle for the Crown | Title, menu |
| E2 | Yu-Gi-Oh!-*style* gameplay: tribute summoning, attack/defense positions; not a mana game | Engine. No mana or energy resource exists |
| E3 | Spotlight resource removed | Not implemented |
| E4 | Card types: Divas, Songs, Traps, Stages; elements; ascension; fusions; goddesses; Forbidden Entities | Only Divas are playable; others are switched off |
| E5 | Ten standard elements: Fire, Water, Earth, Wind, Light, Shadow, Lightning, Spirit, Time, Chaos | `ELEMENTS` in `src/engine/types.ts`. Shown on cards; no gameplay effect (none is established) |
| E6 | Five-piece Forbidden alternate victory *concept* | `forbiddenVictory: false`. Not implemented |
| E7 | Visual direction: gold filigree, electric blue/purple, gold serif names, level stars, parchment text panel, ATK/DEF plaque | Card component (original CSS, placeholder art) |
| E8 | Card text rendered from data, not baked into art | `CardFace` renders everything from `CARDS.json` |

## Prototype proposals (configurable, need approval)

Values live in `DEFAULT_RULES` (`src/engine/rules.ts`) unless noted.

| # | Proposal | Value | Basis |
|---|---|---|---|
| P1 | Starting Fame (one integer; "Life Points" or "LP" on cards are aliases) | 8000 | MGD §3 prototype |
| P2 | Main deck size | 40–60 | MGD §4 |
| P3 | Max copies per card | 3 | MGD §4 |
| P4 | Opening hand, no mulligan | 5 | MGD §4 |
| P5 | First player skips first draw and first Battle Phase | on | MGD §4 |
| P6 | First player chosen by the seeded RNG | random | MGD §4 |
| P7 | Normal summon or set once per turn | 1 | MGD §4 |
| P8 | Tributes: Lv1–4 none, Lv5–6 one, Lv7–8 two, Lv9–10 three, Lv11–12 special (not Normal Summonable); tributes go to the Hall of Fame | table | *RB v1.0* §5 |
| P9 | Five Diva zones per player | 5 | MGD §4 |
| P10 | Hand limit at own End Phase; player chooses discards | 7 | *RB v1.0* §2 |
| P11 | Combat math (atk/atk, atk/def, ties, zero vs zero both survive, no piercing, direct attack only into an empty field) | — | *RB v1.0* §6 |
| P12 | One attack per Diva per Battle Phase | 1 | MGD §4 |
| P13 | Position change once per turn; not on summon turn; not after attacking. Flip summon counts as the change | — | MGD §4 |
| P14 | Win by opposing Fame 0; lose on a mandatory draw from an empty deck; concede loses; both 0 at once is a draw | — | MGD §3 |
| P15 | Victory checked after every combat and every draw | — | MGD §3 |
| P16 | Fame cannot go below 0 | — | MGD §4 "no negative damage" |
| P17 | Online: a disconnected player forfeits (concedes) after a grace period | 60 s (`graceMs`) | MGD §10 "proposed 60-second reconnect grace"; forfeit-on-timeout is our proposal (MGD says timeout policy pending) |
| P18 | Online: rematch needs both players; leaving a running duel concedes | — | Dev team |
| P19 | Online: first player chosen by the server's secret seed | random | Same as P6 |

## Starter kit rulings (alpha-0.1, flag for designer review)

| # | Ruling | Why |
|---|---|---|
| K1 | Respect may target a face-up Diva on either side, but only when the last chain link is the opponent's and has exactly one target | Kit check 6; the card text does not say whose Diva |
| K2 | Album track unlocks resolve immediately at Standby (no response window) | Kit text says "advance"; keeps Standby simple |
| K3 | No attack replay: no kit card changes an attack's target | Nothing in the kit needs it |
| K4 | Automatic passing tells a player whether the opponent could have responded | Acceptable for a private alpha; a "always ask" mode can be added |
| K5 | Since U Been Gone cannot be activated with an empty deck | Drawing from an empty deck would lose the duel |
| K6 | Clauses that name Divas not in the kit (Adele, Miley, Christina, Aretha, Barbra/Donna, Kelly on Since U Been Gone) are skipped | Do not invent; those cards are not playable yet |
| K7 | Firework and Inferno Arena burns apply even when both Divas are destroyed; battle damage and victory are checked before burns and heals | Kit order of operations |
| K8 | Costs need Fame strictly greater than the cost | Paying cannot drop a player to 0 |
| K9 | A Stage counts only after its activation resolves; a new Stage sends the old one to the Hall of Fame on activation | One Stage per player |
| K10 | The Sunken Palace is marked provisional in the kit and is played as printed | Kit notes |

## Engineering decisions (dev team)

| # | Decision | Why |
|---|---|---|
| D1 | TypeScript + React + Vite; Vitest for tests | Requested stack; minimal tooling |
| D2 | Engine is pure, immutable (`structuredClone` per action), seeded (mulberry32) and has no UI imports (a test enforces this) | Determinism, replays, server reuse |
| D3 | `applyAction` accepts only canonicalized members of `getLegalActions` | One rulebook for UI, AI and server; fails closed |
| D4 | Instance IDs assigned *after* shuffling | An ID never reveals decklist order |
| D5 | UI and AI read only `projectState` views | Same information model as an online client; AI cannot cheat |
| D6 | Original archive copied unchanged to `design-archive/` (SHA-256 verified); the game never loads it | Preserve the designer's source; avoid unapproved cards in play |
| D7 | Fictional sandbox cards `SBX-001…016` with no abilities; catalog loader rejects any card with effects | Demonstrates mechanics without inventing official abilities |
| D8 | Summoned Divas go to the lowest-numbered free zone (no zone choice) | Zone position has no rules meaning yet |
| D9 | Draw and Standby phases advance automatically | No draw or standby effects exist in Alpha 0.1 |
| D11 | Online server: Node + `ws`, in-memory rooms, WebSocket at `/ws`; server is authoritative and sends only `projectState` views | MGD §10 architecture; fewest moving parts for two players |
| D12 | Room codes: 6 characters from 32 unambiguous letters/digits (no 0/O/1/I) | Easy to read aloud; ~1 billion combinations |
| D13 | Seat tokens in `sessionStorage` (per tab) | Refresh resumes; two tabs on one computer act as two players for testing |
| D14 | Engine imports use `.ts` extensions; server runs on Node's built-in type stripping | No build step or extra runtime dependency for the server |
| D15 | Dev server hosts the game server via a Vite plugin | One `npm run dev` for everything |
| D10 | Placeholder art: element-colored gradient with a monogram; element icons are emoji placeholders | No approved assets yet; official element icons pending |

## Assumptions made to fill gaps (flag for review)

| # | Assumption |
|---|---|
| A1 | A set (face-down) Diva cannot be flip summoned on the turn it was set. |
| A2 | A Diva may attack on the turn it is summoned. |
| A3 | A Diva that attacked cannot change position in Main Phase 2. |
| A4 | Tributed Divas count as "sent to GY", not "destroyed". |
| A5 | Graveyard contents are public to both players. |
| A6 | A face-down Diva attacked in defense position stays face-up afterwards. |
| A7 | Either player may concede at any time, including during the opponent's turn. |

## Open questions (not implemented, nothing invented)

- Forbidden victory trigger: immediate win, summon Primadonna, or a further action? Hand or field assembly? (MGD §3, §7)
- Hall of Fame zone; Fusion and Ascension recipes; extra deck contents; where Goddesses go.
- Divine and Forbidden summon restrictions; Legendary class restrictions.
- Equipment cards; support timing beyond the starter kit (K1–K10 are alpha rulings).
- Audience control: keep or remove?
- Element interactions (none established).
- Tina / Britney / Whitney ID conflicts, IDs 029 / 031 / 144, third goddess, Forbidden numbering.
- 2020s roster and stats; all missing card art and effects.
- Turn timer, mulligan, side deck.
- Should online forfeit-after-disconnect (P17) be kept, lengthened, or replaced by pausing?
