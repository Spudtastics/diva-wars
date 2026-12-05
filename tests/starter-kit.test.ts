// Starter kit (design-archive/starter-kit-alpha-0.1/): the guide's nine scripted checks (page 4) as
// executable tests, plus one test per support card behaviour. Player 0 = A Inferno, player 1 = B Tidal.
import { describe, expect, it } from 'vitest';
import { getLegalActions, HIDDEN, projectState, stats, type Action, type GameState, type PlayerId } from '../src/engine';
import { act, newKitGame, place } from './helpers';

const JANIS = 'DW01-019', TYLA = 'DW01-071', KIM = 'DW01-032', OLIVIA = 'DW01-064', KELLY = 'DW01-049';
const TONI = 'DW01-037', PATSY = 'DW01-020', GRACIE = 'DW01-072', SABRINA = 'DW01-066', SZA = 'DW01-069';
const STRONGER = 'DW01-073', RESPECT = 'DW01-077', FIREWORK = 'DW01-078', UNBREAK = 'DW01-079', ROLLING = 'DW01-080';
const WRECKING = 'DW01-094', FIGHTER = 'DW01-096', SUBG = 'DW01-097', NMT = 'DW01-098';
const BODYGUARD = 'DW01-110', LEMONADE = 'DW01-114', INFERNO = 'DW01-118', PALACE = 'DW01-119';

const endTurn = (s: GameState) => act(s, s.activePlayer, { type: 'endTurn' });
/** Turn 3, player 0 in Main 1 (may battle). */
const turn3 = () => endTurn(endTurn(newKitGame()));
/** Turn 2, player 1 in Main 1. */
const turn2 = () => endTurn(newKitGame());
const battle = (s: GameState) => act(s, s.activePlayer, { type: 'nextPhase' });
const attack = (s: GameState, attacker: string, target: string | null) =>
  act(s, s.activePlayer, { type: 'declareAttack', attacker, target });
const use = (s: GameState, p: PlayerId, card: string, targets: string[] = [], part: 'activate' | 'II' | 'ability' = 'activate') =>
  act(s, p, { type: 'activate', card, part, targets });
const can = (s: GameState, p: PlayerId, pred: (a: Action) => boolean) => getLegalActions(s, p).some(pred);
const fame = (s: GameState) => s.players.map((p) => p.fame);

