import { getLegalActions, other } from './engine.ts';
import type { Action, GameState, PlayerId } from './types.ts';

/** Assumed DEF of an unseen face-down Diva. */
const UNKNOWN_DEF = 1500;

/**
 * Deterministic greedy computer opponent. It reads only its own projection (no peeking at hidden
 * cards) and only ever returns an action from getLegalActions, so it cannot break the rules.
 * Returns null when it has nothing to do (not its turn).
 */
export function chooseAction(view: GameState, me: PlayerId): Action | null {
  const legal = getLegalActions(view, me);
  if (legal.length <= 1) return null; // only 'concede'
  const card = (iid: string) => view.cards[iid];
  const def = (iid: string) => view.defs[card(iid).defId];
  const of = <T extends Action['type']>(t: T) => legal.filter((a): a is Extract<Action, { type: T }> => a.type === t);

  if (view.pending) {
    return of('discard').reduce((lo, a) => (def(a.card).atk + def(a.card).def < def(lo.card).atk + def(lo.card).def ? a : lo));
  }

  const oppField = view.players[other(me)].field.filter((x): x is string => x !== null);
  const oppBestAtk = Math.max(0, ...oppField.filter((i) => card(i).faceUp && card(i).position === 'attack').map((i) => def(i).atk));

  if (view.phase === 'main1' || view.phase === 'main2') {
    // 1. Normal summon the strongest worthwhile Diva, tributing the weakest.
    const summons = of('normalSummon').filter((a) => {
      const atk = def(a.card).atk;
      return a.tributes.every((t) => def(t).atk < atk);
    });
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
    // 2. Flip summon set Divas that can now win fights.
    const flip = of('flipSummon').find((a) => def(a.card).atk > oppBestAtk);
    if (flip) return flip;
    // 3. Shield weak attackers; unleash strong defenders.
    const pos = of('changePosition').find((a) => {
      const c = card(a.card), d = def(a.card);
      return c.position === 'attack' ? d.atk < oppBestAtk && d.def > d.atk : d.atk > oppBestAtk;
    });
    if (pos) return pos;
    return of('nextPhase')[0] ?? of('endTurn')[0];
  }

  if (view.phase === 'battle') {
    let best: Action | null = null;
    let bestScore = 0;
    for (const a of of('declareAttack')) {
      const atk = def(a.attacker).atk;
      let score = 0;
      if (a.target === null) score = 10000 + atk;
      else {
        const t = card(a.target);
        const td = view.defs[t.defId];
        if (!td) score = atk > UNKNOWN_DEF ? 2000 : 0;
        else if (t.position === 'attack') score = atk > td.atk ? 5000 + td.atk : 0;
        else score = atk > td.def ? 4000 + td.def : 0;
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
