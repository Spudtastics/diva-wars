# DIVA WARS — Master Game Design Document

**Generation I · Battle for the Crown · Developer handoff v0.1 · 2026-12-04**

Companion: `DIVA_WARS_Card_Database.json`. This is a design archive and proposed browser implementation specification, not a released rulebook. It is intended for a developer or another AI (Claude, ChatGPT) without access to the original chats.

## 1. Decision authority and project status

- **Established:** explicitly selected by the creator: DIVA WARS; Yu-Gi-Oh!-style gameplay; retain tribute summoning, Songs, Traps, Stages, elements, ascension, fusions, goddesses and Forbidden Entities; remove Spotlight; five-piece Exodia-like victory concept; ten standard element icons; ten Divas per era for 2010s and 2020s; 150-card Generation I target.
- **Recovered draft:** prior assistant designs, generated card prints, and roster decisions that have not been independently balanced. Preserve these as historical records, not executable rules.
- **Prototype proposal:** a concrete rule or technical choice to enable an alpha; approval required before canonization.
- **Unresolved:** missing or contradictory information. Never silently invent or overwrite it.

The last conversation reported 71/150 cards created (47.3%), with 2010s complete and Billie Eilish next. This is a conversational progress estimate, not a verified unique asset count. The database contains 150 numbered slots, including unassigned slots and incomplete records. Some historical cards could not be recovered. Artwork transcriptions are machine-read and may contain errors; compare with original artwork before implementation. Source filenames are references, not bundled assets. All cards are deliberately marked non-playable until reviewed.

## 2. Concept and objectives

A competitive two-player collectible trading card game where legendary singers and modern music icons become fantasy warriors, sorceresses, guardians and divine entities. Players build decks, summon Divas, combine elements, activate Songs and Traps, control Stages and defeat opposing Divas to claim the crown. Character fantasy and musical identity inform mechanics, not merely cosmetics. The game should work as a strategic card game without requiring knowledge of real music.

Established direction: combat and summoning inspired by Yu-Gi-Oh!, not a mana-ramp game. No Spotlight resource. Audience control remains undecided. Avoid importing proprietary names, art, rules text or presentation from other games into a commercial product.

## 3. Victory and resources

**Established:** five distinct Forbidden pieces should enable an alternate, Exodia-like victory. The latest Primadonna art displays infinite ATK/DEF. Earlier numbered pieces say controlling all five allows summoning Primadonna from hand or deck. Whether assembly immediately wins, summons a winning entity, or requires a further action is unresolved. Hand-only assembly versus field assembly is also unresolved; the earlier printed field-control requirement is the best documented candidate.

**Prototype proposal:** each player starts at 8000 Fame (earlier draft terminology; cards often say Life Points or LP). Treat these as aliases for one integer, not separate resources. Reduce opposing Fame to zero to win. Failure to draw a required card from an empty deck loses; concession loses. Simultaneous losses draw. Evaluate victory after each atomic effect resolution and combat. For the alpha, use a feature flag for Forbidden victory; suggested implementation is immediate win on controlling all five distinct pieces, with Primadonna cinematic, no infinite arithmetic. Do not enable this until approved.

Other resources: hand size, deck, field slots, normal summon allowance, tributes, graveyard, banished cards, effect limits and card-specific counters. No global mana or energy pool established. Costs are paid before effects; proposed rule disallows paying Fame costs that would reduce Fame to zero. No upper Fame cap proposed. Audience and collection currency are separate unresolved systems.

## 4. Prototype rules — complete baseline for ordinary duels (not finalized)

The following fills gaps explicitly to give developers a coherent testable baseline. Earlier prototype notes support 8000 Fame, 40–60 main deck and a 15-card extra-deck candidate; remaining details below are proposed.

### Setup and deck construction

- Two players, shuffled main decks of 40–60 cards, optional extra deck 0–15. Maximum three copies per canonical card ID across decks; variants share identity once resolved. Proposed one-copy restriction for each Forbidden piece and Divine Goddess. No side deck in alpha. No mandatory element or era restriction. Cards must be validated and enabled; placeholders cannot enter decks. Tokens cannot enter decks. Extra deck holds approved Fusion/Ascension cards only; Goddess placement unresolved.
- Each draws five cards. Randomly choose first player; no mulligan initially. First player skips first draw and first Battle Phase. Hands and deck order private; counts public. Shuffle using server-controlled randomness.
- Each player has five Diva slots, five support slots, one Stage slot, deck, extra deck, graveyard (GY), banished pile, hand. Hall of Fame appears in Divine Madonna text; its relationship to banished/extra deck is unresolved. Keep distinct zone disabled until defined.

### Turn structure

| Phase | Proposed legal actions |
|---|---|
| Draw | Draw one, unless first turn exception; resolve draw triggers. |
| Standby | Resolve scheduled effects and returns, e.g. Valkyrie’s Return. |
| Main 1 | Normal/tribute summon or set, special summon, position changes, Songs, Stages, set Traps, ignition abilities. |
| Battle | Declare attacks, response window, damage calculation, destruction and triggers. May skip. |
| Main 2 | Same as Main 1; shared normal summon limit; only if Battle entered. |
| End | Resolve end triggers, expire temporary effects, discard to six cards if above proposed hand limit, pass turn. |

