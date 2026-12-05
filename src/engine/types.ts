// Pure data types for the DIVA WARS rules engine. No UI or platform imports allowed in src/engine.

export const ELEMENTS = [
  'fire', 'water', 'earth', 'wind', 'light', 'shadow', 'lightning', 'spirit', 'time', 'chaos',
] as const;
export type Element = (typeof ELEMENTS)[number];

export type PlayerId = 0 | 1;
export type Phase = 'draw' | 'standby' | 'main1' | 'battle' | 'main2' | 'end';
export const PHASES: Phase[] = ['draw', 'standby', 'main1', 'battle', 'main2', 'end'];
export type Zone = 'deck' | 'hand' | 'field' | 'gy' | 'support' | 'stage';
export type Position = 'attack' | 'defense';

export type CardType = 'diva' | 'song' | 'trap' | 'album' | 'stage';

export interface CardDef {
  id: string;
  name: string;
  title: string;
  type: CardType;
  /** Songs and Traps only. */
  subtype?: 'standard' | 'quick';
  /** Support cards: 0. */
  level: number;
  elements: Element[];
  atk: number;
  def: number;
  /** Diva abilities: none are supported (the starter kit disables them); must be empty. */
  effects: unknown[];
  /** Support cards: id of a registered effect handler (src/engine/effects.ts). Unknown ids fail closed. */
  effect?: string;
  /** Rules text shown on the card, verbatim from the source document. */
  text?: string;
  provisional?: boolean;
  sandbox: boolean;
  enabled: boolean;
}

/** A temporary stat change from a resolved effect. Expires at the End Phase of turn `until`. */
export interface StatMod {
  atk: number;
  def: number;
  until: number;
  /** Controller of the effect that applied it (Lemonade's Freedom removes opposing reductions). */
  by: PlayerId;
  source: string;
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
  /** Support zone: the turn it was Set face-down (Traps cannot be activated that turn). */
  setTurn?: number | null;
  /** Album: current track (1–3). Stage: 1 once its activation resolved. 0 or absent: not active yet. */
  track?: number;
  /** Album: turn the track last advanced. */
  advancedTurn?: number;
  mods?: StatMod[];
  /** Prevent the first battle destruction during this turn (Stronger on Kelly Clarkson). */
  shieldTurn?: number;
  /** "First time it destroys an opposing Diva by battle this turn, inflict N FP." */
  burns?: { amount: number; turn: number; by: PlayerId; used: boolean; source: string }[];
  /** Cannot be Tributed during this turn (Since U Been Gone). */
  noTributeTurn?: number;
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
  /** Support zones; null = empty. */
  support: (string | null)[];
  stage: string | null;
  /** Once-per-turn keys used this turn (card names, "<name>:II", "<name>:ability", ...). */
  used: string[];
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
  pending:
    | null
    | { type: 'discard'; player: PlayerId }
    | { type: 'standby'; player: PlayerId }
    /** A "may" choice during chain resolution; options are card instance ids. */
    | { type: 'choose'; player: PlayerId; kind: 'special-summon' | 'return-to-hand'; options: string[] };
  /** Activated effects waiting to resolve, first link first (resolves last-in first-out). */
  chain: ChainLink[];
  /** True while the chain is resolving (no new activations). */
  resolving: boolean;
  /** Open response window: who may respond, consecutive passes, and the event that opened it. */
  window: null | { priority: PlayerId; passes: number; event: GameEvent | null };
  /** A declared attack waiting for its response window to close. */
  battle: null | { attacker: string; target: string | null; negated: boolean; endPhase?: boolean };
  /** Attack declarations so far in this Battle Phase (No More Tears needs a second one). */
  declarations: number;
  players: [PlayerState, PlayerState];
  cards: Record<string, CardInstance>;
  defs: Record<string, CardDef>;
  log: LogEntry[];
  outcome: Outcome | null;
}

export interface ChainLink {
  player: PlayerId;
  /** Card instance that was activated (the Song/Trap/Album/Stage). */
  source: string;
  /** Effect handler id, with an optional part for Album tracks / Stage abilities. */
  effect: string;
  part?: 'activate' | 'II' | 'ability';
  targets: string[];
  negated: boolean;
}

export type GameEvent =
  | { kind: 'summon'; player: PlayerId; card: string }
  | { kind: 'attack'; player: PlayerId; attacker: string; target: string | null; nth: number }
  | { kind: 'destroyed'; players: PlayerId[] };

export type Action =
  | { type: 'normalSummon'; card: string; tributes: string[]; position: 'attack' | 'set' }
  | { type: 'changePosition'; card: string }
  | { type: 'flipSummon'; card: string }
  | { type: 'declareAttack'; attacker: string; target: string | null }
  | { type: 'nextPhase' }
  | { type: 'endTurn' }
  | { type: 'discard'; card: string }
  /** Activate a Song/Trap/Album/Stage from hand or a Set card, or an Album track II / Stage ability. */
  | { type: 'activate'; card: string; part: 'activate' | 'II' | 'ability'; targets: string[] }
  | { type: 'setSupport'; card: string }
  | { type: 'pass' }
  | { type: 'advanceAlbum'; card: string }
  | { type: 'endStandby' }
  | { type: 'choose'; card: string | null }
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
