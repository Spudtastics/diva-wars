import type { CardDef, GameState, PlayerId } from './types.ts';

export const HIDDEN = 'hidden';

/**
 * The state as `viewer` is allowed to see it. The UI and the AI only ever read projections;
 * in multiplayer the server sends each player their own projection.
 * Hidden: both decks' contents and order, the opponent's hand, the opponent's face-down Divas,
 * definitions of unseen cards, owner-only log text and the RNG state.
 */
export function projectState(s: GameState, viewer: PlayerId): GameState {
  const v = structuredClone(s);
  v.rng = 0;
  const defs: Record<string, CardDef> = {};
  for (const c of Object.values(v.cards)) {
    if (c.zone === 'deck') {
      delete v.cards[c.iid];
      continue;
    }
    const visible =
      c.zone === 'gy' || c.owner === viewer || (c.zone === 'field' && c.faceUp);
    if (visible) defs[c.defId] = v.defs[c.defId];
    else c.defId = HIDDEN;
  }
  v.defs = defs;
  for (const p of v.players) p.deck = p.deck.map(() => HIDDEN);
  v.log = v.log.map(({ private: priv, ...e }) => (priv?.player === viewer ? { ...e, text: priv.text } : e));
  return v;
}