### Summoning and positions

Normal summon or set once per turn: Levels 1–4 no tribute, 5–6 one, 7+ two. Card-specific summoning requirements override baseline only after review. Tribute controlled Divas to GY, not destruction. Normal summon face-up attack or set face-down defense. Special summons do not consume normal allowance; follow effect and space restrictions. Properly summon restricted cards before revival; no generic effect bypasses Divine/Forbidden conditions unless expressly approved. Position change once per turn during Main, not on summon turn or after attacking. Flip summon face-down defense to attack; flip effects only when defined. Tokens occupy Diva slots and cease to exist when leaving field. A token is not a card in GY. Ascension and Fusion require approved recipes, not yet defined.

### Combat

Each eligible attack-position Diva attacks once per Battle Phase unless modified. Choose opposing Diva or direct attack if opponent has none. Defense-position Divas cannot attack. Reveal face-down defender at damage calculation. Attack vs attack: higher ATK wins, lower destroyed, losing controller takes difference; equal ATK destroys both with zero damage. Attack vs defense: if ATK exceeds DEF, defender destroyed, no damage unless piercing; if lower, attacker controller takes difference, neither destroyed; equal neither destroyed. Direct attack subtracts ATK from Fame. No negative damage. If target disappears before calculation, propose replay target selection or cancel. Attacks cannot be declared if prohibited. Damage Step has restricted reactions; alpha can support only explicitly coded reactions.

### Effect resolution and timing

Use explicit action types: ignition (own Main), trigger (event), quick response (legal window), continuous (derived state), replacement (before event). A card saying “once per turn, activate one” shares a single activation budget across its listed effects, unless separately approved. Once per duel tracked by player and card definition (proposed), not reset by zone changes. Targets and costs chosen at activation; revalidate targets on resolution. Opponent receives response opportunity, then alternate priority until both pass; resolve last-in-first-out. No arbitrary actions during resolution. Distinguish negate activation, negate effect, destroy, tribute, banish, return to hand/deck and temporary banish. Use explicit expiry phase and player/turn. If target invalid, resolve remaining independent operations only if wording permits. For alpha, deterministic ordering of simultaneous triggers by active player then opponent, with choices logged. Prevent infinite loops with bounded chain and loop detection; adjudication rule pending.

## 5. Card types and attributes

| Type | Intended role | Status |
|---|---|---|
| Diva / Effect | Main combat unit with level, ATK, DEF, elements, abilities | Established |
| Legendary Diva | Premium character class; not automatically a different summon rule | Established class; restrictions pending |
| Song | Spell-like support, buffs, healing, search, destruction, combos | Established |
| Trap | Reactive interruption/protection | Established |
| Stage | Persistent battlefield modifier | Established |
| Album | Earlier support category; possible persistent combo/collection card | Recovered draft |
| Equipment | Attach buffs or effects to Diva | Proposed later |
| Ritual/Summoning | Enable special summon conditions | Proposed later |
| Fusion | Combined Diva using specified materials | Established concept, rules pending |
| Ascension | Upgrade an existing Diva | Established concept, rules pending |
| Divine Goddess | High-power restricted summon | Established concept |
| Forbidden piece/entity | Five-part alternate victory mechanic | Established concept |

Prototype support behavior: normal Songs resolve then go to GY; persistent Songs remain if explicitly tagged; Traps set face-down and cannot activate same turn unless stated; Stages occupy one slot per player and replacing one sends old to GY; Equipment attaches and leaves when host leaves unless stated. Album, Fusion and Ascension effects disabled until specified. Printed “Spell” should map to Song only after approval; “monster” generally means Diva, but Forbidden pieces may be distinct.

### Ten official elements

- **Fire** — flame; power, passion, offense.
- **Water** — blue wave; flow, healing, control.
- **Earth** — amber mountain; strength, defense, stability.
- **Wind** — turquoise tornado; speed, evasion, mobility.
- **Light** — gold starburst; purity, support, empowerment.
- **Shadow** — purple crescent; deception, negation, disruption.
- **Lightning** — purple bolt; burst, multi-strike, overload.
- **Spirit** — blue full-body spirit; soul, revival, connection.
- **Time** — blue hourglass; delay, reset, manipulation.
- **Chaos** — magenta galaxy; unpredictable effects, risk/reward.

Dual elements are common. Proposed: a card matches either element for eligibility; count distinct elements across controlled face-up cards for diversity. No automatic elemental damage multiplier or weakness chart established. Divine is a special class, not an eleventh standard element. Thunder on old art is a Lightning alias candidate.

## 6. Generation I allocation and numbering

