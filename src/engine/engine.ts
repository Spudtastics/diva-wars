import { DEFAULT_RULES, RULESET_VERSION, tributesRequired, type RulesConfig } from './rules.ts';
import { nextRandom, shuffle } from './rng.ts';
import { validateDeck } from './cards.ts';
import {
  checkVictory, damage, defOf, destroy, draw, hasElement, heal, log, nameOf, other, stageIs, stats, toHall,
} from './ops.ts';
import {
  activate, advanceAlbum, advanceableAlbums, applyChoice, resolveLink, setSupport, supportActions,
} from './support.ts';
import type {
  Action, ActionEnvelope, ActionResult, CardDef, CardInstance, GameEvent, GameState, PlayerId,
} from './types.ts';

export { other };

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
    chain: [],
    resolving: false,
    window: null,
    battle: null,
    declarations: 0,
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
      support: Array(config.supportZones).fill(null), stage: null, used: [],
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

/** Who must act next: a pending choice, then whoever holds priority in a response window, then the turn player. */
export function actorOf(s: GameState): PlayerId {
  return s.pending ? s.pending.player : s.window ? s.window.priority : s.activePlayer;
}

export function canEnterBattle(s: GameState): boolean {
  return !(s.turn === 1 && s.config.firstPlayerSkipsBattle);
}

