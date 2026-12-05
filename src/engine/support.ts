// Registered effect handlers for the starter kit's support cards (design-archive/starter-kit-alpha-0.1/).
// Card text is never interpreted: each card's `effect` id maps to the code below, and an id that is
// not listed in EFFECT_IDS makes the catalog fail to load. Clauses that name a Diva who is not in the
// kit (Katy Perry aside, which is cheap and harmless) are not implemented; see DECISIONS.md (K-rows).
import {
  canPay, defOf, destroy, draw, faceUpDivas, faceUpSupport, hasElement, heal, log,
  nameOf, other, pay, stageIs, toHall,
} from './ops.ts';
import type { Action, ChainLink, GameState, PlayerId } from './types.ts';

export const EFFECT_IDS = [
  'stronger', 'respect', 'firework', 'unbreak-my-heart', 'rolling-in-the-deep', 'wrecking-ball', 'fighter',
  'since-u-been-gone', 'no-more-tears', 'the-bodyguard', 'lemonade', 'inferno-arena', 'the-sunken-palace',
] as const;

// Original identities named by card clauses (Rulebook: "original" = the printed card, not a copy or token).
const KELLY = 'DW01-049';
const KATY = 'DW01-055';
const TONI = 'DW01-037';

const COST = 500;

/** When an activation is being considered. 'main': the turn player's open Main Phase. 'respond': holding priority in a window. */
export type Mode = 'main' | 'respond';

const isFaceUpDiva = (s: GameState, iid: string) => s.cards[iid]?.zone === 'field' && s.cards[iid].faceUp;
const freeSupportZone = (s: GameState, p: PlayerId) => s.players[p].support.includes(null);
const used = (s: GameState, p: PlayerId, key: string) => s.players[p].used.includes(key);
const one = (iids: string[]) => iids.map((t) => [t]);

/** Target lists for an activation, or null if it cannot be activated now. [[]] = no target needed. */
function targetsFor(s: GameState, p: PlayerId, iid: string, part: ChainLink['part'], mode: Mode): string[][] | null {
  const d = defOf(s, iid);
  const ev = s.window?.event ?? null;
  const opp = other(p);
  const last = s.chain[s.chain.length - 1];
  switch (`${d.effect}:${part}`) {
    case 'stronger:activate':
      return one(faceUpDivas(s, p));
    case 'firework:activate':
      return one(faceUpDivas(s, p).filter((t) => hasElement(s, t, 'fire', 'light')));
    case 'unbreak-my-heart:activate':
      return [[]];
    case 'rolling-in-the-deep:activate':
    case 'wrecking-ball:activate':
      if (d.effect === 'wrecking-ball' && !(ev?.kind === 'summon' && ev.player === opp)) return null;
      return one(faceUpSupport(s, opp));
    case 'respect:activate':
      // Kit check 6: Respect negates an opposing effect that targets exactly one face-up Diva.
      if (mode !== 'respond' || !last || last.player === p || last.targets.length !== 1) return null;
      return isFaceUpDiva(s, last.targets[0]) ? [[]] : null;
    case 'fighter:activate':
      if (!(ev?.kind === 'destroyed' && ev.players.includes(p))) return null;
      return one(faceUpDivas(s, p));
    case 'since-u-been-gone:activate':
      if (!(ev?.kind === 'destroyed' && ev.players.includes(p)) || s.players[p].deck.length === 0) return null;
      return [[]];
    case 'no-more-tears:activate':
      if (!(ev?.kind === 'attack' && ev.player === opp && ev.nth >= 2 && s.battle && !s.battle.negated)) return null;
      return [[]];
    case 'the-bodyguard:activate':
    case 'lemonade:activate':
    case 'inferno-arena:activate':
    case 'the-sunken-palace:activate':
      return [[]];
    case 'the-bodyguard:II':
      if (!(ev?.kind === 'attack' && ev.player === opp && ev.target && s.battle && !s.battle.negated)) return null;
      return isFaceUpDiva(s, ev.target) && s.cards[ev.target].owner === p ? [[]] : null;
    case 'lemonade:II':
      return one(faceUpDivas(s, p).filter((t) => (s.cards[t].mods ?? []).some((m) => m.by !== p && (m.atk < 0 || m.def < 0))));
    case 'inferno-arena:ability':
      return one(faceUpDivas(s, p).filter((t) => hasElement(s, t, 'fire')));
    case 'the-sunken-palace:ability':
      if (!faceUpDivas(s, p).some((t) => hasElement(s, t, 'water'))) return null;
      return one(faceUpDivas(s, opp).filter((t) => s.cards[t].position === 'attack'));
    default:
      return null;
  }
}

