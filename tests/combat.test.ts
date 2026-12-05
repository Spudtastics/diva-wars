import { describe, expect, it } from 'vitest';
import { applyAction, getLegalActions } from '../src/engine';
import { act, newGame, place, toBattle, toTurn2 } from './helpers';

// Player 1 attacks on turn 2 (player 0 cannot battle on turn 1).
function arena() {
  return toTurn2(newGame());
}

describe('combat', () => {
  it('attack vs attack: higher ATK wins and the loser takes the difference', () => {
    let s = arena();
    const atk = place(s, 1, 'SBX-011', 'field'); // 2400
    const def = place(s, 0, 'SBX-005', 'field'); // 1600
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: atk, target: def });
    expect(s.cards[def].zone).toBe('gy');
    expect(s.cards[atk].zone).toBe('field');
    expect(s.players[0].fame).toBe(8000 - 800);
  });

  it('attack vs attack: weaker attacker is destroyed and its controller takes damage', () => {
    let s = arena();
    const atk = place(s, 1, 'SBX-001', 'field'); // 900
    const def = place(s, 0, 'SBX-006', 'field'); // 1800
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: atk, target: def });
    expect(s.cards[atk].zone).toBe('gy');
    expect(s.players[1].fame).toBe(8000 - 900);
    expect(s.players[0].fame).toBe(8000);
  });

  it('equal ATK destroys both with no damage', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-008', 'field');
    const b = place(s, 0, 'SBX-008', 'field');
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: b });
    expect([s.cards[a].zone, s.cards[b].zone]).toEqual(['gy', 'gy']);
    expect(s.players.map((p) => p.fame)).toEqual([8000, 8000]);
  });

  it('zero ATK vs zero ATK: both survive (Rulebook v1.0 §6)', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-008', 'field');
    const b = place(s, 0, 'SBX-008', 'field');
    s.defs['SBX-008'] = { ...s.defs['SBX-008'], atk: 0 };
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: b });
    expect([s.cards[a].zone, s.cards[b].zone]).toEqual(['field', 'field']);
    expect(s.players.map((p) => p.fame)).toEqual([8000, 8000]);
  });

  it('attack vs defense: higher ATK destroys without damage; lower ATK takes the difference', () => {
    let s = arena();
    const strong = place(s, 1, 'SBX-011', 'field'); // 2400
    const weak = place(s, 1, 'SBX-003', 'field'); // 1200
    const wall = place(s, 0, 'SBX-007', 'field', { position: 'defense' }); // 1900 DEF
    s = toBattle(s);
    s = act(s, 1, { type: 'declareAttack', attacker: weak, target: wall });
    expect(s.cards[wall].zone).toBe('field');
    expect(s.cards[weak].zone).toBe('field');
    expect(s.players[1].fame).toBe(8000 - 700);
    s = act(s, 1, { type: 'declareAttack', attacker: strong, target: wall });
    expect(s.cards[wall].zone).toBe('gy');
    expect(s.players[0].fame).toBe(8000);
  });

  it('attack vs defense with equal values: nothing happens', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-008', 'field');
    const d = place(s, 0, 'SBX-008', 'field', { position: 'defense' });
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: d });
    expect([s.cards[a].zone, s.cards[d].zone]).toEqual(['field', 'field']);
    expect(s.players.map((p) => p.fame)).toEqual([8000, 8000]);
  });

  it('reveals a face-down defender at damage calculation', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-011', 'field');
    const d = place(s, 0, 'SBX-004', 'field', { faceUp: false, position: 'defense' });
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: d });
    expect(s.cards[d]).toMatchObject({ zone: 'gy', faceUp: true });
  });

  it('direct attack only when the opponent controls no Divas', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-006', 'field');
    s = toBattle(s);
    expect(getLegalActions(s, 1)).toContainEqual({ type: 'declareAttack', attacker: a, target: null });
    s = act(s, 1, { type: 'declareAttack', attacker: a, target: null });
    expect(s.players[0].fame).toBe(8000 - 1800);

    let s2 = arena();
    const b = place(s2, 1, 'SBX-006', 'field');
    place(s2, 0, 'SBX-001', 'field', { position: 'defense' });
    s2 = toBattle(s2);
    expect(applyAction(s2, { actor: 1, action: { type: 'declareAttack', attacker: b, target: null } }).ok).toBe(false);
  });

  it('each Diva attacks once; defense-position Divas cannot attack', () => {
    let s = arena();
    const a = place(s, 1, 'SBX-006', 'field');
    const d = place(s, 1, 'SBX-007', 'field', { position: 'defense' });
    s = toBattle(s);
    expect(getLegalActions(s, 1).some((x) => x.type === 'declareAttack' && x.attacker === d)).toBe(false);
    s = act(s, 1, { type: 'declareAttack', attacker: a, target: null });
    expect(applyAction(s, { actor: 1, action: { type: 'declareAttack', attacker: a, target: null } }).ok).toBe(false);
  });

  it('Fame never goes below zero', () => {
    let s = arena();
    s.players[0].fame = 500;
    const a = place(s, 1, 'SBX-015', 'field');
    s = act(toBattle(s), 1, { type: 'declareAttack', attacker: a, target: null });
    expect(s.players[0].fame).toBe(0);
  });
});
