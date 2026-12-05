import { getLegalActions, other } from './engine.ts';
import { faceUpDivas, stats } from './ops.ts';
import type { Action, GameState, PlayerId } from './types.ts';

/** Assumed DEF of an unseen face-down Diva. */
const UNKNOWN_DEF = 1500;

type Activate = Extract<Action, { type: 'activate' }>;

/**
 * Deterministic greedy computer opponent. It reads only its own projection (no peeking at hidden
 * cards) and only ever returns an action from getLegalActions, so it cannot break the rules.
 * Returns null when it has nothing to do.
 */
export function chooseAction(view: GameState, me: PlayerId): Action | null {
  const legal = getLegalActions(view, me);
  if (legal.length <= 1) return null; // only 'concede'
  const card = (iid: string) => view.cards[iid];
  const def = (iid: string) => view.defs[card(iid).defId];
  const atk = (iid: string) => (def(iid) ? stats(view, iid).atk : 0);
  const of = <T extends Action['type']>(t: T) => legal.filter((a): a is Extract<Action, { type: T }> => a.type === t);
  const acts = of('activate');
  const effectOf = (a: Activate) => def(a.card)?.effect;
  const find = (effect: string, part: Activate['part'] = 'activate') => acts.filter((a) => effectOf(a) === effect && a.part === part);
  const strongest = (list: Activate[]) => list.reduce<Activate | undefined>((b, a) => (!b || atk(a.targets[0]) > atk(b.targets[0]) ? a : b), undefined);
  const opp = other(me);

  const pend = view.pending;
  if (pend?.type === 'discard') {
    const value = (iid: string) => (def(iid).type === 'diva' ? def(iid).atk + def(iid).def : 1500);
    return of('discard').reduce((lo, a) => (value(a.card) < value(lo.card) ? a : lo));
  }
  if (pend?.type === 'standby') {
    // Formation (Lemonade III) only pays off with 2+ face-up allies; everything else is free value.
    const adv = of('advanceAlbum').find((a) => !(def(a.card).effect === 'lemonade' && card(a.card).track === 2 && faceUpDivas(view, me).length < 2));
    return adv ?? of('endStandby')[0];
  }
  if (pend?.type === 'choose') {
    const opts = of('choose').filter((a) => a.card !== null);
    const best = opts.reduce<(typeof opts)[number] | undefined>((b, a) => (!b || def(a.card!).def + def(a.card!).atk > def(b.card!).def + def(b.card!).atk ? a : b), undefined);
    return best ?? of('choose')[0];
  }

  if (view.window) {
    const pick =
      find('no-more-tears')[0] ??
      find('respect')[0] ??
      bodyguardWorthIt(find('the-bodyguard', 'II')[0]) ??
      strongest(find('fighter')) ??
      find('since-u-been-gone')[0] ??
      bestSupportTarget(find('wrecking-ball')) ??
      find('lemonade', 'II')[0];
    return pick ?? of('pass')[0];
  }

  function bodyguardWorthIt(a: Activate | undefined): Activate | undefined {
    const b = view.battle;
    if (!a || !b?.target) return undefined;
    const t = b.target;
    const tStats = stats(view, t);
    return atk(b.attacker) >= (card(t).position === 'attack' ? tStats.atk : tStats.def) ? a : undefined;
  }
  function bestSupportTarget(list: Activate[]): Activate | undefined {
    return list.find((a) => card(a.targets[0]).zone === 'stage') ?? list[0];
  }

  const oppField = view.players[opp].field.filter((x): x is string => x !== null);
  const oppBestAtk = Math.max(0, ...oppField.filter((i) => card(i).faceUp && card(i).position === 'attack').map(atk));

  if (view.phase === 'main1' || view.phase === 'main2') {
    // Support first: Stage, Album, healing, removal, then Set Traps and Quick Songs for later.
    const support =
      find('inferno-arena')[0] ?? find('the-sunken-palace')[0] ??
      find('the-bodyguard')[0] ?? find('lemonade')[0] ??
      (view.players[me].fame <= 5000 ? find('unbreak-my-heart')[0] : undefined) ??
      bestSupportTarget(find('rolling-in-the-deep')) ??
      find('lemonade', 'II')[0] ??
      of('setSupport').find((a) => def(a.card).type === 'trap' || def(a.card).subtype === 'quick');
    if (support) return support;
    // 1. Normal summon the strongest worthwhile Diva, tributing the weakest.
    const summons = of('normalSummon').filter((a) => a.tributes.every((t) => def(t).atk < def(a.card).atk));
    if (summons.length) {
      const cost = (a: (typeof summons)[number]) => a.tributes.reduce((n, t) => n + def(t).atk, 0);
      const best = summons.reduce((b, a) => {
        const d = def(a.card).level * 10000 + def(a.card).atk - cost(a);
        const db = def(b.card).level * 10000 + def(b.card).atk - cost(b);
        return d > db ? a : b;
      });
      const d = def(best.card);
      const wantAttack = d.atk > oppBestAtk || oppField.length === 0 || d.atk >= d.def;
      return summons.find((a) => a.card === best.card && actionsSame(a.tributes, best.tributes) && a.position === (wantAttack ? 'attack' : 'set'))!;
    }
    // 2. Before battle: boost the best attacker, and pull the opponent's best attacker into defense.
    if (view.phase === 'main1' && of('nextPhase').length) {
      const ready = (a: Activate) => card(a.targets[0]).position === 'attack' && card(a.targets[0]).attacksThisTurn === 0;
      const boost = strongest([...find('stronger'), ...find('firework'), ...find('inferno-arena', 'ability')].filter(ready));
      if (boost && view.players[me].fame > 2500) return boost;
      const undertow = strongest(find('the-sunken-palace', 'ability'));
      if (undertow && view.players[me].fame > 2500) return undertow;
    }
    // 3. Flip summon set Divas that can now win fights.
    const flip = of('flipSummon').find((a) => def(a.card).atk > oppBestAtk);
    if (flip) return flip;
    // 4. Shield weak attackers; unleash strong defenders.
    const pos = of('changePosition').find((a) => {
      const c = card(a.card), d = stats(view, a.card);
      return c.position === 'attack' ? d.atk < oppBestAtk && d.def > d.atk : d.atk > oppBestAtk;
    });
    if (pos) return pos;
    return of('nextPhase')[0] ?? of('endTurn')[0];
  }

  if (view.phase === 'battle') {
    let best: Action | null = null;
    let bestScore = 0;
    for (const a of of('declareAttack')) {
      const power = atk(a.attacker);
      let score = 0;
      if (a.target === null) score = 10000 + power;
      else {
        const t = card(a.target);
        if (!view.defs[t.defId]) score = power > UNKNOWN_DEF ? 2000 : 0;
        else if (t.position === 'attack') score = power > atk(a.target) ? 5000 + atk(a.target) : 0;
        else score = power > stats(view, a.target).def ? 4000 + stats(view, a.target).def : 0;
      }
      if (score > bestScore) [best, bestScore] = [a, score];
    }
    return best ?? of('nextPhase')[0] ?? of('endTurn')[0];
  }
  return of('endTurn')[0] ?? null;
}

function actionsSame(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}