const usageKey = (s: GameState, iid: string, part: ChainLink['part']) =>
  part === 'activate' ? defOf(s, iid).name : `${defOf(s, iid).name}:${part}`;

/** Every support activation / Set `p` may make right now in this mode. */
export function supportActions(s: GameState, p: PlayerId, mode: Mode): Action[] {
  const out: Action[] = [];
  const me = s.players[p];
  const myTurn = s.activePlayer === p;
  const add = (card: string, part: ChainLink['part'] & string) => {
    if (used(s, p, usageKey(s, card, part))) return;
    if ((part === 'II' || part === 'ability') && !canPay(s, p, COST)) return;
    const lists = targetsFor(s, p, card, part, mode);
    if (lists) for (const targets of lists) out.push({ type: 'activate', card, part, targets });
  };

  for (const card of me.hand) {
    const d = defOf(s, card);
    if (d.type === 'diva') continue;
    if (mode === 'main' && (d.type === 'song' || d.type === 'trap') && freeSupportZone(s, p)) out.push({ type: 'setSupport', card });
    const speed1 = (d.type === 'song' && d.subtype === 'standard') || d.type === 'album' || d.type === 'stage';
    const fromHand =
      (speed1 && mode === 'main') ||
      (d.type === 'song' && d.subtype === 'quick' && mode === 'respond' && myTurn);
    if (fromHand && (d.type === 'stage' || freeSupportZone(s, p))) add(card, 'activate');
  }
  for (const card of me.support) {
    if (!card) continue;
    const c = s.cards[card];
    const d = defOf(s, card);
    if (!c.faceUp) {
      const setEarlier = (c.setTurn ?? s.turn) < s.turn;
      if (d.type === 'song' && d.subtype === 'standard' && mode === 'main') add(card, 'activate');
      if (d.type === 'song' && d.subtype === 'quick' && mode === 'respond' && setEarlier) add(card, 'activate');
      if (d.type === 'trap' && mode === 'respond' && setEarlier) add(card, 'activate');
    } else if (d.type === 'album' && (c.track ?? 0) >= 2) {
      if (d.effect === 'the-bodyguard' && mode === 'respond') add(card, 'II');
      if (d.effect === 'lemonade') add(card, 'II'); // Quick: any window where its controller may act
    }
  }
  if (me.stage && (s.cards[me.stage].track ?? 0) >= 1 && mode === 'main') add(me.stage, 'ability');
  return out;
}

/** Puts an activation on the chain: places the card, pays costs, records the once-per-turn use. */
export function activate(s: GameState, p: PlayerId, a: Extract<Action, { type: 'activate' }>): void {
  const me = s.players[p];
  const c = s.cards[a.card];
  const d = defOf(s, a.card);
  if (a.part === 'activate') {
    if (c.zone === 'hand') {
      me.hand.splice(me.hand.indexOf(a.card), 1);
      if (d.type === 'stage') {
        // A new Stage sends the old one to the HOF before responses; not destruction, not restored if negated.
        if (me.stage) {
          log(s, `${nameOf(s, me.stage)} leaves the Stage for the Hall of Fame.`);
          toHall(s, me.stage);
        }
        me.stage = a.card;
        Object.assign(c, { zone: 'stage' });
      } else {
        me.support[me.support.indexOf(null)] = a.card;
        Object.assign(c, { zone: 'support' });
      }
    }
    c.faceUp = true;
  } else pay(s, p, COST, a.part === 'II' ? `${d.name} track II` : `${d.name}'s ability`);
  me.used.push(usageKey(s, a.card, a.part));
  const what = a.part === 'II' ? `${d.name} (track II)` : a.part === 'ability' ? `${d.name}'s ability` : d.name;
  const on = a.targets.length ? ` targeting ${a.targets.map((t) => nameOf(s, t)).join(', ')}` : '';
  log(s, `${me.name} activates ${what}${on}.`);
  s.chain.push({ player: p, source: a.card, effect: d.effect!, part: a.part, targets: a.targets, negated: false });
}

export function setSupport(s: GameState, p: PlayerId, card: string): void {
  const me = s.players[p];
  me.hand.splice(me.hand.indexOf(card), 1);
  me.support[me.support.indexOf(null)] = card;
  Object.assign(s.cards[card], { zone: 'support', faceUp: false, setTurn: s.turn });
  log(s, `${me.name} sets a support card.`, p, `${me.name} sets ${nameOf(s, card)}.`);
}

// ---------- resolution ----------

