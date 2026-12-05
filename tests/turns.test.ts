import { describe, expect, it } from 'vitest';
import { applyAction, getLegalActions } from '../src/engine';
import { act, newGame, place } from './helpers';

describe('setup and turn transitions', () => {
  it('deals five cards each; first player skips the first draw', () => {
    const s = newGame();
    expect(s.turn).toBe(1);
    expect(s.activePlayer).toBe(0);
    expect(s.phase).toBe('main1');
    expect(s.players[0].hand).toHaveLength(5);
    expect(s.players[1].hand).toHaveLength(5);
    expect(s.players[0].deck).toHaveLength(35);
  });

  it('first player cannot enter the Battle Phase on turn 1', () => {
    const s = newGame();
    expect(getLegalActions(s, 0).some((a) => a.type === 'nextPhase')).toBe(false);
    expect(applyAction(s, { actor: 0, action: { type: 'nextPhase' } }).ok).toBe(false);
  });

  it('passes the turn and the next player draws', () => {
    const s = act(newGame(), 0, { type: 'endTurn' });
    expect(s.turn).toBe(2);
    expect(s.activePlayer).toBe(1);
    expect(s.phase).toBe('main1');
    expect(s.players[1].hand).toHaveLength(6);
  });

  it('follows Main 1 → Battle → Main 2 → End', () => {
    let s = act(newGame(), 0, { type: 'endTurn' });
    s = act(s, 1, { type: 'nextPhase' });
    expect(s.phase).toBe('battle');
    s = act(s, 1, { type: 'nextPhase' });
    expect(s.phase).toBe('main2');
    expect(getLegalActions(s, 1).some((a) => a.type === 'nextPhase')).toBe(false);
    s = act(s, 1, { type: 'endTurn' });
    expect(s.activePlayer).toBe(0);
    expect(s.turn).toBe(3);
  });

  it('the inactive player can only concede', () => {
    const s = newGame();
    expect(getLegalActions(s, 1)).toEqual([{ type: 'concede' }]);
    expect(applyAction(s, { actor: 1, action: { type: 'endTurn' } }).ok).toBe(false);
  });

  it('resets the normal summon and attack counters each turn', () => {
    let s = newGame();
    const c = place(s, 0, 'SBX-001', 'hand');
    s = act(s, 0, { type: 'normalSummon', card: c, tributes: [], position: 'attack' });
    s = act(s, 0, { type: 'endTurn' });
    s = act(s, 1, { type: 'endTurn' });
    expect(s.players[0].normalSummonsUsed).toBe(0);
  });

  it('enforces the hand limit with a discard before the turn passes', () => {
    let s = newGame();
    place(s, 0, 'SBX-001', 'hand');
    place(s, 0, 'SBX-002', 'hand');
    place(s, 0, 'SBX-003', 'hand'); // 8 cards; Rulebook v1.0 limit is 7
    s = act(s, 0, { type: 'endTurn' });
    expect(s.pending).toEqual({ type: 'discard', player: 0 });
    expect(s.activePlayer).toBe(0);
    const legal = getLegalActions(s, 0);
    expect(legal.every((a) => a.type === 'discard' || a.type === 'concede')).toBe(true);
    s = act(s, 0, { type: 'discard', card: s.players[0].hand[0] });
    expect(s.pending).toBeNull();
    expect(s.activePlayer).toBe(1);
    expect(s.players[0].hand).toHaveLength(7);
  });

  it('rejects stale and malformed actions', () => {
    const s = newGame();
    expect(applyAction(s, { actor: 0, action: { type: 'endTurn' }, expectedRevision: 5 }).ok).toBe(false);
    expect(applyAction(s, { actor: 0, action: { type: 'endTurn', sneaky: 1 } as never }).ok).toBe(false);
    expect(applyAction(s, { actor: 0, action: null as never }).ok).toBe(false);
    expect(applyAction(s, { actor: 0, action: { type: 'endTurn' }, expectedRevision: 0 }).ok).toBe(true);
  });
});