Latest approved count: 12 Legendary + 10 Founding + 10 each 1980s, 1990s, 2000s, 2010s, 2020s + 3 Divine + 6 Forbidden = 81 character cards; 69 remaining support slots. Total 150. The latest numbering has Divas 001–072; reserve 073–141 for support, 142–144 Divine, 145–150 Forbidden. Earlier numbering used 001–064 Divas, 065–094 Songs, 095–114 Traps, 115–126 Stages, 127–134 Albums, 135–141 Fusions, 142–144 Divine, 145–149 pieces, 150 Primadonna. This earlier allocation is superseded in count but its categories should not be discarded. Latest proposed support split: 25 Songs, 20 Traps, 10 Stages, 10 Equipment, 4 Ritual/Summoning. This omits Albums and Fusions, so do not finalize it without reconciliation.

### Recovered card catalog

The companion JSON holds the same numbered catalog, effect summaries, raw artwork text where recovered, variants, and source filenames. Unknown fields are shown as —. A raw transcription is not an approved effect. 2020s roster is proposed, including Billie’s stats. IDs 029/031 and 144 remain unidentified. The older roster and individual art conflict on Forbidden IDs and Tina/Britney; see conflict log.

| ID | Character / title | Level | Elements | ATK / DEF | Status |
|---|---|---:|---|---|---|
| DW01-001 | Whitney Houston — The Voice | 8 | Spirit / Water | 3500 / 3000 | conflict_review |
| DW01-002 | Madonna — Queen of Pop | 8 | Light / Lightning | 3200 / 2800 | recovered_draft |
| DW01-003 | Aretha Franklin — Queen of Soul | — | — | — / — | recovered_draft |
| DW01-004 | Tina Turner — Queen of Rock | — | — | — / — | recovered_draft |
| DW01-005 | Mariah Carey — The Whistle Queen | — | — | — / — | recovered_draft |
| DW01-006 | Céline Dion — The Eternal Heart | — | — | — / — | recovered_draft |
| DW01-007 | Cher — The Immortal | 8 | Time / Lightning | 2900 / 3000 | recovered_draft |
| DW01-008 | Dolly Parton — The Golden Heart | 7 | Earth / Light | 2400 / 3200 | recovered_draft |
| DW01-009 | Stevie Nicks — The Enchantress | 7 | Shadow / Time | 2600 / 2800 | recovered_draft |
| DW01-010 | Britney Spears — The Pop Princess | 7 | Light / Lightning | 2800 / 2200 | conflict_review |
| DW01-011 | Beyoncé — The Golden Empress | 8 | Fire / Water | 3300 / 2900 | recovered_draft |
| DW01-012 | Lady Gaga — Mother Monster | — | — | — / — | recovered_draft |
| DW01-013 | Ella Fitzgerald — The First Lady of Song | 6 | Spirit / Wind | 2200 / 2600 | recovered_draft |
| DW01-014 | Billie Holiday — Lady Day | 5 | Shadow / Spirit | 1900 / 2400 | recovered_draft |
| DW01-015 | Nina Simone — The High Priestess | — | — | — / — | recovered_draft |
| DW01-016 | Etta James — The Soul Flame | 6 | Fire / Spirit | 2300 / 1700 | recovered_draft |
| DW01-017 | Diana Ross — The Supreme | — | — | — / — | recovered_draft |
| DW01-018 | Donna Summer — Queen of Disco | 5 | Lightning / Light | 2200 / 1800 | recovered_draft |
| DW01-019 | Janis Joplin — The Wild Soul | 4 | Fire / Wind | 1900 / 1000 | recovered_draft |
| DW01-020 | Patsy Cline — The Heartbroken Angel | 4 | Earth / Water | 1400 / 2000 | conflict_review |
| DW01-021 | Barbra Streisand — The Timeless Voice | 6 | Time / Spirit | 2400 / 2700 | recovered_draft |
| DW01-022 | Gloria Gaynor — The Survivor | 4 | Earth / Light | 1600 / 1900 | recovered_draft |
| DW01-023 | Cyndi Lauper — The Queen of Chaos | 5 | Chaos / Lightning | 2100 / 1700 | recovered_draft |
| DW01-024 | Pat Benatar — The Heartbreaker | 6 | Fire / Lightning | 2500 / 1800 | recovered_draft |
| DW01-025 | Annie Lennox — The Dream Weaver | 6 | Chaos / Time | 2300 / 2500 | recovered_draft |
| DW01-026 | Bonnie Tyler — The Eclipse Queen | 5 | Fire / Shadow | 2400 / 1600 | recovered_draft |
| DW01-027 | Janet Jackson — Commander of Rhythm | 7 | Earth / Lightning | 2900 / 2500 | recovered_draft |
| DW01-028 | Kate Bush — The Mystic Oracle | 6 | Spirit / Time | 2000 / 2700 | recovered_draft |
| DW01-029 | — | — | — | — / — | unresolved |
| DW01-030 | Belinda Carlisle — The Heavenly Heart | 4 | Light / Wind | 1600 / 1800 | recovered_draft |
| DW01-031 | — | — | — | — / — | unresolved |
| DW01-032 | Kim Wilde — The Neon Rebel | 4 | Lightning / Fire | 1700 / 1400 | recovered_draft |
| DW01-033 | Alanis Morissette — The Wrathful Soul | 6 | Fire / Spirit | 2500 / 1900 | recovered_draft |
| DW01-034 | Shania Twain — The Wild Queen | 7 | Earth / Fire | 2800 / 2400 | recovered_draft |
| DW01-035 | Gwen Stefani — The Riot Princess | 5 | Chaos / Lightning | 2200 / 1700 | recovered_draft |
| DW01-036 | Lauryn Hill — The Soul Prophet | 7 | Spirit / Earth | 2600 / 2800 | recovered_draft |
| DW01-037 | Toni Braxton — The Broken Heart | 6 | Water / Shadow | 2200 / 2600 | recovered_draft |
| DW01-038 | Björk — The Architect of Reality | 6 | Chaos / Time | 2100 / 2800 | recovered_draft |
| DW01-039 | Dolores O’Riordan — The Banshee | 6 | Spirit / Wind | 2400 / 2100 | recovered_draft |
| DW01-040 | Aaliyah — The Silent Angel | 5 | Shadow / Wind | 2000 / 2300 | recovered_draft |
| DW01-041 | Missy Elliott — The Rhythm Alchemist | 6 | Lightning / Chaos | 2500 / 2200 | recovered_draft |
| DW01-042 | Sarah McLachlan — The Celestial Guardian | 5 | Light / Spirit | 1700 / 2600 | recovered_draft |
| DW01-043 | Christina Aguilera — The Voice of Rebellion | 8 | Fire / Spirit | 3200 / 2600 | recovered_draft |
| DW01-044 | P!nk — The Unbreakable | 7 | Fire / Lightning | 2900 / 2400 | recovered_draft |
| DW01-045 | Rihanna — The Storm Empress | 8 | Water / Lightning | 3100 / 2800 | recovered_draft |
| DW01-046 | Avril Lavigne — The Fallen Rebel | 5 | Shadow / Chaos | 2200 / 1800 | recovered_draft |
| DW01-047 | Amy Lee — The Fallen Seraph | 7 | Shadow / Spirit | 2700 / 3000 | recovered_draft |
| DW01-048 | Alicia Keys — The Keeper of Harmony | 7 | Earth / Spirit | 2600 / 2900 | recovered_draft |
| DW01-049 | Kelly Clarkson — The Breakaway Valkyrie | 6 | Wind / Fire | 2500 / 2100 | recovered_draft |
| DW01-050 | Nelly Furtado — The Shapeshifter | 5 | Wind / Chaos | 2100 / 2000 | recovered_draft |
| DW01-051 | Amy Winehouse — The Midnight Soul | 6 | Shadow / Time | 2400 / 2500 | recovered_draft |
| DW01-052 | Fergie — The Duchess of Gold | 5 | Light / Lightning | 2300 / 1700 | recovered_draft |
| DW01-053 | Adele — The Sovereign of Sorrow | 8 | Water / Spirit | 3000 / 3200 | recovered_draft |
| DW01-054 | Taylor Swift — The Mistress of Eras | 8 | Time / Chaos | 3200 / 2800 | recovered_draft |
| DW01-055 | Katy Perry — The Prism Pharaoh | 7 | Light / Fire | 2800 / 2500 | recovered_draft |
| DW01-056 | Ariana Grande — The Lunar Enchantress | 7 | Shadow / Light | 2700 / 2600 | recovered_draft |
| DW01-057 | Nicki Minaj — The Queen of Chaos | 7 | Chaos / Lightning | 2900 / 2300 | recovered_draft |
| DW01-058 | Miley Cyrus — The Reckoning | 6 | Fire / Earth | 2700 / 2000 | recovered_draft |
| DW01-059 | Lana Del Rey — The Eternal Dream | 6 | Time / Shadow | 2300 / 2700 | recovered_draft |
| DW01-060 | Sia — The Faceless Oracle | 6 | Spirit / Light | 2400 / 2800 | recovered_draft |
| DW01-061 | Demi Lovato — The Heart of Steel | 6 | Earth / Lightning | 2600 / 2400 | recovered_draft |
| DW01-062 | Lorde — The Crownless Queen | 5 | Shadow / Earth | 2100 / 2400 | recovered_draft |
| DW01-063 | Billie Eilish — The Nightmare Weaver | 8 | Shadow / Spirit | 2800 / 3100 | proposed |
| DW01-064 | Olivia Rodrigo | — | — | — / — | proposed |
| DW01-065 | Dua Lipa | — | — | — / — | proposed |
| DW01-066 | Sabrina Carpenter | — | — | — / — | proposed |
| DW01-067 | Chappell Roan | — | — | — / — | proposed |
| DW01-068 | Doja Cat | — | — | — / — | proposed |
| DW01-069 | SZA | — | — | — / — | proposed |
| DW01-070 | Tate McRae | — | — | — / — | proposed |
| DW01-071 | Tyla | — | — | — / — | proposed |
| DW01-072 | Gracie Abrams | — | — | — / — | proposed |
| DW01-142 | Whitney Houston — Goddess of the Voice | — | Spirit / Water | 5000 / 4500 | recovered_draft |
| DW01-143 | Madonna — Goddess of Reinvention | — | Light / Lightning | 4800 / 4000 | recovered_draft |
| DW01-144 | — | — | — | — / — | unresolved |
| DW01-145 | Right Arm of the Forbidden One | — | — | 500 / 200 | recovered_draft |
| DW01-146 | Head of the Forbidden One | — | — | 1000 / 1000 | recovered_draft |
| DW01-147 | Right Leg of the Forbidden One | — | — | 400 / 300 | recovered_draft |
| DW01-148 | Left Arm of the Forbidden One | — | — | 200 / 500 | recovered_draft |
| DW01-149 | Left Leg of the Forbidden One | — | — | 300 / 400 | recovered_draft |
| DW01-150 | Primadonna — The Unchained | — | — | ∞ / ∞ | conflict_review |

