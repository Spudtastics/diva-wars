// Values follow the approved baseline in Official Rulebook v1.0 (design-archive/v2.0-handoff/) where it
// covers them; anything else is a prototype proposal (see DECISIONS.md).
// Change them per match via createGame({ config }) instead of editing engine logic.

export const RULESET_VERSION = 'alpha-0.2.1-rulebook-v1.0';

export interface RulesConfig {
  startingFame: number;
  openingHand: number;
  handLimit: number;
  divaZones: number;
  supportZones: number;
  deckMin: number;
  deckMax: number;
  maxCopies: number;
  normalSummonsPerTurn: number;
  attacksPerTurn: number;
  firstPlayerSkipsDraw: boolean;
  firstPlayerSkipsBattle: boolean;
  /** Tribute table: first row whose maxLevel >= card level applies. Levels above the last row cannot be Normal Summoned. */
  tributeTable: { maxLevel: number; tributes: number }[];
  /** Disabled until the designer approves the Forbidden win trigger. Not implemented in Alpha 0.1. */
  forbiddenVictory: false;
}

export const DEFAULT_RULES: RulesConfig = {
  startingFame: 8000,
  openingHand: 5,
  handLimit: 7,
  divaZones: 5,
  supportZones: 5,
  deckMin: 40,
  deckMax: 60,
  maxCopies: 3,
  normalSummonsPerTurn: 1,
  attacksPerTurn: 1,
  firstPlayerSkipsDraw: true,
  firstPlayerSkipsBattle: true,
  tributeTable: [
    { maxLevel: 4, tributes: 0 },
    { maxLevel: 6, tributes: 1 },
    { maxLevel: 8, tributes: 2 },
    { maxLevel: 10, tributes: 3 },
    // Levels 11–12 need a special procedure (Rulebook §5), not implemented.
  ],
  forbiddenVictory: false,
};

export function tributesRequired(level: number, config: RulesConfig): number {
  const row = config.tributeTable.find((r) => level <= r.maxLevel);
  return row ? row.tributes : Infinity;
}
