import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, tributesRequired } from '../src/engine/rules.ts';
import { applyAction, getLegalActions } from '../src/engine';
import { act, newGame, place } from './helpers';

describe('normal and tribute summoning', () => {
  it('summons a Level 4 or lower Diva without tribute', () => {
    const s0 = newGame();
    const c = place(s0, 0, 'SBX-005', 'hand');
    const s = act(s0, 0, { type: 'normalSummon', card: c, tributes: [], position: 'attack' });
    expect(s.players[0].field[0]).toBe(c);
    expect(s.cards[c]).toMatchObject({ zone: 'field', faceUp: true, position: 'attack', summonedTurn: 1 });
    expect(s.players[0].normalSummonsUsed).toBe(1);
  });

  it('sets a Diva face-down in defense position', () => {
    const s0 = newGame();
    const c = place(s0, 0, 'SBX-007', 'hand');
    const s = act(s0, 0, { type: 'normalSummon', card: c, tributes: [], position: 'set' });
    expect(s.cards[c]).toMatchObject({ faceUp: false, position: 'defense' });
  });

  it('requires one tribute for Level 5–6 and two for Level 7+', () => {
    const s0 = newGame();
    const lv6 = place(s0, 0, 'SBX-011', 'hand');
    const lv8 = place(s0, 0, 'SBX-015', 'hand');
    const t1 = place(s0, 0, 'SBX-001', 'field');
    const t2 = place(s0, 0, 'SBX-002', 'field');
    const legal = getLegalActions(s0, 0);
    expect(legal).toContainEqual({ type: 'normalSummon', card: lv6, tributes: [t1], position: 'attack' });
    expect(legal.some((a) => a.type === 'normalSummon' && a.card === lv6 && a.tributes.length !== 1)).toBe(false);
    expect(legal.some((a) => a.type === 'normalSummon' && a.card === lv8 && a.tributes.length !== 2)).toBe(false);

    const s = act(s0, 0, { type: 'normalSummon', card: lv8, tributes: [t2, t1], position: 'attack' });
    expect(s.players[0].gy).toEqual([t2, t1]);
    expect(s.cards[t1].zone).toBe('gy');
    expect(s.players[0].field.filter(Boolean)).toEqual([lv8]);
  });

  it('rejects an invalid summon without consuming the normal summon or changing state', () => {
    const s0 = newGame();
    const lv8 = place(s0, 0, 'SBX-015', 'hand');
    const t1 = place(s0, 0, 'SBX-001', 'field');
    const r = applyAction(s0, { actor: 0, action: { type: 'normalSummon', card: lv8, tributes: [t1], position: 'attack' } });
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s0);
    expect(s0.players[0].normalSummonsUsed).toBe(0);
    expect(s0.revision).toBe(0);
  });

  it('cannot tribute opponent Divas', () => {
    const s0 = newGame();
    const lv6 = place(s0, 0, 'SBX-011', 'hand');
    const theirs = place(s0, 1, 'SBX-001', 'field');
    const r = applyAction(s0, { actor: 0, action: { type: 'normalSummon', card: lv6, tributes: [theirs], position: 'attack' } });
    expect(r.ok).toBe(false);
  });

  it('allows only one normal summon per turn', () => {
    const s0 = newGame();
    const a = place(s0, 0, 'SBX-001', 'hand');
    const b = place(s0, 0, 'SBX-003', 'hand');
    const s = act(s0, 0, { type: 'normalSummon', card: a, tributes: [], position: 'attack' });
    expect(applyAction(s, { actor: 0, action: { type: 'normalSummon', card: b, tributes: [], position: 'attack' } }).ok).toBe(false);
    expect(getLegalActions(s, 0).some((x) => x.type === 'normalSummon')).toBe(false);
  });

  it('cannot summon into a full field without tributing', () => {
    const s0 = newGame();
    for (let i = 0; i < 5; i++) place(s0, 0, 'SBX-001', 'field');
    const c = place(s0, 0, 'SBX-003', 'hand');
    expect(getLegalActions(s0, 0).some((a) => a.type === 'normalSummon' && a.card === c)).toBe(false);
    const lv6 = place(s0, 0, 'SBX-011', 'hand');
    expect(getLegalActions(s0, 0).some((a) => a.type === 'normalSummon' && a.card === lv6)).toBe(true);
  });

  it('cannot summon during the opponent turn', () => {
    const s0 = newGame();
    const c = place(s0, 1, 'SBX-001', 'hand');
    expect(applyAction(s0, { actor: 1, action: { type: 'normalSummon', card: c, tributes: [], position: 'attack' } }).ok).toBe(false);
  });

  it('uses the Rulebook v1.0 tribute table: 0/1/2/3, and none for Level 11+', () => {
    const t = (lv: number) => tributesRequired(lv, DEFAULT_RULES);
    expect([1, 4, 5, 6, 7, 8, 9, 10].map(t)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(t(11)).toBe(Infinity);
    expect(t(12)).toBe(Infinity);
  });

  it('respects a configured tribute table', () => {
    const s0 = newGame(1, { tributeTable: [{ maxLevel: 99, tributes: 0 }] });
    const lv8 = place(s0, 0, 'SBX-015', 'hand');
    expect(act(s0, 0, { type: 'normalSummon', card: lv8, tributes: [], position: 'attack' }).players[0].field[0]).toBe(lv8);
  });
});

describe('positions', () => {
  it('cannot change position on the turn a Diva was summoned', () => {
    const s0 = newGame();
    const c = place(s0, 0, 'SBX-005', 'hand');
    const s = act(s0, 0, { type: 'normalSummon', card: c, tributes: [], position: 'attack' });
    expect(applyAction(s, { actor: 0, action: { type: 'changePosition', card: c } }).ok).toBe(false);
  });

  it('changes position once per turn and flip summons face-down Divas', () => {
    const s0 = newGame();
    const up = place(s0, 0, 'SBX-005', 'field');
    const down = place(s0, 0, 'SBX-007', 'field', { faceUp: false, position: 'defense' });
    let s = act(s0, 0, { type: 'changePosition', card: up });
    expect(s.cards[up].position).toBe('defense');
    expect(applyAction(s, { actor: 0, action: { type: 'changePosition', card: up } }).ok).toBe(false);
    expect(applyAction(s, { actor: 0, action: { type: 'changePosition', card: down } }).ok).toBe(false);
    s = act(s, 0, { type: 'flipSummon', card: down });
    expect(s.cards[down]).toMatchObject({ faceUp: true, position: 'attack' });
  });
});