### Recovered ability register

#### DW01-001 — Whitney Houston

- When a Song is activated, gain 500 ATK until end of turn (early version); tribute 1 Spirit or Water Diva. Later artwork changes effects; review.

#### DW01-002 — Madonna

- Copy one Diva effect on field until end of turn
- Special Summon a Diva from GY; it cannot attack this turn
- If no other Diva controlled, gain 700 ATK

#### DW01-003 — Aretha Franklin

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-004 — Tina Turner

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-005 — Mariah Carey

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-006 — Céline Dion

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-007 — Cher

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-008 — Dolly Parton

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-009 — Stevie Nicks

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-010 — Britney Spears

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-011 — Beyoncé

- Gain 1000 ATK this turn
- Protect one controlled Diva from effect destruction this turn
- Search a Song or Stage
- During End Phase return a Diva from GY to hand

#### DW01-012 — Lady Gaga

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-013 — Ella Fitzgerald

- If controlling a Song, gain 600 ATK this turn
- Search Jazz or Classic Song
- When Song activated, increase one Diva DEF by 800 this turn

#### DW01-014 — Billie Holiday

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-015 — Nina Simone

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-016 — Etta James

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-017 — Diana Ross

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-018 — Donna Summer

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-019 — Janis Joplin

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-020 — Patsy Cline

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-021 — Barbra Streisand

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-022 — Gloria Gaynor