const addMod = (s: GameState, t: string, atk: number, def: number, until: number, by: PlayerId, source: string) => {
  const c = s.cards[t];
  c.mods = [...(c.mods ?? []), { atk, def, until, by, source }];
};

/** "until end of your next turn" for player p, measured from now. */
const endOfNextTurn = (s: GameState, p: PlayerId) => (s.activePlayer === p ? s.turn + 2 : s.turn + 1);

/** Resolves one chain link (already removed from the chain). May set s.pending for a "may" choice. */
export function resolveLink(s: GameState, link: ChainLink, below: ChainLink | undefined): void {
  const p = link.player;
  const opp = other(p);
  const src = s.cards[link.source];
  const d = defOf(s, link.source);
  const label = link.part === 'II' ? `${d.name} (track II)` : link.part === 'ability' ? `${d.name}'s ability` : d.name;
  const t = link.targets[0];
  const allyOk = (x: string) => isFaceUpDiva(s, x) && s.cards[x].owner === p;
  const persistentGone =
    link.part !== 'activate' && !(src.faceUp && (src.zone === 'support' || src.zone === 'stage') && src.owner === p);

  if (link.negated) log(s, `${label} is negated.`);
  else if (persistentGone) log(s, `${label} fizzles: its source is no longer active.`);
  else {
    switch (`${link.effect}:${link.part}`) {
      case 'stronger:activate':
        if (!allyOk(t)) break;
        addMod(s, t, 1000, 0, s.turn, p, d.name);
        log(s, `${nameOf(s, t)} gains 1000 ATK this turn.`);
        if (s.cards[t].defId === KELLY) {
          addMod(s, t, 0, 500, s.turn, p, d.name);
          s.cards[t].shieldTurn = s.turn;
          log(s, `Kelly Clarkson also gains 500 DEF and is protected from her first battle destruction this turn.`);
        }
        break;
      case 'firework:activate': {
        if (!allyOk(t) || !hasElement(s, t, 'fire', 'light')) break;
        const katy = s.cards[t].defId === KATY;
        const [boost, burn] = katy ? [1000, 1000] : [700, 500];
        addMod(s, t, boost, 0, s.turn, p, d.name);
        s.cards[t].burns = [...(s.cards[t].burns ?? []), { amount: burn, turn: s.turn, by: p, used: false, source: d.name }];
        log(s, `${nameOf(s, t)} gains ${boost} ATK this turn; her first battle win this turn burns ${burn} Fame.`);
        break;
      }
      case 'unbreak-my-heart:activate': {
        heal(s, p, s.players[p].fame <= 2000 ? 2500 : 1500, d.name);
        if (faceUpDivas(s, p).some((x) => s.cards[x].defId === TONI)) {
          heal(s, p, 1000, 'Toni Braxton');
          const options = s.players[p].gy.filter((x) => {
            const dx = defOf(s, x);
            return dx.type === 'diva' && dx.level <= 4 && hasElement(s, x, 'water', 'spirit');
          });
          if (options.length) s.pending = { type: 'choose', player: p, kind: 'return-to-hand', options };
        }
        break;
      }
      case 'rolling-in-the-deep:activate':
      case 'wrecking-ball:activate':
        if (faceUpSupport(s, opp).includes(t)) destroy(s, t);
        break;
      case 'respect:activate':
        if (below && !below.negated) {
          below.negated = true;
          log(s, `Respect will negate ${nameOf(s, below.source)}.`);
        }
        break;
      case 'fighter:activate':
        if (!allyOk(t)) break;
        addMod(s, t, 1000, 0, endOfNextTurn(s, p), p, d.name);
        log(s, `${nameOf(s, t)} gains 1000 ATK until the end of ${s.players[p].name}'s next turn.`);
        break;
      case 'since-u-been-gone:activate': {
        if (!draw(s, p)) break;
        const options = s.players[p].field.includes(null)
          ? s.players[p].hand.filter((x) => defOf(s, x).type === 'diva' && defOf(s, x).level <= 4)
          : [];
        if (options.length) s.pending = { type: 'choose', player: p, kind: 'special-summon', options };
        break;
      }
      case 'no-more-tears:activate':
        if (s.battle && !s.battle.negated) {
          s.battle.negated = true;
          s.battle.endPhase = true;
          log(s, `The attack is negated and the Battle Phase ends.`);
          heal(s, p, 500, d.name);
        }
        break;
      case 'the-bodyguard:II':
        if (s.battle && !s.battle.negated && s.battle.target && allyOk(s.battle.target)) {
          s.battle.negated = true;
          log(s, `The attack is negated.`);
        }
        break;
      case 'lemonade:II':
        if (!allyOk(t)) break;
        s.cards[t].mods = (s.cards[t].mods ?? []).filter((m) => !(m.by !== p && (m.atk < 0 || m.def < 0)));
        log(s, `${nameOf(s, t)} is freed from opposing stat reductions.`);
        break;
      case 'the-bodyguard:activate':
      case 'lemonade:activate':
        src.track = 1;
        src.advancedTurn = s.turn;
        log(s, `${d.name} starts at track I.`);
        break;
      case 'inferno-arena:activate':
      case 'the-sunken-palace:activate':
        src.track = 1;
        log(s, `${d.name} takes the Stage.`);
        break;
      case 'inferno-arena:ability':
        if (!allyOk(t) || !hasElement(s, t, 'fire') || !stageIs(s, p, 'inferno-arena')) break;
        addMod(s, t, 500, 0, s.turn, p, d.name);
        s.cards[t].burns = [...(s.cards[t].burns ?? []), { amount: 500, turn: s.turn, by: p, used: false, source: d.name }];
        log(s, `${nameOf(s, t)} gains 500 ATK this turn; her first battle win this turn burns 500 Fame.`);
        break;
      case 'the-sunken-palace:ability': {
        const oppAtk = isFaceUpDiva(s, t) && s.cards[t].owner === opp && s.cards[t].position === 'attack';
        if (!oppAtk || !faceUpDivas(s, p).some((x) => hasElement(s, x, 'water'))) break;
        s.cards[t].position = 'defense';
        addMod(s, t, 0, -500, s.turn, p, d.name);
        log(s, `${nameOf(s, t)} is pulled into defense position and loses 500 DEF this turn.`);
        break;
      }
    }
  }
  // One-use cards go to the HOF after resolving; a negated Album/Stage activation does too.
  const oneUse = d.type === 'song' || d.type === 'trap';
  if (link.part === 'activate' && (oneUse || link.negated) && src.zone !== 'gy' && src.zone !== 'hand') toHall(s, link.source);
}

