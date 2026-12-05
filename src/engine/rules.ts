// Every value here is a PROTOTYPE PROPOSAL (see DECISIONS.md), not a finalized DIVA WARS rule.
// Change them per match via createGame({ config }) instead of editing engine logic.

export const RULESET_VERSION = 'alpha-0.1-sandbox';

export interface RulesConfig {
  startingFame: number;
  openingHand: number;
  handLimit: number;
  divaZones: number;
  deckMin: number;
  deckMax: number;
  maxCopies: number;
  normalSummonsPerTurn: number;
  attacksPerTurn: number;
  firstPlayerSkipsDraw: boolean;
  firstPlayerSkipsBattle: boolean;
  /** Tribute table: first row whose maxLevel >= card level applies. */
  tributeTable: { maxLevel: number; tributes: number }[];
  /** Disabled until the designer approves the Forbidden win trigger. Not implemented in Alpha 0.1. */
  forbiddenVictory: false;
}

export const DEFAULT_RULES: RulesConfig = {
  startingFame: 8000,
  openingHand: 5,
  handLimit: 6,
  divaZones: 5,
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
    { maxLevel: 99, tributes: 2 },
  ],
  forbiddenVictory: false,
};

export function tributesRequired(level: number, config: RulesConfig): number {
  const row = config.tributeTable.find((r) => level <= r.maxLevel);
  return row ? row.tributes : Infinity;
}