- Banish a GY card instead of destruction of allied Diva
- Recover Diva from GY to hand
- If controlling Disco or Dance Diva, gain 700 ATK this turn and Special Summon Level 4 or lower Diva from hand

#### DW01-023 — Cyndi Lauper

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-024 — Pat Benatar

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-025 — Annie Lennox

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-026 — Bonnie Tyler

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-027 — Janet Jackson

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-028 — Kate Bush

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-030 — Belinda Carlisle

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-032 — Kim Wilde

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-033 — Alanis Morissette

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-034 — Shania Twain

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-035 — Gwen Stefani

- Negate and banish opposing Trap
- Randomly negate opposing effect or prevent damage from it
- When allied Chaos or Lightning card destroys Diva in battle, search Song

#### DW01-036 — Lauryn Hill

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-037 — Toni Braxton

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-038 — Björk

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-039 — Dolores O’Riordan

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-040 — Aaliyah

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-041 — Missy Elliott

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-042 — Sarah McLachlan

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-043 — Christina Aguilera

Signature: Fighter.

- Fighter: allied Diva gains 1000 ATK until End Phase and battle destruction protection this turn
- Break the Chains: negate opposing face-up card until End Phase
- Rebel’s Roar: when allied Diva destroyed outside Damage Step, Special Summon differently named Diva from GY, effects negated until End Phase

#### DW01-044 — P!nk

Signature: So What.

- So What: at 2000 or less LP gain 1000 ATK until End Phase and battle protection
- Unbreakable Spirit: pay 1000 LP instead of destruction
- Raise the Ceiling: attack twice during Battle Phase

#### DW01-045 — Rihanna

Signature: Umbrella.

- Review: Protection and storm attacks; Thunder & Rain should require another allied Water or Lightning Diva.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-046 — Avril Lavigne

Signature: Complicated.

- Review: Trap disruption and negation; Rebel Strike should negate activation before destruction.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-047 — Amy Lee

Signature: Bring Me to Life.

- Review: Resurrection and graveyard manipulation; Haunted Echo terminology and triggered Fallen Seraph need review.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-048 — Alicia Keys

Signature: No One.

- No One: target allied Diva, heal 1000 LP and protect from battle destruction this turn
- Harmony: all allied Divas gain 500 ATK/DEF until End Phase
- Keeper’s Blessing: with two or more different element Divas, Special Summon Level 5 or lower Diva from GY

#### DW01-049 — Kelly Clarkson

Signature: Stronger.

- Stronger: if targeted by attack or effect this turn, gain 1000 ATK until End Phase
- Breakaway: remove restriction or negate effect preventing allied Diva attacking this turn
- Valkyrie’s Return: if destroyed, Special Summon self next Standby Phase

#### DW01-050 — Nelly Furtado

