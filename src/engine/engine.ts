import { DEFAULT_RULES, RULESET_VERSION, tributesRequired, type RulesConfig } from './rules.ts';
import { nextRandom, shuffle } from './rng.ts';
import { validateDeck } from './cards.ts';
import type {
  Action, ActionEnvelope, ActionResult, CardDef, CardInstance, GameState, PlayerId,
} from './types.ts';

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

export interface CreateGameOptions {
  seed: number;
  decks: [string[], string[]];
  names: [string, string];
  catalog: Record<string, CardDef>;
  config?: Partial<RulesConfig>;
  /** Omit to choose randomly from the seed. */
  firstPlayer?: PlayerId;
  /** Public match label. Never derive it from the seed: the seed would let a client rebuild deck order. */
  matchId?: string;
}

export function createGame(o: CreateGameOptions): GameState {
  const config: RulesConfig = { ...DEFAULT_RULES, ...o.config };
  let rng = o.seed >>> 0;
  const s: GameState = {
    matchId: o.matchId ?? 'local',
    rulesetVersion: RULESET_VERSION,
    config,
    rng,
    revision: 0,
    turn: 0,
    activePlayer: 0,
    phase: 'draw',
    pending: null,
    players: [] as unknown as GameState['players'],
    cards: {},
    defs: {},
    log: [],
    outcome: null,
  };
  let n = 0;
  for (const p of [0, 1] as PlayerId[]) {
    const errors = validateDeck(o.decks[p], o.catalog, config);
    if (errors.length) throw new Error(`${o.names[p]}'s deck is illegal: ${errors.join('; ')}`);
    let order: string[];
    [order, rng] = shuffle(o.decks[p], rng);
    // IDs assigned after shuffling so an instance id never reveals decklist order.
    const deck = order.map((defId) => {
      const iid = `c${++n}`;
      s.cards[iid] = {
        iid, defId, owner: p, zone: 'deck', position: 'attack', faceUp: false,
        summonedTurn: null, positionChangedTurn: null, attacksThisTurn: 0,
      };
      s.defs[defId] = o.catalog[defId];
      return iid;
    });
    s.players.push({
      name: o.names[p], fame: config.startingFame, deck, hand: [], gy: [],
      field: Array(config.divaZones).fill(null), normalSummonsUsed: 0,
    });
  }
  let first = o.firstPlayer;
  if (first === undefined) {
    let r: number;
    [r, rng] = nextRandom(rng);
    first = r < 0.5 ? 0 : 1;
  }
  s.rng = rng;
  log(s, `The duel begins! ${s.players[first].name} takes the stage first.`);
  for (const p of [first, other(first)]) for (let i = 0; i < config.openingHand; i++) draw(s, p, true);
  s.activePlayer = first;
  s.turn = 1;
  beginTurn(s);
  return s;
}

// ---------- legal actions ----------

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) => combinations(items.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}

export function canEnterBattle(s: GameState): boolean {
  return !(s.turn === 1 && s.config.firstPlayerSkipsBattle);
}

/** Every action `p` may take right now. applyAction accepts exactly these (canonicalized). */
export function getLegalActions(s: GameState, p: PlayerId): Action[] {
  if (s.outcome) return [];
  const out: Action[] = [{ type: 'concede' }];
  const me = s.players[p];
  if (s.pending) {
    if (s.pending.player === p) for (const card of me.hand) out.push({ type: 'discard', card });
    return out;
  }
  if (p !== s.activePlayer) return out;
  const myField = me.field.filter((x): x is string => x !== null);
  const isMain = s.phase === 'main1' || s.phase === 'main2';

  if (isMain) {
    if (me.normalSummonsUsed < s.config.normalSummonsPerTurn) {
      const empty = me.field.length - myField.length;
      for (const card of me.hand) {
        const def = s.defs[s.cards[card].defId];
        if (!def?.enabled) continue;
        const need = tributesRequired(def.level, s.config);
        if (need > myField.length || empty + need === 0) continue;
        for (const combo of combinations(myField, need)) {
          const tributes = [...combo].sort();
          out.push({ type: 'normalSummon', card, tributes, position: 'attack' });
          out.push({ type: 'normalSummon', card, tributes, position: 'set' });
        }
      }
    }
    for (const card of myField) {
      const c = s.cards[card];
      if (c.summonedTurn === s.turn || c.positionChangedTurn === s.turn) continue;
      if (!c.faceUp) out.push({ type: 'flipSummon', card });
      else if (c.attacksThisTurn === 0) out.push({ type: 'changePosition', card });
    }
  }

  if (s.phase === 'battle') {
    const targets = s.players[other(p)].field.filter((x): x is string => x !== null);
    for (const attacker of myField) {
      const c = s.cards[attacker];
      if (!c.faceUp || c.position !== 'attack' || c.attacksThisTurn >= s.config.attacksPerTurn) continue;
      if (targets.length === 0) out.push({ type: 'declareAttack', attacker, target: null });
      for (const target of targets) out.push({ type: 'declareAttack', attacker, target });
    }
  }

  if ((s.phase === 'main1' && canEnterBattle(s)) || s.phase === 'battle') out.push({ type: 'nextPhase' });
  if (isMain || s.phase === 'battle') out.push({ type: 'endTurn' });
  return out;
}