describe('starter kit scripted checks (guide page 4)', () => {
  it('1. Janis 1900 ATK vs Tyla: 1700 ATK destroyed for 200; 1900 DEF both survive', () => {
    let s = turn3();
    const janis = place(s, 0, JANIS, 'field');
    const tyla = place(s, 1, TYLA, 'field');
    s = attack(battle(s), janis, tyla);
    expect(s.cards[tyla].zone).toBe('gy');
    expect(fame(s)).toEqual([8000, 7800]);

    s = turn3();
    const j2 = place(s, 0, JANIS, 'field');
    const t2 = place(s, 1, TYLA, 'field', { position: 'defense' });
    s = attack(battle(s), j2, t2);
    expect([s.cards[j2].zone, s.cards[t2].zone]).toEqual(['field', 'field']);
    expect(fame(s)).toEqual([8000, 8000]);
  });

  it('2. Inferno: Janis 2400 beats Tyla for 700 + 500 Burning Triumph, only once per turn', () => {
    let s = turn3();
    place(s, 0, INFERNO, 'stage');
    const janis = place(s, 0, JANIS, 'field');
    const kim = place(s, 0, KIM, 'field');
    const [t1, t2] = [place(s, 1, TYLA, 'field'), place(s, 1, TYLA, 'field')];
    expect(stats(s, janis).atk).toBe(2400);
    s = attack(battle(s), janis, t1);
    expect(fame(s)[1]).toBe(8000 - 700 - 500);
    s = attack(s, kim, t2); // Kim Wilde (Fire) 2200 vs 1700: no second Triumph
    expect(fame(s)[1]).toBe(6800 - 500);
  });

  it('3. Palace: Tyla 2400 DEF vs Janis 1900 costs the attacker 500 and heals 500; with both Stages no damage, heal 500', () => {
    let s = turn3();
    place(s, 1, PALACE, 'stage');
    const janis = place(s, 0, JANIS, 'field');
    const tyla = place(s, 1, TYLA, 'field', { position: 'defense' });
    s = attack(battle(s), janis, tyla);
    expect(fame(s)).toEqual([7500, 8500]);

    s = turn3();
    place(s, 0, INFERNO, 'stage');
    place(s, 1, PALACE, 'stage');
    const j2 = place(s, 0, JANIS, 'field');
    const t2 = place(s, 1, TYLA, 'field', { position: 'defense' });
    s = attack(battle(s), j2, t2);
    expect(fame(s)).toEqual([8000, 8500]);
  });

  it('4. Undertow with a Water ally: pay 500, Olivia to DEF and 1900 → 1400; illegal at 500 FP', () => {
    let s = turn2();
    const palace = place(s, 1, PALACE, 'stage');
    place(s, 1, TYLA, 'field');
    const olivia = place(s, 0, OLIVIA, 'field');
    s = use(s, 1, palace, [olivia], 'ability');
    expect(s.cards[olivia].position).toBe('defense');
    expect(stats(s, olivia).def).toBe(1400);
    expect(fame(s)[1]).toBe(7500);
    expect(stats(endTurn(s), olivia).def).toBe(1900); // "this turn" only

    const low = turn2();
    const p2 = place(low, 1, PALACE, 'stage');
    place(low, 1, TYLA, 'field');
    place(low, 0, OLIVIA, 'field');
    low.players[1].fame = 500;
    expect(can(low, 1, (a) => a.type === 'activate' && a.card === p2)).toBe(false);
  });

  it('5. Rolling in the Deep removes a Stage and its bonus; Respect cannot respond (target is not a Diva)', () => {
    let s = turn2();
    const inferno = place(s, 0, INFERNO, 'stage');
    const janis = place(s, 0, JANIS, 'field');
    const rolling = place(s, 1, ROLLING, 'hand');
    expect(stats(s, janis).atk).toBe(2400);
    s = use(s, 1, rolling, [inferno]);
    expect(s.cards[inferno].zone).toBe('gy');
    expect(stats(s, janis).atk).toBe(1900);

    let t = turn3();
    const palace = place(t, 1, PALACE, 'stage');
    place(t, 1, RESPECT, 'support');
    const roll = place(t, 0, ROLLING, 'hand');
    t = use(t, 0, roll, [palace]);
    expect(t.window).toBeNull(); // Respect had no legal response: the chain resolved at once
    expect(t.cards[palace].zone).toBe('gy');
  });

  it('6. Fighter after a battle loss; a previously Set Respect negates it (resolves first): no boost', () => {
    let s = turn3();
    const fighter = place(s, 0, FIGHTER, 'support');
    const janis = place(s, 0, JANIS, 'field');
    const gracie = place(s, 0, GRACIE, 'field');
    const respect = place(s, 1, RESPECT, 'support');
    const sza = place(s, 1, SZA, 'field');
    s = attack(battle(s), janis, sza);
    expect(s.cards[janis].zone).toBe('gy');
    expect(s.window?.event).toEqual({ kind: 'destroyed', players: [0] });
    s = use(s, 0, fighter, [gracie]);
    expect(s.window?.priority).toBe(1);
    s = use(s, 1, respect);
    expect(s.window).toBeNull();
    expect(stats(s, gracie).atk).toBe(1400);
    expect([s.cards[fighter].zone, s.cards[respect].zone]).toEqual(['gy', 'gy']);
  });

  it('7. The Bodyguard: I on activation, II next own Standby, III the one after: gain 1500 once', () => {
    let s = turn2();
    const bg = place(s, 1, BODYGUARD, 'hand');
    s = use(s, 1, bg);
    expect(s.cards[bg].track).toBe(1);
    s = endTurn(endTurn(s)); // turn 4, Bea's Standby
    expect(s.pending).toEqual({ type: 'standby', player: 1 });
    s = act(s, 1, { type: 'advanceAlbum', card: bg });
    expect([s.cards[bg].track, s.phase]).toEqual([2, 'main1']);
    s = endTurn(endTurn(s));
    s = act(s, 1, { type: 'advanceAlbum', card: bg });
    expect(s.cards[bg].track).toBe(3);
    expect(fame(s)[1]).toBe(9500);
    s = endTurn(endTurn(s));
    expect(s.pending).toBeNull(); // nothing left to advance
    expect(fame(s)[1]).toBe(9500);
    expect(can(s, 1, (a) => a.type === 'discard' || (a.type === 'activate' && a.card === bg && a.part === 'activate'))).toBe(false);
  });

  it('8. Replacing Inferno with a new copy: the old one goes to the HOF (not destroyed); the bonus needs resolution', () => {
    let s = turn3();
    const old = place(s, 0, INFERNO, 'stage');
    const janis = place(s, 0, JANIS, 'field');
    const fresh = place(s, 0, INFERNO, 'hand');
    s = use(s, 0, fresh);
    expect(s.cards[old].zone).toBe('gy');
    expect(s.log.some((l) => /Inferno Arena is destroyed/.test(l.text))).toBe(false);
    expect([s.players[0].stage, s.cards[fresh].track]).toEqual([fresh, 1]);
    expect(stats(s, janis).atk).toBe(2400);
    const midChain = structuredClone(s);
    midChain.cards[fresh].track = 0; // as it is while the activation is still on the chain
    expect(stats(midChain, janis).atk).toBe(1900);
  });

  it('9. Pay-500 effects need more than 500 FP; at 0 FP after battle the duel ends before healing', () => {
    const s = turn3();
    const inferno = place(s, 0, INFERNO, 'stage');
    place(s, 0, JANIS, 'field');
    const ability = (a: Action) => a.type === 'activate' && a.card === inferno && a.part === 'ability';
    s.players[0].fame = 500;
    expect(can(s, 0, ability)).toBe(false);
    s.players[0].fame = 501;
    expect(can(s, 0, ability)).toBe(true);

    let t = turn3();
    place(t, 1, PALACE, 'stage');
    const janis = place(t, 0, JANIS, 'field');
    const tyla = place(t, 1, TYLA, 'field', { position: 'defense' });
    t.players[0].fame = 500;
    t = attack(battle(t), janis, tyla);
    expect(t.outcome).toEqual({ winner: 1, reason: 'fame' });
    expect(fame(t)).toEqual([0, 8000]);
  });
});