Signature: I’m Like a Bird.

- Review: Element switching and evasion; clarify one or both elements and include all ten.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-051 — Amy Winehouse

Signature: Back to Black.

- Back to Black: place Midnight Counter on opposing Diva; destroy at opponent next End Phase
- Soul Revival: sacrifice Diva to revive destroyed allied Diva
- Time After Time: once per duel recover Diva from GY to hand and gain 500 ATK/DEF

#### DW01-052 — Fergie

Signature: Glamorous.

- Review: Resource generation and Song combos; Gold Rush activation limit.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-053 — Adele

Signature: Rolling in the Deep.

- Rolling in the Deep: opposing Diva loses 1000 ATK/DEF until End Phase; banish instead if destroyed this turn
- Sovereign’s Embrace: prevent allied Diva destruction and heal 1000 LP
- Soul Revival: once per duel revive Diva, effects negated until end of next turn

#### DW01-054 — Taylor Swift

Signature: Reputation.

- Reputation: negate opposing Diva until End Phase and gain 800 ATK
- Eras Shift: once per duel change to any two elements until end of turn
- Time Rewind: return self to hand instead of destruction then Special Summon Diva from hand; printed ignores restrictions, flagged

#### DW01-055 — Katy Perry

Signature: Dark Horse.

- Dark Horse: banish opposing Diva until End Phase
- Prism Power: gain 500 ATK per distinct controlled element, max 1500, until end of turn
- Pharaoh’s Light: destroy Spell or Trap then search Prism or Diva

#### DW01-056 — Ariana Grande

Signature: Dangerous Woman.

- Review: Illusion and negation; Moonlight Encore must respect summoning restrictions; specify ATK duration.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-057 — Nicki Minaj

Signature: Super Bass.

- Super Bass: attack twice, gain 300 ATK per attack
- Alternate Persona: summon Roman, Barbie or Onika token, Level 4, 1500/1000; one each, unique effects undefined
- Chaos Remix: once per duel shuffle GY card into deck then random +800 ATK, negate opponent effect, or draw two

#### DW01-058 — Miley Cyrus

Signature: Wrecking Ball.

- Review: Destroy barriers; Break the Walls wording and monster terminology.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-059 — Lana Del Rey

Signature: Summertime Sadness.

- Summertime Sadness: revive Diva with halved ATK until end of next turn
- Dream State: negate face-up card until end of opponent next turn
- Eternal Replay: once per duel return GY or banished Diva to bottom of deck then draw one

#### DW01-060 — Sia

Signature: Titanium.

- Titanium: protect allied Diva from effect destruction until end of opponent next turn
- Hidden Identity: negate Spell or Trap activation and banish
- Echoes: once per duel banish self from GY instead of allied Diva destruction

#### DW01-061 — Demi Lovato

Signature: Heart Attack.

- Heart Attack: protect targeted Diva from battle and effect destruction until end of next turn
- Counter Strike: negate opposing effect targeting allied Diva and deal 800 damage
- Stronger Now: after surviving battle gain 500 ATK until end of turn

#### DW01-062 — Lorde

Signature: Royals.

- Royals: opposing face-up Diva loses 600 ATK and cannot gain ATK until end of next turn
- Outsider: opponent cannot target controlled Divas with effects this turn
- Crownless: if no higher-level allied Diva, gain 600 ATK/DEF until end of turn

#### DW01-063 — Billie Eilish

Signature: Bad Guy.

- Review: Nightmare sorceress with spectral creatures in inverted dream world; proposed only.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-064 — Olivia Rodrigo

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-065 — Dua Lipa

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-066 — Sabrina Carpenter

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-067 — Chappell Roan

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-068 — Doja Cat

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-069 — SZA

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-070 — Tate McRae

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-071 — Tyla

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-072 — Gracie Abrams

- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

#### DW01-142 — Whitney Houston

- Eternal Note: destroy all opposing Traps OR revive Diva OR all allied Divas gain 500 ATK this turn
- Summoning: Tribute 3 Spirit Divas

#### DW01-143 — Madonna

- Transform: set ATK or DEF to 5000 this turn
- Mirror Stage: Special Summon Diva from Hall of Fame
- Style Shift: unaffected by opponent Traps this turn
- Summoning: Tribute 3 Light or Lightning Divas

#### DW01-145 — Right Arm of the Forbidden One

- Earlier numbered artwork: control all five pieces to summon Primadonna from hand or deck. Latest art has no rules text. Exact win trigger unresolved.

#### DW01-146 — Head of the Forbidden One

- Earlier numbered artwork: control all five pieces to summon Primadonna from hand or deck. Latest art has no rules text. Exact win trigger unresolved.

#### DW01-147 — Right Leg of the Forbidden One

- Earlier numbered artwork: control all five pieces to summon Primadonna from hand or deck. Latest art has no rules text. Exact win trigger unresolved.

#### DW01-148 — Left Arm of the Forbidden One

- Earlier numbered artwork: control all five pieces to summon Primadonna from hand or deck. Latest art has no rules text. Exact win trigger unresolved.

