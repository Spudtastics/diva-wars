// Small state operations shared by the turn engine (engine.ts) and the card effects (support.ts).
// All of them mutate the (already cloned) state passed in.
import type { CardDef, Element, GameState, PlayerId } from './types.ts';

export const other = (p: PlayerId): PlayerId => (p === 0 ? 1 : 0);

export const defOf = (s: GameState, iid: string): CardDef => s.defs[s.cards[iid].defId];
export const nameOf = (s: GameState, iid: string): string => defOf(s, iid)?.name ?? 'a card';

export function log(s: GameState, text: string, privateFor?: PlayerId, privateText?: string): void {
  s.log.push({
    id: s.log.length, turn: s.turn, text,
    ...(privateFor !== undefined && privateText ? { private: { player: privateFor, text: privateText } } : {}),
  });
}

/** Face-up Divas `p` controls. */
export function faceUpDivas(s: GameState, p: PlayerId): string[] {
  return s.players[p].field.filter((x): x is string => x !== null && s.cards[x].faceUp);
}

export function hasElement(s: GameState, iid: string, ...els: Element[]): boolean {
  return els.some((e) => defOf(s, iid).elements.includes(e));
}

/** Face-up support cards `p` controls, Stage included (targets for Rolling in the Deep / Wrecking Ball). */
export function faceUpSupport(s: GameState, p: PlayerId): string[] {
  const pl = s.players[p];
  return [...pl.support, pl.stage].filter((x): x is string => x !== null && s.cards[x].faceUp);
}

const activeSupport = (s: GameState, p: PlayerId, effect: string, minTrack = 1): boolean =>
  s.players[p].support.some((x) => x !== null && s.cards[x].faceUp && defOf(s, x).effect === effect && (s.cards[x].track ?? 0) >= minTrack);

export const albumActive = activeSupport;

export const stageIs = (s: GameState, p: PlayerId, effect: string): boolean => {
  const st = s.players[p].stage;
  // track >= 1: the Stage's activation has resolved (kit check 8: its bonus applies only after resolution).
  return st !== null && s.cards[st].faceUp && (s.cards[st].track ?? 0) >= 1 && defOf(s, st).effect === effect;
};

/**
 * Current ATK/DEF: printed value + resolved temporary changes + continuous Stage/Album bonuses
 * (Rulebook §14 layers: additive only in this kit), minimum 0. Face-down or off-field cards use printed stats.
 */
export function stats(s: GameState, iid: string): { atk: number; def: number } {
  const c = s.cards[iid];
  const d = s.defs[c.defId];
  if (!d) return { atk: 0, def: 0 }; // hidden in this projection
  let atk = d.atk;
  let def = d.def;
  if (c.zone !== 'field' || !c.faceUp) return { atk, def };
  for (const m of c.mods ?? []) {
    atk += m.atk;
    def += m.def;
  }
  const p = c.owner;
  if (stageIs(s, p, 'inferno-arena') && hasElement(s, iid, 'fire')) atk += 500;
  if (stageIs(s, p, 'the-sunken-palace') && hasElement(s, iid, 'water')) def += 500;
  if (albumActive(s, p, 'the-bodyguard') && hasElement(s, iid, 'spirit', 'water')) def += 500;
  if (albumActive(s, p, 'lemonade') && hasElement(s, iid, 'fire', 'light') && faceUpDivas(s, p).length >= 2) {
    atk += 400;
    def += 400;
  }
  return { atk: Math.max(0, Math.floor(atk)), def: Math.max(0, Math.floor(def)) };
}

export function damage(s: GameState, p: PlayerId, amount: number, why = ''): void {
  if (amount <= 0) return;
  const pl = s.players[p];
  pl.fame = Math.max(0, pl.fame - amount);
  log(s, `${pl.name} loses ${amount} Fame${why ? ` (${why})` : ''} — ${pl.fame} left.`);
}

export function heal(s: GameState, p: PlayerId, amount: number, why = ''): void {
  const pl = s.players[p];
  pl.fame += amount; // Rulebook §1: no upper healing cap
  log(s, `${pl.name} gains ${amount} Fame${why ? ` (${why})` : ''} — ${pl.fame} now.`);
}

/** Voluntary FP costs must not reduce FP to zero (Rulebook §1 draft rule; starter kit check 9). */
export const canPay = (s: GameState, p: PlayerId, amount: number): boolean => s.players[p].fame > amount;

export function pay(s: GameState, p: PlayerId, amount: number, why: string): void {
  s.players[p].fame -= amount;
  log(s, `${s.players[p].name} pays ${amount} Fame for ${why} — ${s.players[p].fame} left.`);
}

/** Moves a card to its owner's Hall of Fame from wherever it is, resetting all per-instance state. */
export function toHall(s: GameState, iid: string): void {
  const c = s.cards[iid];
  const pl = s.players[c.owner];
  for (const zone of [pl.field, pl.support]) {
    const i = zone.indexOf(iid);
    if (i >= 0) zone[i] = null;
  }
  if (pl.stage === iid) pl.stage = null;
  const h = pl.hand.indexOf(iid);
  if (h >= 0) pl.hand.splice(h, 1);
  Object.assign(c, {
    zone: 'gy', faceUp: true, position: 'attack', summonedTurn: null, positionChangedTurn: null,
    setTurn: null, track: 0, mods: [], burns: [], shieldTurn: undefined, noTributeTurn: undefined,
  });
  pl.gy.push(iid);
}

export function destroy(s: GameState, iid: string): void {
  log(s, `${nameOf(s, iid)} is destroyed.`);
  toHall(s, iid);
}

/** Returns false (and ends the duel) on a draw from an empty deck. */
export function draw(s: GameState, p: PlayerId, opening = false): boolean {
  const pl = s.players[p];
  const iid = pl.deck.shift();
  if (!iid) {
    log(s, `${pl.name} cannot draw — the deck is empty!`);
    s.outcome = { winner: other(p), reason: 'deck-out' };
    return false;
  }
  pl.hand.push(iid);
  Object.assign(s.cards[iid], { zone: 'hand', faceUp: false });
  if (!opening) log(s, `${pl.name} draws a card.`, p, `${pl.name} draws ${nameOf(s, iid)}.`);
  return true;
}

export function checkVictory(s: GameState): boolean {
  if (s.outcome) return true;
  const [a, b] = s.players.map((p) => p.fame <= 0);
  if (a && b) s.outcome = { winner: null, reason: 'fame' };
  else if (a) s.outcome = { winner: 1, reason: 'fame' };
  else if (b) s.outcome = { winner: 0, reason: 'fame' };
  if (s.outcome) log(s, s.outcome.winner === null ? 'Both Divas fall silent — a draw!' : `${s.players[s.outcome.winner].name} claims the Crown!`);
  return s.outcome !== null;
}