/** Canonical form: sorted keys and sorted tributes. Unknown extra fields make an action illegal. */
export function actionKey(a: Action): string {
  const norm = a.type === 'normalSummon' ? { ...a, tributes: [...a.tributes].sort() } : a;
  return JSON.stringify(norm, Object.keys(norm).sort());
}

// ---------- apply ----------

export function applyAction(state: GameState, env: ActionEnvelope): ActionResult {
  const fail = (error: string): ActionResult => ({ ok: false, error, state });
  if (state.outcome) return fail('The duel is over.');
  if (env.expectedRevision !== undefined && env.expectedRevision !== state.revision)
    return fail(`Stale action (expected revision ${env.expectedRevision}, current ${state.revision}).`);
  let key: string;
  try {
    key = actionKey(env.action);
  } catch {
    return fail('Malformed action.');
  }
  if (!getLegalActions(state, env.actor).some((a) => actionKey(a) === key))
    return fail(`Illegal action: ${env.action?.type ?? 'unknown'}.`);
  const s = structuredClone(state);
  perform(s, env.actor, env.action);
  s.revision++;
  return { ok: true, state: s };
}

function perform(s: GameState, actor: PlayerId, a: Action): void {
  const me = s.players[actor];
  const name = (iid: string) => s.defs[s.cards[iid].defId].name;
  switch (a.type) {
    case 'concede':
      log(s, `${me.name} concedes.`);
      s.outcome = { winner: other(actor), reason: 'concede' };
      return;
    case 'discard':
      me.hand.splice(me.hand.indexOf(a.card), 1);
      toGraveyard(s, a.card);
      log(s, `${me.name} discards ${name(a.card)} to the hand limit (to the Hall of Fame).`);
      if (me.hand.length <= s.config.handLimit) {
        s.pending = null;
        passTurn(s);
      }
      return;
    case 'normalSummon': {
      for (const t of a.tributes) {
        log(s, `${me.name} tributes ${name(t)}.`);
        toGraveyard(s, t);
      }
      me.hand.splice(me.hand.indexOf(a.card), 1);
      const slot = me.field.indexOf(null);
      me.field[slot] = a.card;
      const c = s.cards[a.card];
      Object.assign<CardInstance, Partial<CardInstance>>(c, {
        zone: 'field', faceUp: a.position === 'attack', position: a.position === 'attack' ? 'attack' : 'defense',
        summonedTurn: s.turn, positionChangedTurn: null, attacksThisTurn: 0,
      });
      me.normalSummonsUsed++;
      const def = s.defs[c.defId];
      if (a.position === 'attack')
        log(s, `${me.name} ${a.tributes.length ? 'tribute ' : ''}summons ${def.name} (Lv${def.level}, ${def.atk} ATK).`);
      else log(s, `${me.name} sets a Diva face-down.`, actor, `${me.name} sets ${def.name} face-down.`);
      return;
    }
    case 'changePosition': {
      const c = s.cards[a.card];
      c.position = c.position === 'attack' ? 'defense' : 'attack';
      c.positionChangedTurn = s.turn;
      log(s, `${name(a.card)} moves to ${c.position} position.`);
      return;
    }
    case 'flipSummon': {
      const c = s.cards[a.card];
      Object.assign(c, { faceUp: true, position: 'attack', positionChangedTurn: s.turn });
      log(s, `${me.name} flip summons ${name(a.card)}.`);
      return;
    }
    case 'declareAttack':
      resolveAttack(s, a.attacker, a.target);
      return;
    case 'nextPhase':
      s.phase = s.phase === 'main1' ? 'battle' : 'main2';
      log(s, s.phase === 'battle' ? 'Battle Phase.' : 'Main Phase 2.');
      return;
    case 'endTurn':
      endPhase(s);
      return;
  }
}

// ---------- turn flow ----------

function beginTurn(s: GameState): void {
  const p = s.activePlayer;
  s.phase = 'draw';
  log(s, `— Turn ${s.turn}: ${s.players[p].name} —`);
  if (!(s.turn === 1 && s.config.firstPlayerSkipsDraw) && !draw(s, p)) return;
  s.phase = 'standby'; // no scheduled effects exist in Alpha 0.1
  s.phase = 'main1';
}