describe('starter kit support cards', () => {
  it('Traps cannot be activated the turn they are Set, and one-use cards go to the HOF', () => {
    let s = turn3();
    const fighter = place(s, 0, FIGHTER, 'hand');
    s = act(s, 0, { type: 'setSupport', card: fighter });
    const janis = place(s, 0, JANIS, 'field');
    place(s, 0, GRACIE, 'field');
    const sza = place(s, 1, SZA, 'field');
    s = attack(battle(s), janis, sza);
    expect(s.window).toBeNull(); // the Fighter Set this turn gave no response window
    expect(s.cards[fighter].zone).toBe('support');
  });

  it('No More Tears negates the second attack declaration and ends the Battle Phase', () => {
    let s = turn3();
    const nmt = place(s, 1, NMT, 'support');
    const [janis, kim] = [place(s, 0, JANIS, 'field'), place(s, 0, KIM, 'field')];
    const gracie = place(s, 1, GRACIE, 'field', { position: 'defense' });
    s = attack(battle(s), janis, gracie); // first declaration: no window for No More Tears
    expect(s.window).toBeNull();
    s = attack(s, kim, gracie);
    expect(s.window?.priority).toBe(1);
    s = use(s, 1, nmt);
    expect(s.phase).toBe('main2');
    expect(fame(s)).toEqual([8000 - 100, 8500]); // first attack: 1900 ATK into 2000 DEF; then +500 from No More Tears
    expect(s.cards[kim].attacksThisTurn).toBe(1); // a negated attack is consumed
  });

  it('Wrecking Ball answers a Normal Summon by destroying a face-up opposing support card', () => {
    let s = turn2();
    const wb = place(s, 0, WRECKING, 'support');
    const bg = place(s, 1, BODYGUARD, 'support', { faceUp: true, track: 1 });
    const patsy = place(s, 1, PATSY, 'hand');
    s = act(s, 1, { type: 'normalSummon', card: patsy, tributes: [], position: 'attack' });
    expect(s.window?.priority).toBe(0);
    s = use(s, 0, wb, [bg]);
    expect(s.cards[bg].zone).toBe('gy');
    expect(s.cards[bg].track).toBe(0); // leaving resets tracks
  });

  it('Since U Been Gone draws 1, then may Special Summon a Level 4 or lower Diva in DEF that cannot be Tributed this turn', () => {
    let s = turn3();
    const subg = place(s, 1, SUBG, 'support');
    const janis = place(s, 0, JANIS, 'field');
    const gracie = place(s, 1, GRACIE, 'field');
    const patsy = place(s, 1, PATSY, 'hand');
    s = attack(battle(s), janis, gracie);
    const handBefore = s.players[1].hand.length;
    s = use(s, 1, subg);
    expect(s.players[1].hand.length).toBe(handBefore + 1);
    expect(s.pending).toMatchObject({ type: 'choose', player: 1, kind: 'special-summon' });
    s = act(s, 1, { type: 'choose', card: patsy });
    expect(s.cards[patsy]).toMatchObject({ zone: 'field', position: 'defense', faceUp: true, noTributeTurn: s.turn });
  });

  it('Unbreak My Heart heals 1500 (2500 at 2000 or less); with Toni Braxton +1000 and may return a Water/Spirit Lv4', () => {
    let s = turn2();
    const umh = place(s, 1, UNBREAK, 'hand');
    s = use(s, 1, umh);
    expect(fame(s)[1]).toBe(9500);

    let t = turn2();
    t.players[1].fame = 2000;
    place(t, 1, TONI, 'field');
    const gracie = place(t, 1, GRACIE, 'hand');
    t.players[1].hand.splice(t.players[1].hand.indexOf(gracie), 1);
    t.players[1].gy.push(gracie);
    t.cards[gracie] = { ...t.cards[gracie], zone: 'gy', faceUp: true };
    t = use(t, 1, place(t, 1, UNBREAK, 'hand'));
    expect(fame(t)[1]).toBe(2000 + 2500 + 1000);
    t = act(t, 1, { type: 'choose', card: gracie });
    expect(t.players[1].hand).toContain(gracie);
  });

  it('Stronger on Kelly Clarkson: +1000 ATK, +500 DEF and survives her first battle destruction', () => {
    let s = turn3();
    const kelly = place(s, 0, KELLY, 'field');
    const sza = place(s, 1, SZA, 'field', { mods: [{ atk: 2000, def: 0, until: 99, by: 1, source: 'test' }] });
    s = use(s, 0, place(s, 0, STRONGER, 'hand'), [kelly]);
    expect(stats(s, kelly)).toEqual({ atk: 3500, def: 2600 });
    s = attack(battle(s), kelly, sza); // 3500 vs 4400
    expect(s.cards[kelly].zone).toBe('field');
    expect(fame(s)[0]).toBe(8000 - 900);
    expect(stats(endTurn(s), kelly).atk).toBe(2500); // expires at the End Phase
  });

  it('Firework: +700 ATK and the first battle win this turn burns 500', () => {
    let s = turn3();
    const janis = place(s, 0, JANIS, 'field');
    const tyla = place(s, 1, TYLA, 'field');
    s = use(s, 0, place(s, 0, FIREWORK, 'hand'), [janis]);
    s = attack(battle(s), janis, tyla);
    expect(fame(s)[1]).toBe(8000 - 900 - 500);
  });

  it('Lemonade: +400/+400 to Fire/Light with 2+ allies; Freedom clears opposing reductions; Formation on III', () => {
    let s = turn3();
    const lem = place(s, 0, LEMONADE, 'support', { faceUp: true, track: 2 });
    const janis = place(s, 0, JANIS, 'field', { mods: [{ atk: 0, def: -500, until: 99, by: 1, source: 'The Sunken Palace' }] });
    const sabrina = place(s, 0, SABRINA, 'field');
    expect(stats(s, janis)).toEqual({ atk: 2300, def: 900 });
    s = use(s, 0, lem, [janis], 'II');
    expect(stats(s, janis)).toEqual({ atk: 2300, def: 1400 });
    expect(fame(s)[0]).toBe(7500);

    s = endTurn(endTurn(s)); // turn 5 Standby
    s = act(s, 0, { type: 'advanceAlbum', card: lem });
    expect(s.cards[lem].track).toBe(3);
    expect(stats(s, sabrina)).toEqual({ atk: 1800 + 400 + 500, def: 1600 + 400 + 500 });
    s = endTurn(s);
    expect(stats(s, sabrina).atk).toBe(2700); // lasts through the opponent's next turn
    s = endTurn(s);
    expect(stats(s, sabrina).atk).toBe(2200);
  });

  it('The Bodyguard track II pays 500 to negate an attack on a face-up ally', () => {
    let s = turn3();
    const bg = place(s, 1, BODYGUARD, 'support', { faceUp: true, track: 2 });
    const janis = place(s, 0, JANIS, 'field');
    const gracie = place(s, 1, GRACIE, 'field');
    expect(stats(s, gracie).def).toBe(2500); // track I: Spirit +500 DEF
    s = attack(battle(s), janis, gracie);
    s = use(s, 1, bg, [], 'II');
    expect(s.cards[gracie].zone).toBe('field');
    expect(fame(s)).toEqual([8000, 7500]);
  });

  it('opponents never see Set support cards', () => {
    const s = turn3();
    const set = place(s, 0, FIGHTER, 'support');
    expect(projectState(s, 1).cards[set].defId).toBe(HIDDEN);
    expect(projectState(s, 0).cards[set].defId).toBe(FIGHTER);
  });
});

