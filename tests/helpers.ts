import raw from '../CARDS.json';
import {
  applyAction, createGame, expandDeck, loadCatalog,
  type Action, type CardInstance, type GameState, type PlayerId, type RulesConfig,
} from '../src/engine';

export const catalog = loadCatalog(raw);
export const deckA = expandDeck(catalog.decks[0]);
export const deckB = expandDeck(catalog.decks[1]);

export function newGame(seed = 1, config: Partial<RulesConfig> = {}): GameState {
  return createGame({ seed, decks: [deckA, deckB], names: ['Ava', 'Bot'], catalog: catalog.cards, config, firstPlayer: 0 });
}

let n = 0;
/** Test-only: conjure a card instance into a zone, bypassing the rules. */
export function place(
  s: GameState, p: PlayerId, defId: string, zone: 'hand' | 'field' | 'deck',
  opts: Partial<CardInstance> = {},
): string {
  const iid = `t${++n}`;
  s.defs[defId] = catalog.cards[defId];
  s.cards[iid] = {
    iid, defId, owner: p, zone, position: 'attack', faceUp: zone === 'field',
    summonedTurn: zone === 'field' ? 0 : null, positionChangedTurn: null, attacksThisTurn: 0, ...opts,
  };
  const pl = s.players[p];
  if (zone === 'hand') pl.hand.push(iid);
  else if (zone === 'deck') pl.deck.unshift(iid);
  else pl.field[pl.field.indexOf(null)] = iid;
  return iid;
}

/** Applies an action and throws if it was rejected. */
export function act(s: GameState, actor: PlayerId, action: Action): GameState {
  const r = applyAction(s, { actor, action });
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

export function toBattle(s: GameState): GameState {
  return act(s, s.activePlayer, { type: 'nextPhase' });
}

/** Ends turn 1 (player 0) so player 1 is in Main 1 of turn 2 and may battle. */
export function toTurn2(s: GameState): GameState {
  return act(s, 0, { type: 'endTurn' });
}