/** Applies a "may" choice made during resolution (null = decline). */
export function applyChoice(s: GameState, card: string | null): void {
  const pend = s.pending;
  if (pend?.type !== 'choose') return;
  s.pending = null;
  if (card === null) return;
  const me = s.players[pend.player];
  const c = s.cards[card];
  if (pend.kind === 'return-to-hand') {
    me.gy.splice(me.gy.indexOf(card), 1);
    me.hand.push(card);
    Object.assign(c, { zone: 'hand', faceUp: false });
    log(s, `${me.name} returns ${nameOf(s, card)} from the Hall of Fame to hand.`);
  } else {
    me.hand.splice(me.hand.indexOf(card), 1);
    me.field[me.field.indexOf(null)] = card;
    Object.assign(c, {
      zone: 'field', faceUp: true, position: 'defense', summonedTurn: s.turn, positionChangedTurn: null,
      attacksThisTurn: 0, noTributeTurn: s.turn,
    });
    log(s, `${me.name} special summons ${nameOf(s, card)} in defense position.`);
  }
}

/** Standby: Albums that may advance a track this turn. */
export const advanceableAlbums = (s: GameState, p: PlayerId): string[] =>
  s.players[p].support.filter((x): x is string => {
    if (x === null) return false;
    const c = s.cards[x];
    return c.faceUp && defOf(s, x).type === 'album' && (c.track ?? 0) >= 1 && c.track! < 3 && c.advancedTurn !== s.turn;
  });

export function advanceAlbum(s: GameState, p: PlayerId, card: string): void {
  const c = s.cards[card];
  const d = defOf(s, card);
  c.track = (c.track ?? 1) + 1;
  c.advancedTurn = s.turn;
  log(s, `${d.name} advances to track ${c.track === 2 ? 'II' : 'III'}.`);
  if (c.track !== 3) return;
  // One-time unlocks: resolved immediately (no card in this kit can respond to them).
  if (d.effect === 'the-bodyguard') heal(s, p, 1500, 'I Will Always Love You');
  if (d.effect === 'lemonade') {
    const allies = faceUpDivas(s, p);
    if (allies.length >= 2) {
      for (const t of allies) addMod(s, t, 500, 500, s.turn + 1, p, 'Formation');
      log(s, `Formation: ${allies.length} Divas gain 500 ATK/DEF until the end of the opponent's next turn.`);
    } else log(s, 'Formation needs 2 or more face-up Divas; it does not trigger.');
  }
}

