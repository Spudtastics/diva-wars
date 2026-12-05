// Pure data types for the DIVA WARS rules engine. No UI or platform imports allowed in src/engine.

export const ELEMENTS = [
  'fire', 'water', 'earth', 'wind', 'light', 'shadow', 'lightning', 'spirit', 'time', 'chaos',
] as const;
export type Element = (typeof ELEMENTS)[number];

export type PlayerId = 0 | 1;
export type Phase = 'draw' | 'standby' | 'main1' | 'battle' | 'main2' | 'end';
export const PHASES: Phase[] = ['draw', 'standby', 'main1', 'battle', 'main2', 'end'];
export type Zone = 'deck' | 'hand' | 'field' | 'gy';
export type Position = 'attack' | 'defense';

export interface CardDef {
  id: string;
  name: string;
  title: string;
  type: 'diva';
  level: number;
  elements: Element[];
  atk: number;
  def: number;
  /** Alpha 0.1 supports no effects; any card with effects is rejected (fail closed). */
  effects: unknown[];
  sandbox: boolean;
  enabled: boolean;
}

export interface CardInstance {
  iid: string;
  /** Definition ID, or HIDDEN in a projected view when the viewer may not see it. */
  defId: string;
  owner: PlayerId;
  zone: Zone;
  position: Position;
  faceUp: boolean;
  summonedTurn: number | null;
  positionChangedTurn: number | null;
  attacksThisTurn: number;
}

export interface PlayerState {
  name: string;
  fame: number;
  deck: string[];
  hand: string[];
  gy: string[];
  /** Diva zones; null = empty. */
  field: (string | null)[];
  normalSummonsUsed: number;
}

export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  /** Owner-only version of the entry (e.g. names the drawn card). Stripped by projectState. */
  private?: { player: PlayerId; text: string };
}

export type OutcomeReason = 'fame' | 'deck-out' | 'concede';
export interface Outcome {
  winner: PlayerId | null; // null = draw
  reason: OutcomeReason;
}

export interface GameState {
  matchId: string;
  rulesetVersion: string;
  config: import('./rules.ts').RulesConfig;
  rng: number;
  revision: number;
  turn: number;
  activePlayer: PlayerId;
  phase: Phase;
  pending: null | { type: 'discard'; player: PlayerId };
  players: [PlayerState, PlayerState];
  cards: Record<string, CardInstance>;
  defs: Record<string, CardDef>;
  log: LogEntry[];
  outcome: Outcome | null;
}

export type Action =
  | { type: 'normalSummon'; card: string; tributes: string[]; position: 'attack' | 'set' }
  | { type: 'changePosition'; card: string }
  | { type: 'flipSummon'; card: string }
  | { type: 'declareAttack'; attacker: string; target: string | null }
  | { type: 'nextPhase' }
  | { type: 'endTurn' }
  | { type: 'discard'; card: string }
  | { type: 'concede' };

/** What a client sends. In multiplayer the server sets `actor` from the session, never the client. */
export interface ActionEnvelope {
  actor: PlayerId;
  action: Action;
  expectedRevision?: number;
}

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string; state: GameState };
