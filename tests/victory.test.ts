import { describe, expect, it } from 'vitest';
import { applyAction, getLegalActions } from '../src/engine';
import { act, newGame, place, toBattle, toTurn2 } from './helpers';

describe('victory conditions', () => {
  it('reducing opposing Fame to zero wins', () => {
    let s = toTurn2(newGame());
    s.players[0].fame = 1000;
    const a = place(s, 1, 'SBX-006', 'field');
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: null });
    expect(s.outcome).toEqual({ winner: 1, reason: 'fame' });
  });

  it('losing your own Fame by attacking a stronger Diva loses', () => {
    let s = toTurn2(newGame());
    s.players[1].fame = 100;
    const a = place(s, 1, 'SBX-001', 'field');
    const d = place(s, 0, 'SBX-007', 'field', { position: 'defense' });
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: d });
    expect(s.outcome).toEqual({ winner: 0, reason: 'fame' });
  });

  it('a mandatory draw from an empty deck loses', () => {
    let s = newGame();
    s.players[1].deck = [];
    s = act(s, 0, { type: 'endTurn' });
    expect(s.outcome).toEqual({ winner: 0, reason: 'deck-out' });
  });

  it('conceding loses, and either player may concede at any time', () => {
    const s = act(newGame(), 1, { type: 'concede' });
    expect(s.outcome).toEqual({ winner: 0, reason: 'concede' });
  });

  it('no actions are accepted after the duel ends', () => {
    const s = act(newGame(), 0, { type: 'concede' });
    expect(getLegalActions(s, 0)).toEqual([]);
    const r = applyAction(s, { actor: 1, action: { type: 'concede' } });
    expect(r.ok).toBe(false);
  });
});