function endPhase(s: GameState): void {
  s.phase = 'end';
  const me = s.players[s.activePlayer];
  if (me.hand.length > s.config.handLimit) {
    s.pending = { type: 'discard', player: s.activePlayer };
    log(s, `${me.name} must discard down to ${s.config.handLimit} cards.`);
  } else passTurn(s);
}

function passTurn(s: GameState): void {
  for (const c of Object.values(s.cards)) c.attacksThisTurn = 0;
  s.players[s.activePlayer].normalSummonsUsed = 0;
  s.activePlayer = other(s.activePlayer);
  s.turn++;
  beginTurn(s);
}

/** Returns false (and ends the duel) on a mandatory draw from an empty deck. */
function draw(s: GameState, p: PlayerId, opening = false): boolean {
  const pl = s.players[p];
  const iid = pl.deck.shift();
  if (!iid) {
    log(s, `${pl.name} cannot draw — the deck is empty!`);
    s.outcome = { winner: other(p), reason: 'deck-out' };
    return false;
  }
  pl.hand.push(iid);
  s.cards[iid].zone = 'hand';
  if (!opening) log(s, `${pl.name} draws a card.`, p, `${pl.name} draws ${s.defs[s.cards[iid].defId].name}.`);
  return true;
}

// ---------- combat ----------

function resolveAttack(s: GameState, attackerId: string, targetId: string | null): void {
  const a = s.cards[attackerId];
  const ad = s.defs[a.defId];
  const me = a.owner;
  const opp = other(me);
  a.attacksThisTurn++;
  if (targetId === null) {
    log(s, `${ad.name} attacks directly!`);
    damage(s, opp, ad.atk);
  } else {
    const t = s.cards[targetId];
    const td = s.defs[t.defId];
    if (!t.faceUp) {
      t.faceUp = true;
      log(s, `The face-down Diva is revealed: ${td.name} (${td.def} DEF).`);
    }
    log(s, `${ad.name} (${ad.atk} ATK) attacks ${td.name} (${t.position === 'attack' ? `${td.atk} ATK` : `${td.def} DEF`}).`);
    if (t.position === 'attack') {
      if (ad.atk > td.atk) {
        destroy(s, targetId);
        damage(s, opp, ad.atk - td.atk);
      } else if (ad.atk < td.atk) {
        destroy(s, attackerId);
        damage(s, me, td.atk - ad.atk);
      } else if (ad.atk > 0) {
        destroy(s, attackerId);
        destroy(s, targetId);
      } else log(s, 'Neither Diva falls.'); // Rulebook §6: zero vs zero both survive
    } else if (ad.atk > td.def) destroy(s, targetId);
    else if (ad.atk < td.def) damage(s, me, td.def - ad.atk);
    else log(s, 'Neither Diva falls.');
  }
  checkVictory(s);
}

function damage(s: GameState, p: PlayerId, amount: number): void {
  if (amount <= 0) return;
  const pl = s.players[p];
  pl.fame = Math.max(0, pl.fame - amount);
  log(s, `${pl.name} loses ${amount} Fame (${pl.fame} left).`);
}

function destroy(s: GameState, iid: string): void {
  log(s, `${s.defs[s.cards[iid].defId].name} is destroyed.`);
  toGraveyard(s, iid);
}

function toGraveyard(s: GameState, iid: string): void {
  const c = s.cards[iid];
  const pl = s.players[c.owner];
  const slot = pl.field.indexOf(iid);
  if (slot >= 0) pl.field[slot] = null;
  Object.assign(c, { zone: 'gy', faceUp: true, position: 'attack', summonedTurn: null, positionChangedTurn: null });
  pl.gy.push(iid);
}

function checkVictory(s: GameState): void {
  const [a, b] = s.players.map((p) => p.fame <= 0);
  if (a && b) s.outcome = { winner: null, reason: 'fame' };
  else if (a) s.outcome = { winner: 1, reason: 'fame' };
  else if (b) s.outcome = { winner: 0, reason: 'fame' };
  if (s.outcome) log(s, s.outcome.winner === null ? 'Both Divas fall silent — a draw!' : `${s.players[s.outcome.winner].name} claims the Crown!`);
}

function log(s: GameState, text: string, privateFor?: PlayerId, privateText?: string): void {
  s.log.push({
    id: s.log.length, turn: s.turn, text,
    ...(privateFor !== undefined && privateText ? { private: { player: privateFor, text: privateText } } : {}),
  });
}
