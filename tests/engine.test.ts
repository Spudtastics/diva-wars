import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  expandDeck,
  applyAction, chooseAction, createGame, HIDDEN, loadCatalog, projectState, validateDeck,
  DEFAULT_RULES, type GameState, type PlayerId,
} from '../src/engine';
import { catalog, deckA, deckB, newGame } from './helpers';

function playOut(seed: number): { final: GameState; actions: number } {
  let s = createGame({ seed, decks: [deckA, deckB], names: ['A', 'B'], catalog: catalog.cards });
  let actions = 0;
  while (!s.outcome && actions < 5000) {
    const p: PlayerId = s.pending ? s.pending.player : s.activePlayer;
    const a = chooseAction(projectState(s, p), p);
    if (!a) throw new Error('AI returned no action on its turn');
    const r = applyAction(s, { actor: p, action: a, expectedRevision: s.revision });
    if (!r.ok) throw new Error(`AI chose illegal action: ${r.error} ${JSON.stringify(a)}`);
    s = r.state;
    actions++;
  }
  return { final: s, actions };
}

describe('engine integrity', () => {
  it('AI vs AI duels always finish using only legal actions', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { final } = playOut(seed);
      expect(final.outcome, `seed ${seed}`).not.toBeNull();
    }
  });

  it('is deterministic: same seed and actions give identical states', () => {
    expect(playOut(42).final).toEqual(playOut(42).final);
    expect(newGame(7)).toEqual(newGame(7));
    expect(playOut(42).final.log).not.toEqual(playOut(43).final.log);
  });

  it('never mutates the input state', () => {
    const s = newGame();
    const before = JSON.stringify(s);
    applyAction(s, { actor: 0, action: { type: 'endTurn' } });
    expect(JSON.stringify(s)).toBe(before);
  });

  it('projection hides decks, the opponent hand, face-down cards and private log text', () => {
    let s = newGame();
    s = applyAction(s, { actor: 0, action: { type: 'normalSummon', card: s.players[0].hand.find((c) => s.defs[s.cards[c].defId].level <= 4)!, tributes: [], position: 'set' } }).state;
    s = applyAction(s, { actor: 0, action: { type: 'endTurn' } }).state;
    const v = projectState(s, 1);
    const json = JSON.stringify(v);
    for (const iid of s.players[0].hand) expect(v.cards[iid].defId).toBe(HIDDEN);
    const setCard = s.players[0].field.find(Boolean)!;
    expect(v.cards[setCard].defId).toBe(HIDDEN);
    for (const iid of [...s.players[0].deck, ...s.players[1].deck]) expect(json).not.toContain(`"${iid}"`);
    expect(v.players[0].deck.every((x) => x === HIDDEN)).toBe(true);
    expect(v.rng).toBe(0);
    expect(json).not.toContain('"private"');
    const visibleDefIds = new Set(Object.values(v.cards).map((c) => c.defId));
    for (const id of Object.keys(v.defs)) expect(visibleDefIds.has(id)).toBe(true);
    // Own hand stays visible.
    for (const iid of s.players[1].hand) expect(v.cards[iid].defId).not.toBe(HIDDEN);
  });

  it('the engine has no UI or platform dependencies', () => {
    const dir = new URL('../src/engine/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const src = readFileSync(new URL(f, dir), 'utf8');
      expect(src, f).not.toMatch(/from ['"](react|react-dom|\.\.\/ui|\.\.\/data)/);
      expect(src, f).not.toMatch(/Math\.random|Date\.now|new Date/);
    }
  });
});

describe('card catalog and decks', () => {
  it('sandbox decks are legal under the prototype rules', () => {
    expect(validateDeck(deckA, catalog.cards, DEFAULT_RULES)).toEqual([]);
    expect(validateDeck(deckB, catalog.cards, DEFAULT_RULES)).toEqual([]);
  });

  it('rejects too many copies, unknown cards, disabled cards and wrong sizes', () => {
    const cards = { ...catalog.cards, X: { ...catalog.cards['SBX-001'], id: 'X', enabled: false } };
    const errs = validateDeck([...deckA.slice(0, 36), 'SBX-001', 'X', 'NOPE'], cards, DEFAULT_RULES);
    expect(errs.join('\n')).toMatch(/Too many copies of SBX-001/);
    expect(errs.join('\n')).toMatch(/X is not enabled/);
    expect(errs.join('\n')).toMatch(/Unknown card NOPE/);
    expect(errs.join('\n')).toMatch(/39/);
  });

  it('refuses to load the design archive or cards with effects', () => {
    const archive = JSON.parse(readFileSync(new URL('../design-archive/DIVA_WARS_Card_Database.json', import.meta.url), 'utf8'));
    expect(() => loadCatalog(archive)).toThrow();
    const bad = { kind: 'sandbox', cards: [{ ...catalog.cards['SBX-001'], effects: [{ text: 'x' }] }] };
    expect(() => loadCatalog(bad)).toThrow(/effects/);
  });

  it('every card is either a labeled sandbox card or an unchanged starter kit card', () => {
    const kit = JSON.parse(readFileSync(new URL('../design-archive/starter-kit-alpha-0.1/Deck_Manifest.json', import.meta.url), 'utf8'));
    for (const c of Object.values(catalog.cards)) {
      if (c.sandbox) {
        expect(c.id).toMatch(/^SBX-\d{3}$/);
        continue;
      }
      const [name, , elements, statLine, text] = kit.cards[String(Number(c.id.slice(5)))];
      expect(c.name).toBe(name);
      expect(c.text).toBe(text);
      expect(c.elements.map((e) => e[0].toUpperCase() + e.slice(1)).join(' / ')).toBe(elements);
      if (c.type === 'diva') expect(`Level ${c.level} | ATK ${c.atk} | DEF ${c.def}`).toBe(statLine);
      expect(c.effects).toEqual([]); // Diva abilities disabled in the kit
    }
  });

  it('starter kit decks match the kit manifest and are legal', () => {
    const kit = JSON.parse(readFileSync(new URL('../design-archive/starter-kit-alpha-0.1/Deck_Manifest.json', import.meta.url), 'utf8'));
    for (const [id, key] of [['KIT-A', 'A'], ['KIT-B', 'B']] as const) {
      const deck = catalog.decks.find((d) => d.id === id)!;
      const fromKit = Object.fromEntries(Object.entries(kit.decks[key] as Record<string, number>).map(([k, n]) => [`DW01-${k.padStart(3, '0')}`, n]));
      expect(deck.cards).toEqual(fromKit);
      expect(validateDeck(expandDeck(deck), catalog.cards, DEFAULT_RULES)).toEqual([]);
    }
  });

  it('refuses support cards without a registered effect handler', () => {
    const song = Object.values(catalog.cards).find((c) => c.type === 'song')!;
    expect(() => loadCatalog({ kind: 'alpha', cards: [{ ...song, effect: 'eval-the-card-text' }] })).toThrow(/handler/);
    expect(() => loadCatalog({ kind: 'alpha', cards: [{ ...song, effect: undefined }] })).toThrow(/handler/);
  });
});