/** Every action `p` may take right now. applyAction accepts exactly these (canonicalized). */
export function getLegalActions(s: GameState, p: PlayerId): Action[] {
  if (s.outcome) return [];
  const out: Action[] = [{ type: 'concede' }];
  const me = s.players[p];
  const pend = s.pending;
  if (pend) {
    if (pend.player !== p) return out;
    if (pend.type === 'discard') for (const card of me.hand) out.push({ type: 'discard', card });
    if (pend.type === 'standby') {
      for (const card of advanceableAlbums(s, p)) out.push({ type: 'advanceAlbum', card });
      out.push({ type: 'endStandby' });
    }
    if (pend.type === 'choose') {
      for (const card of pend.options) out.push({ type: 'choose', card });
      out.push({ type: 'choose', card: null });
    }
    return out;
  }
  if (s.window) {
    if (s.window.priority === p && !s.resolving) out.push({ type: 'pass' }, ...supportActions(s, p, 'respond'));
    return out;
  }
  if (p !== s.activePlayer) return out;
  const myField = me.field.filter((x): x is string => x !== null);
  const isMain = s.phase === 'main1' || s.phase === 'main2';

  if (isMain) {
    if (me.normalSummonsUsed < s.config.normalSummonsPerTurn) {
      const empty = me.field.length - myField.length;
      const tributable = myField.filter((x) => s.cards[x].noTributeTurn !== s.turn);
      for (const card of me.hand) {
        const def = defOf(s, card);
        if (!def?.enabled || def.type !== 'diva') continue;
        const need = tributesRequired(def.level, s.config);
        if (need > tributable.length || empty + need === 0) continue;
        for (const combo of combinations(tributable, need)) {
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
    out.push(...supportActions(s, p, 'main'));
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
  switch (a.type) {
    case 'concede':
      log(s, `${me.name} concedes.`);
      s.outcome = { winner: other(actor), reason: 'concede' };
      return;
    case 'discard':
      log(s, `${me.name} discards ${nameOf(s, a.card)} to the hand limit (to the Hall of Fame).`);
      toHall(s, a.card);
      if (me.hand.length <= s.config.handLimit) {
        s.pending = null;
        passTurn(s);
      }
      return;
    case 'normalSummon': {
      for (const t of a.tributes) {
        log(s, `${me.name} tributes ${nameOf(s, t)}.`);
        toHall(s, t); // a Tribute is not destruction
      }
      me.hand.splice(me.hand.indexOf(a.card), 1);
      me.field[me.field.indexOf(null)] = a.card;
      const c = s.cards[a.card];
      Object.assign<CardInstance, Partial<CardInstance>>(c, {
        zone: 'field', faceUp: a.position === 'attack', position: a.position === 'attack' ? 'attack' : 'defense',
        summonedTurn: s.turn, positionChangedTurn: null, attacksThisTurn: 0,
      });
      me.normalSummonsUsed++;
      const def = defOf(s, a.card);
      if (a.position === 'attack') {
        log(s, `${me.name} ${a.tributes.length ? 'tribute ' : ''}summons ${def.name} (Lv${def.level}, ${def.atk} ATK).`);
        openWindow(s, { kind: 'summon', player: actor, card: a.card });
      } else log(s, `${me.name} sets a Diva face-down.`, actor, `${me.name} sets ${def.name} face-down.`);
      return;
    }
    case 'changePosition': {
      const c = s.cards[a.card];
      c.position = c.position === 'attack' ? 'defense' : 'attack';
      c.positionChangedTurn = s.turn;
      log(s, `${nameOf(s, a.card)} moves to ${c.position} position.`);
      return;
    }
    case 'flipSummon': {
      const c = s.cards[a.card];
      Object.assign(c, { faceUp: true, position: 'attack', positionChangedTurn: s.turn });
      log(s, `${me.name} flip summons ${nameOf(s, a.card)}.`);
      return;
    }
    case 'declareAttack':
      declareAttack(s, a.attacker, a.target);
      return;
    case 'nextPhase':
      if (s.phase === 'main1') {
        s.phase = 'battle';
        s.declarations = 0;
        log(s, 'Battle Phase.');
      } else {
        s.phase = 'main2';
        log(s, 'Main Phase 2.');
      }
      return;
    case 'endTurn':
      endPhase(s);
      return;
    case 'setSupport':
      setSupport(s, actor, a.card);
      return;
    case 'activate':
      activate(s, actor, a);
      if (s.window) s.window = { ...s.window, priority: other(actor), passes: 0 };
      else s.window = { priority: other(actor), passes: 0, event: null };
      settle(s);
      return;
    case 'pass':
      s.window!.passes++;
      s.window!.priority = other(actor);
      settle(s);
      return;
    case 'choose':
      applyChoice(s, a.card);
      settle(s);
      return;
    case 'advanceAlbum':
      advanceAlbum(s, actor, a.card);
      if (!checkVictory(s) && advanceableAlbums(s, actor).length === 0) endStandby(s);
      return;
    case 'endStandby':
      endStandby(s);
      return;
  }
}

// ---------- response windows and the chain ----------

/** Opens a response window after an event; the turn player gets priority first. */
function openWindow(s: GameState, event: GameEvent): void {
  s.window = { priority: s.activePlayer, passes: 0, event };
  settle(s);
}

const canRespond = (s: GameState, p: PlayerId) => supportActions(s, p, 'respond').length > 0;

/**
 * Drives the response flow until someone must decide something. Players with no legal response
 * pass automatically ("Smart" response mode, Rulebook §14). Two passes in a row resolve the chain
 * last-in first-out; then the window closes and play continues from the event that opened it.
 */
function settle(s: GameState): void {
  while (!s.outcome && !s.pending && s.window) {
    if (s.resolving || s.window.passes >= 2) {
      if (s.chain.length) {
        s.resolving = true;
        const link = s.chain.pop()!;
        resolveLink(s, link, s.chain[s.chain.length - 1]);
        checkVictory(s); // Rulebook §1: after each completed link
        continue;
      }
      s.resolving = false;
      const event = s.window.event;
      s.window = null;
      afterWindow(s, event);
      continue;
    }
    if (canRespond(s, s.window.priority)) return; // wait for this player
    s.window.passes++;
    s.window.priority = other(s.window.priority);
  }
}

function afterWindow(s: GameState, event: GameEvent | null): void {
  if (event?.kind !== 'attack' || !s.battle) return;
  const b = s.battle;
  s.battle = null;
  if (b.negated) {
    if (b.endPhase) {
      s.phase = 'main2';
      log(s, 'Main Phase 2.');
    }
    return;
  }
  damageStep(s, b.attacker, b.target);
}

// ---------- turn flow ----------

function beginTurn(s: GameState): void {
  const p = s.activePlayer;
  s.phase = 'draw';
  for (const pl of s.players) pl.used = [];
  log(s, `— Turn ${s.turn}: ${s.players[p].name} —`);
  if (!(s.turn === 1 && s.config.firstPlayerSkipsDraw) && !draw(s, p)) return;
  s.phase = 'standby';
  if (advanceableAlbums(s, p).length) s.pending = { type: 'standby', player: p };
  else s.phase = 'main1';
}

function endStandby(s: GameState): void {
  s.pending = null;
  s.phase = 'main1';
}

function endPhase(s: GameState): void {
  s.phase = 'end';
  for (const c of Object.values(s.cards)) if (c.mods?.length) c.mods = c.mods.filter((m) => m.until > s.turn);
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

// ---------- combat ----------

function declareAttack(s: GameState, attackerId: string, targetId: string | null): void {
  const a = s.cards[attackerId];
  a.attacksThisTurn++; // declaring consumes the attack, even if it is negated
  s.declarations++;
  log(s, targetId === null ? `${nameOf(s, attackerId)} attacks directly!` : `${nameOf(s, attackerId)} attacks ${s.cards[targetId].faceUp ? nameOf(s, targetId) : 'a face-down Diva'}.`);
  s.battle = { attacker: attackerId, target: targetId, negated: false };
  openWindow(s, { kind: 'attack', player: a.owner, attacker: attackerId, target: targetId, nth: s.declarations });
}

function damageStep(s: GameState, attackerId: string, targetId: string | null): void {
  const a = s.cards[attackerId];
  if (a.zone !== 'field' || !a.faceUp || a.position !== 'attack') {
    log(s, 'The attack ends: the attacker can no longer attack.');
    return;
  }
  const me = a.owner;
  const opp = other(me);
  if (targetId === null) {
    damage(s, opp, stats(s, attackerId).atk, 'direct attack');
    checkVictory(s);
    return;
  }
  const t = s.cards[targetId];
  if (t.zone !== 'field') {
    log(s, 'The attack ends: its target is gone.'); // no starter kit card can cause a replay
    return;
  }
  if (!t.faceUp) {
    t.faceUp = true;
    log(s, `The face-down Diva is revealed: ${nameOf(s, targetId)}.`);
  }
  const atk = stats(s, attackerId).atk;
  const tStats = stats(s, targetId);
  const defending = t.position === 'defense';
  log(s, `${nameOf(s, attackerId)} (${atk} ATK) battles ${nameOf(s, targetId)} (${defending ? `${tStats.def} DEF` : `${tStats.atk} ATK`}).`);

  const doomed: string[] = [];
  let dmg: { p: PlayerId; n: number } | null = null;
  if (!defending) {
    if (atk > tStats.atk) [doomed[0], dmg] = [targetId, { p: opp, n: atk - tStats.atk }];
    else if (atk < tStats.atk) [doomed[0], dmg] = [attackerId, { p: me, n: tStats.atk - atk }];
    else if (atk > 0) doomed.push(attackerId, targetId);
  } else if (atk > tStats.def) doomed.push(targetId);
  else if (atk < tStats.def) dmg = { p: me, n: tStats.def - atk };

  // Battle protection (Stronger on Kelly Clarkson) prevents the first destruction, not damage.
  const destroyed = doomed.filter((x) => {
    const c = s.cards[x];
    if (c.shieldTurn === s.turn) {
      c.shieldTurn = undefined;
      log(s, `${nameOf(s, x)} is protected from destruction.`);
      return false;
    }
    return true;
  });
  // Burns trigger for a Diva that destroys an opposing Diva by battle (mutual destruction qualifies).
  const winners = [attackerId, targetId].filter((x) => destroyed.some((y) => y !== x));
  const burns: { p: PlayerId; n: number; why: string }[] = [];
  for (const w of winners) {
    for (const b of s.cards[w].burns ?? []) {
      if (b.used || b.turn !== s.turn || b.by !== s.cards[w].owner) continue;
      b.used = true;
      burns.push({ p: other(b.by), n: b.amount, why: b.source });
    }
  }
  // Inferno Arena "Burning Triumph": allied Fire Diva destroys an opposing Diva by battle and survives.
  for (const w of winners) {
    const owner = s.cards[w].owner;
    const key = 'Inferno Arena:triumph';
    if (!destroyed.includes(w) && stageIs(s, owner, 'inferno-arena') && hasElement(s, w, 'fire') && !s.players[owner].used.includes(key)) {
      s.players[owner].used.push(key);
      burns.push({ p: other(owner), n: 500, why: 'Inferno Arena' });
    }
  }
  // The Sunken Palace: an allied face-up DEF Water defender survives an opposing attack.
  const palaceHeal =
    defending && !destroyed.includes(targetId) && stageIs(s, opp, 'the-sunken-palace') && hasElement(s, targetId, 'water') &&
    !s.players[opp].used.includes('The Sunken Palace:heal');

  for (const x of destroyed) destroy(s, x);
  if (doomed.length === 0 && !dmg) log(s, 'Neither Diva falls.');
  if (dmg) damage(s, dmg.p, dmg.n, 'battle');
  if (checkVictory(s)) return; // kit check 9: the duel ends before any later healing
  for (const b of burns) {
    damage(s, b.p, b.n, b.why);
    if (checkVictory(s)) return;
  }
  if (palaceHeal) {
    s.players[opp].used.push('The Sunken Palace:heal');
    heal(s, opp, 500, 'The Sunken Palace');
  }
  const losers = [...new Set(destroyed.map((x) => s.cards[x].owner))];
  if (losers.length) openWindow(s, { kind: 'destroyed', players: losers });
}