describe('starter kit: computer vs computer', () => {
  /** Who must act next: a pending choice, then whoever holds priority in a window, then the turn player. */
  const actor = (s: GameState): PlayerId => (s.pending ? s.pending.player : s.window ? s.window.priority : s.activePlayer);

  it('plays full Inferno vs Tidal duels using only legal actions, on projections, to a finish', async () => {
    const { chooseAction, createGame, applyAction } = await import('../src/engine');
    const { catalog, kitA, kitB } = await import('./helpers');
    let finished = 0;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      let s = createGame({ seed, decks: [kitA, kitB], names: ['A', 'B'], catalog: catalog.cards });
      for (let i = 0; i < 4000 && !s.outcome; i++) {
        const p = actor(s);
        const a = chooseAction(projectState(s, p), p);
        expect(a, `seed ${seed} step ${i}: no action for player ${p}`).not.toBeNull();
        if (a!.type === 'activate') seen.add(s.defs[s.cards[a!.card].defId].effect + ':' + a!.part);
        const r = applyAction(s, { actor: p, action: a! });
        expect(r.ok, `seed ${seed} step ${i}: ${!r.ok && r.error}`).toBe(true);
        s = r.state;
      }
      if (s.outcome) finished++;
    }
    expect(finished).toBe(30);
    // Most support effects actually get used across these games.
    expect(seen.size).toBeGreaterThanOrEqual(12);
  });
});