#### DW01-149 — Left Leg of the Forbidden One

- Earlier numbered artwork: control all five pieces to summon Primadonna from hand or deck. Latest art has no rules text. Exact win trigger unresolved.

#### DW01-150 — Primadonna

- Review: Latest purple-gold art shows infinity stats. Earlier standalone 3800/3200 version and 4000/3500 variant are not resolved; five-piece assembly is intended.
- Exact normalized effects not recovered; see raw artwork transcription in JSON if available.

## 7. Special mechanics and conflict log

- Forbidden pieces: latest art uses purple/gold chains, treble clef, Divine/Forbidden label and no text. Stats Head 1000/1000, Right Arm 500/200, Left Arm 200/500, Right Leg 400/300, Left Leg 300/400. Individual numbered earlier prints identify Right Arm 145, Right Leg 147, Left Arm 148, Left Leg 149; Head 146 is inferred remaining slot. An earlier composite has different numbering; confirm before locking. Primadonna 150 latest art infinite stats; older standalone 3800/3200 with one Shadow or Spirit tribute and alternative 4000/3500 version. Do not mix these rules.
- Tina Turner: user explicitly said Level 8 already done. Earlier master roster places Tina 004 and Britney 010; generated Tina 010 and 010L8 conflict. Keep variant records, do not count extra slots or overwrite Britney. Whitney 020 alternate conflicts with Patsy Cline 020. Whitney 001 early and later effects differ. Lorde second version preferred; Sia first version recommended. Some artists repeat across Legendary and Divine forms intentionally; ordinary duplicate roster check still needed.
- Divine Whitney: tribute three Spirit Divas; 5000/4500. Divine Madonna: tribute three Light or Lightning Divas; 4800/4000. Third goddess not recovered. Level not confirmed. Hall of Fame zone undefined.
- Fusion: propose recipes with specific card IDs or element/level predicates, materials sent to GY, extra deck result. Ascension: propose upgrade using named base and requirement; preserve instance history and define what happens to attached cards. Neither recipe list nor exact rules recovered.
- Nicki tokens Roman, Barbie, Onika: one of each; Level 4 1500/1000; unique effects not yet defined. Chaos Remix random outcomes; prior suggestion six-sided die with two faces per outcome, needs approval.
- Amy Winehouse Midnight Counter; define counter persistence and removal. P!nk replacement effect needs one activation per turn. Taylor Time Rewind and Ariana Moonlight Encore printed bypass restrictions, flagged for removal. Alicia diversity condition needs precision. Katy search scope, Fergie Gold Rush, Christina revival and all special summoning restrictions need balancing. Lana revival duration and Sia reaction timing need testing.

## 8. Gameplay examples (prototype assumptions)

1. Tribute summon: player controls two eligible Divas and has Level 8 Adele in hand. Tribute both to GY, place Adele in open Diva zone, consume normal summon. If card-specific restrictions apply, validate them first.
2. Attack: Adele 3000 ATK attacks Lorde 2100 ATK in attack position. Lorde destroyed, opponent loses 900 Fame (8000 → 7100). If Lorde in defense with 2400 DEF, destroy her but no Fame damage under default rules.
3. Effect: Lorde’s Royals reduces opposing Adele from 3000 to 2400 ATK and blocks gains until end of Lorde controller’s next turn. Track expiry by player and phase; do not change base stats.
4. Reaction: a destruction Song targets allied Diva; Sia’s Titanium protection already active prevents effect destruction. If Hidden Identity is chosen as a response instead, negate activation and banish Song, consuming shared effect allowance. Exact timing pending review.
5. Forbidden: player controls all five distinct pieces. If proposed field-assembly flag is enabled, server validates IDs and declares alternate win, plays Primadonna cinematic. Otherwise no automatic victory until rule approved.
6. Empty deck: mandatory draw with no cards ends duel under proposed deck-out rule; voluntary search failure does not.

## 9. Visual and UX direction

Established visual language: ornate gold filigree, electric blue/purple holographic borders for regular Divas, cinematic saturated fantasy artwork, gold serif names, subtitle, two circular element icons, red/gold level stars, parchment effect panel, crown watermark, ATK/DEF plaque, ID and Generation I footer. Divine/Forbidden variants use premium purple/gold and chained treble-clef motifs. Use official element chart, not ad hoc icons. Avoid repeating legendary microphone/outstretched-hand pose for era cards. Distinct environments, full-body poses, mythological companions, weapons and artifacts. 2010s examples: submerged Adele throne; Taylor portals and serpent; Katy sphinx; Ariana crescent moon; Nicki alternate personas; Miley wrecking ball; Lana vintage convertible; Sia marionettes; Demi forge; Lorde discarded crowns. 2020s Billie inverted nightmare world is proposed.

For browser, render card frame, labels, stars, icons and rules text from data rather than baking text into art. Use separate art assets, accessible contrast, zoomable cards, keyboard and touch support, reduced motion setting. Responsive battlefield with five Diva and five support slots per side, Stage, deck/GY/banished, Fame and turn indicators. Menu: online duel, solo duel, deck builder, collection, booster packs, tournaments, how to play. Art filenames in JSON are source references only; create a licensed asset manifest before deployment. No original image bundle included.

## 10. Browser architecture and multiplayer (proposal)

- TypeScript shared deterministic rules engine, React or equivalent UI, Node server with WebSocket transport, database for accounts/decks/collections, static asset hosting. Framework choices are replaceable. Start local single-player; then private room codes. No dependency on a particular AI vendor.
- Authoritative server validates all actions, ownership, phase, costs, targets, effect usage and deck legality. Clients send intents, never state mutations. Private hand/deck redaction; opponent sees counts and public zones only. Server RNG for shuffle/random effects, seeded replay logs with private seeds withheld until safe. No client-side hidden state leakage.
- GameState: match ID, ruleset version, card database version, turn number, active player, phase, priority, pending chain, RNG state, players, public log, outcome. PlayerState: Fame, hand, deck, extra deck, GY, banished, field slots, counters, summon allowance, effect usage. CardInstance: unique instance ID, definition ID, owner, controller, zone, position, face-up, modifiers, counters, attack count, summon history. Never mutate base definition.
- Action envelope: matchId, actionId, expectedRevision, type, actor (server-derived), payload. Actions: draw, summon, set, tributeSummon, specialSummon, changePosition, activateEffect, chooseTarget, declareAttack, passPriority, advancePhase, concede. Server returns revision, public/private projections, events and legal actions. Reject stale/duplicate actions; idempotent retry.
- Reconnect using authenticated session and snapshot plus events. Proposed 60-second reconnect grace, configurable turn timer; timeout policy pending. Matchmaking/ranked later. Prevent abuse with rate limits, sanitized chat, authorization and logs. Store deck revisions and immutable ruleset versions for replays.
- Card JSON is a catalog, not executable scripting. Effects have text and null operations; implement a reviewed DSL or registered handler IDs for conditions, costs, target selectors, operations and expiry. Never eval card text. Unknown effects must fail closed. Build automated tests for each card, combat, timing, zone capacity, hidden info, reconnect and alternate wins.

## 11. Delivery plan and acceptance tests

Alpha 0.1: approve baseline rules; choose a small verified pool; normalize effects and create enough low-level units and support cards for two legal decks; local player vs AI; automatic combat and turn progression; card inspection and logs. Until enough approved cards exist, use a separate sandbox ruleset with explicitly labeled test decks, not a claimed legal Generation I deck. Alpha 0.2: private multiplayer, room codes, reconnect, server validation. Alpha 0.3: deck builder and full catalog. Beta: remaining support, Divine/Forbidden, Fusion/Ascension, balance and accessibility. Release: collection, booster packs, ranked, tournaments, animation and audio only after rights review.

Acceptance: same seed/actions produce identical results; invalid summons rejected without consuming resources; effect usage and expiry correct; attack/defense calculations verified; private cards never transmitted to opponent; no duplicate IDs; missing card fields blocked; disconnect recovery preserves match; game over stops actions; versioned replay reproduces outcome. Test card-specific interactions before enabling cards.

## 12. Unresolved decisions / next developer questions

Priority 0: recover missing card art and exact effects; confirm Tina/Britney/Whitney IDs, third goddess, Forbidden numbering and win trigger; confirm Fame vs Life Points; approve summoning rules, opening hand, first turn, deck limits, copy limits and effect timing. Priority 1: define Hall of Fame, audience control (or remove), elemental interactions, card-specific tribute exceptions, Fusion/Ascension, Album and support split; finalize 2020s roster; reconcile all printed effect text. Priority 2: rarity, booster odds, progression, matchmaking, timers, monetization, licensing, accessibility, card frame consistency. No claim that any of these are settled.

## 13. Future expansion ideas

Proposed: genre archetypes (rock, soul, disco, pop, jazz), international eras, new Stages and Albums, artist-specific Fusion/Ascension, solo campaigns, cooperative boss duels, seasonal tournaments, cosmetic card backs and alternate artwork. Keep expansions compatible with versioned rules and avoid pay-to-win. No new card counts committed.

## 14. Rights and publication

Private fan prototype and public commercial release are different. Real singer names/likenesses, music, lyrics, trademarks and artwork may require permissions; obtain jurisdiction-specific legal advice before public distribution or monetization. Do not bundle recordings or lyric quotes without clearance. Consider fictional original Divas for public release. The JSON omits intentional flavor-quote fields; raw historical artwork transcriptions may still contain them and must not be shipped as game content.

## 15. Instructions to the next AI/developer

Read this document and companion JSON together. Preserve established decisions and IDs; never promote a proposal to canon without creator approval. Do not fill nulls with guessed facts. Use source artwork references to verify transcriptions; ask for missing originals. Resolve conflict log before deck building. Maintain a changelog and schema version, separate draft and approved effects, write tests before enabling cards. Start with rules engine and small playable sandbox, not a monetized full game. Report blockers and assumptions at every milestone.
