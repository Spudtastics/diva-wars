import { useEffect, useMemo, useState } from 'react';
import {
  applyAction, chooseAction, createGame, expandDeck, getLegalActions, projectState, tributesRequired,
  type Action, type CardDef, type DeckList, type GameState, type PlayerId,
} from '../engine';
import { catalog } from '../data/catalog';
import { CardBack, CardFace, FieldCard } from './Card';
import { Modal } from './Modal';

const YOU: PlayerId = 0;
const CPU: PlayerId = 1;
const PHASE_LABEL = { draw: 'Draw', standby: 'Standby', main1: 'Main 1', battle: 'Battle', main2: 'Main 2', end: 'End' } as const;

type Selection =
  | { kind: 'none' }
  | { kind: 'hand'; card: string }
  | { kind: 'field'; card: string }
  | { kind: 'tribute'; card: string; position: 'attack' | 'set'; chosen: string[] }
  | { kind: 'attack'; attacker: string };

function newDuel(you: DeckList, cpu: DeckList): GameState {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return createGame({ seed, decks: [expandDeck(you), expandDeck(cpu)], names: ['Player', 'Computer'], catalog: catalog.cards });
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function Duel({ you, cpu, onExit }: { you: DeckList; cpu: DeckList; onExit: () => void }) {
  const [state, setState] = useState(() => newDuel(you, cpu));
  const [sel, setSel] = useState<Selection>({ kind: 'none' });
  const [inspect, setInspect] = useState<CardDef | null>(null);
  const [gyOf, setGyOf] = useState<PlayerId | null>(null);
  const [error, setError] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const view = useMemo(() => projectState(state, YOU), [state]);
  const legal = useMemo(() => getLegalActions(state, YOU), [state]);
  const cpuToAct = !state.outcome && (state.pending ? state.pending.player === CPU : state.activePlayer === CPU);

  const act = (action: Action) => {
    const r = applyAction(state, { actor: YOU, action, expectedRevision: state.revision });
    if (r.ok) {
      setState(r.state);
      setError('');
    } else setError(r.error);
    setSel({ kind: 'none' });
  };

  // Computer opponent: one action per tick so the player can follow along.
  useEffect(() => {
    if (!cpuToAct) return;
    const t = setTimeout(() => {
      const a = chooseAction(projectState(state, CPU), CPU);
      const r = a && applyAction(state, { actor: CPU, action: a, expectedRevision: state.revision });
      if (r && r.ok) setState(r.state);
      else console.error('Computer could not act', a, r);
    }, reducedMotion() ? 150 : 700);
    return () => clearTimeout(t);
  }, [state, cpuToAct]);

  const defOf = (iid: string): CardDef | undefined => view.defs[view.cards[iid]?.defId];
  const me = view.players[YOU];
  const opp = view.players[CPU];
  const has = (pred: (a: Action) => boolean) => legal.find(pred);

  // ----- click handlers -----
  const clickHand = (card: string) => setSel(sel.kind === 'hand' && sel.card === card ? { kind: 'none' } : { kind: 'hand', card });

  const clickOwnField = (card: string) => {
    if (sel.kind === 'tribute') {
      const chosen = sel.chosen.includes(card) ? sel.chosen.filter((c) => c !== card) : [...sel.chosen, card];
      setSel({ ...sel, chosen });
      return;
    }
    setSel(sel.kind === 'field' && sel.card === card ? { kind: 'none' } : { kind: 'field', card });
  };

  const clickOppField = (card: string) => {
    if (sel.kind === 'attack') {
      const a = has((x) => x.type === 'declareAttack' && x.attacker === sel.attacker && x.target === card);
      if (a) return act(a);
    }
    const d = defOf(card);
    if (d) setInspect(d);
  };

  // ----- action bar -----
  const bar: { label: string; onClick: () => void; primary?: boolean }[] = [];
  let prompt = '';
  if (state.outcome) prompt = '';
  else if (cpuToAct) prompt = 'The Computer is performing…';
  else if (state.pending?.player === YOU) prompt = `Hand limit: choose a card to discard (keep ${state.config.handLimit}).`;
  else if (view.phase === 'battle') prompt = 'Battle Phase — select one of your attack-position Divas to attack.';
  else prompt = `${PHASE_LABEL[view.phase]} — select a card in your hand or on your stage.`;

  if (sel.kind === 'hand') {
    const d = defOf(sel.card)!;
    const need = tributesRequired(d.level, state.config);
    const discard = has((a) => a.type === 'discard' && a.card === sel.card);
    if (discard) bar.push({ label: `Discard ${d.name}`, onClick: () => act(discard), primary: true });
    for (const position of ['attack', 'set'] as const) {
      const opts = legal.filter((a): a is Extract<Action, { type: 'normalSummon' }> => a.type === 'normalSummon' && a.card === sel.card && a.position === position);
      if (!opts.length) continue;
      const label = position === 'attack' ? 'Summon' : 'Set';
      if (need === 0) bar.push({ label: `${label} ${d.name}`, onClick: () => act(opts[0]), primary: position === 'attack' });
      else bar.push({ label: `${label} (tribute ${need})`, onClick: () => setSel({ kind: 'tribute', card: sel.card, position, chosen: [] }), primary: position === 'attack' });
    }
    if (!discard && !bar.length) prompt = need > 0 && view.phase.startsWith('main') ? `${d.name} needs ${need} tribute${need > 1 ? 's' : ''} to summon.` : `${d.name} cannot be summoned right now.`;
    bar.push({ label: 'Inspect', onClick: () => setInspect(d) });
  }
  if (sel.kind === 'tribute') {
    const d = defOf(sel.card)!;
    const need = tributesRequired(d.level, state.config);
    prompt = `Choose ${need} Diva${need > 1 ? 's' : ''} on your stage to tribute for ${d.name} (${sel.chosen.length}/${need}).`;
    const match = legal.find((a) => a.type === 'normalSummon' && a.card === sel.card && a.position === sel.position && sameSet(a.tributes, sel.chosen));
    if (match) bar.push({ label: 'Confirm tribute summon', onClick: () => act(match), primary: true });
  }
  if (sel.kind === 'field') {
    const c = view.cards[sel.card];
    const d = defOf(sel.card)!;
    const attacks = legal.filter((a) => a.type === 'declareAttack' && a.attacker === sel.card);
    const direct = attacks.find((a) => a.type === 'declareAttack' && a.target === null);
    if (direct) bar.push({ label: `Direct attack (${d.atk})`, onClick: () => act(direct), primary: true });
    else if (attacks.length) bar.push({ label: 'Attack…', onClick: () => setSel({ kind: 'attack', attacker: sel.card }), primary: true });
    const pos = has((a) => a.type === 'changePosition' && a.card === sel.card);
    if (pos) bar.push({ label: c.position === 'attack' ? 'Switch to defense' : 'Switch to attack', onClick: () => act(pos) });
    const flip = has((a) => a.type === 'flipSummon' && a.card === sel.card);
    if (flip) bar.push({ label: 'Flip summon', onClick: () => act(flip), primary: true });
    bar.push({ label: 'Inspect', onClick: () => setInspect(d) });
  }
  if (sel.kind === 'attack') prompt = `Choose a target for ${defOf(sel.attacker)!.name}.`;
  if (sel.kind !== 'none') bar.push({ label: 'Cancel', onClick: () => setSel({ kind: 'none' }) });

  const nextPhase = has((a) => a.type === 'nextPhase');
  const endTurn = has((a) => a.type === 'endTurn');

  const attackTargets = sel.kind === 'attack'
    ? new Set(legal.flatMap((a) => (a.type === 'declareAttack' && a.attacker === sel.attacker && a.target ? [a.target] : [])))
    : new Set<string>();
  const tributeable = sel.kind === 'tribute'
    ? new Set(legal.flatMap((a) => (a.type === 'normalSummon' && a.card === sel.card ? a.tributes : [])))
    : new Set<string>();

  const zones = (p: PlayerId) => (
    <div className="zones" role="group" aria-label={p === YOU ? 'Your stage' : 'Opponent stage'}>
      {view.players[p].field.map((iid, i) => {
        if (!iid) return <div key={i} className="zone empty" aria-label="Empty zone" />;
        const c = view.cards[iid];
        const classes = ['zone',
          sel.kind === 'field' && sel.card === iid && 'selected',
          attackTargets.has(iid) && 'targetable',
          tributeable.has(iid) && 'targetable',
          sel.kind === 'tribute' && sel.chosen.includes(iid) && 'selected',
          sel.kind === 'attack' && sel.attacker === iid && 'selected',
          c.attacksThisTurn > 0 && 'spent',
        ].filter(Boolean).join(' ');
        const d = defOf(iid);
        return (
          <button key={iid} className={classes}
            onClick={() => (p === YOU ? clickOwnField(iid) : clickOppField(iid))}
            aria-label={d && (c.faceUp || p === YOU) ? `${d.name}, ${c.faceUp ? '' : 'face-down '}${c.position} position, ${d.atk} ATK ${d.def} DEF` : 'Face-down Diva'}>
            <FieldCard def={d} faceUp={c.faceUp} position={c.position} />
          </button>
        );
      })}
    </div>
  );

  const piles = (p: PlayerId) => (
    <div className="piles">
      <div className="pile" aria-label={`Deck: ${view.players[p].deck.length} cards`}>
        <CardBack small />
        <span className="pile-count">{view.players[p].deck.length}</span>
        <span className="pile-label">Deck</span>
      </div>
      <button className="pile" onClick={() => setGyOf(p)} aria-label={`Graveyard: ${view.players[p].gy.length} cards`}>
        {view.players[p].gy.length ? <CardFace def={defOf(view.players[p].gy.at(-1)!)!} size="sm" /> : <div className="card card-sm pile-empty"><div className="card-body" /></div>}
        <span className="pile-count">{view.players[p].gy.length}</span>
        <span className="pile-label">GY</span>
      </button>
    </div>
  );

  const fameBar = (p: PlayerId) => {
    const pl = view.players[p];
    const pct = Math.max(0, Math.min(100, (pl.fame / state.config.startingFame) * 100));
    return (
      <div className={`fame ${view.activePlayer === p ? 'active' : ''}`}>
        <span className="fame-name">{p === YOU ? "You" : pl.name}</span>
        <span className="fame-value" aria-label={`${pl.name} Fame ${pl.fame}`}>{pl.fame}</span>
        <span className="fame-track"><span style={{ width: `${pct}%` }} /></span>
        <span className="fame-label">Fame</span>
      </div>
    );
  };

  return (
    <div className="duel">
      <header className="hud">
        <button className="ghost" onClick={() => (state.outcome ? onExit() : setConfirmLeave(true))}>☰ Menu</button>
        <ol className="phases" aria-label="Turn phases">
          {(Object.keys(PHASE_LABEL) as (keyof typeof PHASE_LABEL)[]).map((ph) => (
            <li key={ph} className={view.phase === ph ? 'now' : ''} aria-current={view.phase === ph ? 'step' : undefined}>{PHASE_LABEL[ph]}</li>
          ))}
        </ol>
        <span className="turn">Turn {view.turn} · {view.activePlayer === YOU ? 'Your turn' : 'Computer'}</span>
        <button className="ghost log-toggle" onClick={() => setLogOpen(!logOpen)} aria-expanded={logOpen}>📜 Log</button>
      </header>

      <main className="arena">
        <section className="side opp">
          {fameBar(CPU)}
          <div className="opp-hand" aria-label={`Opponent hand: ${opp.hand.length} cards`}>
            {opp.hand.map((iid) => <CardBack key={iid} small />)}
          </div>
          <div className="stage-row">{piles(CPU)}{zones(CPU)}</div>
        </section>

        <section className="centerline">
          <p className="prompt" role="status">{error ? <span className="error">{error}</span> : prompt}</p>
          <div className="bar">
            {bar.map((b) => <button key={b.label} className={b.primary ? 'gold' : ''} onClick={b.onClick}>{b.label}</button>)}
            {sel.kind === 'none' && !cpuToAct && nextPhase && (
              <button className="blue" onClick={() => act(nextPhase)}>{view.phase === 'main1' ? 'Battle Phase ▸' : 'Main Phase 2 ▸'}</button>
            )}
            {sel.kind === 'none' && !cpuToAct && endTurn && <button className="blue" onClick={() => act(endTurn)}>End Turn ⏭</button>}
          </div>
        </section>

        <section className="side you">
          <div className="stage-row">{zones(YOU)}{piles(YOU)}</div>
          {fameBar(YOU)}
        </section>
      </main>

      <footer className="hand" aria-label="Your hand">
        {me.hand.map((iid) => (
          <button key={iid} className={`hand-card ${sel.kind === 'hand' && sel.card === iid ? 'selected' : ''} ${legal.some((a) => (a.type === 'normalSummon' || a.type === 'discard') && a.card === iid) ? 'playable' : ''}`}
            onClick={() => clickHand(iid)} aria-label={`${defOf(iid)!.name}, level ${defOf(iid)!.level}`}>
            <CardFace def={defOf(iid)!} size="sm" />
          </button>
        ))}
      </footer>

      <aside className={`log ${logOpen ? 'open' : ''}`} aria-label="Duel log">
        <h2>Duel Log <button className="ghost log-close" onClick={() => setLogOpen(false)} aria-label="Close log">✕</button></h2>
        <ol>
          {[...view.log].reverse().map((e) => <li key={e.id}><span className="log-turn">T{e.turn}</span> {e.text}</li>)}
        </ol>
        <p className="log-seed">Match {state.matchId} · ruleset {state.rulesetVersion}</p>
      </aside>

      {inspect && (
        <Modal onClose={() => setInspect(null)} label={`Inspect ${inspect.name}`}>
          <div className="inspect">
            <CardFace def={inspect} size="lg" />
            <dl>
              <dt>Level</dt><dd>{inspect.level} — tributes required: {tributesRequired(inspect.level, state.config)}</dd>
              <dt>Elements</dt><dd>{inspect.elements.join(' / ')}</dd>
              <dt>Status</dt><dd>Fictional sandbox card. Not part of Generation I.</dd>
            </dl>
          </div>
        </Modal>
      )}

      {gyOf !== null && (
        <Modal onClose={() => setGyOf(null)} label={`${view.players[gyOf].name} graveyard`}>
          <h2>{view.players[gyOf].name} — Graveyard</h2>
          {view.players[gyOf].gy.length === 0 && <p>Empty.</p>}
          <div className="gallery">
            {view.players[gyOf].gy.map((iid) => (
              <button key={iid} className="plain" onClick={() => setInspect(defOf(iid)!)}><CardFace def={defOf(iid)!} size="sm" /></button>
            ))}
          </div>
        </Modal>
      )}

      {confirmLeave && (
        <Modal onClose={() => setConfirmLeave(false)} label="Leave duel">
          <h2>Leave the duel?</h2>
          <p>Leaving counts as conceding.</p>
          <div className="bar">
            <button className="gold" onClick={() => { act({ type: 'concede' }); setConfirmLeave(false); }}>Concede</button>
            <button onClick={onExit}>Quit to menu</button>
            <button onClick={() => setConfirmLeave(false)}>Keep playing</button>
          </div>
        </Modal>
      )}

      {state.outcome && (
        <div className={`result ${state.outcome.winner === YOU ? 'win' : state.outcome.winner === null ? 'draw' : 'lose'}`} role="dialog" aria-modal="true" aria-label="Duel result">
          <div className="result-card">
            <div className="crown">♛</div>
            <h1>{state.outcome.winner === YOU ? 'Victory' : state.outcome.winner === null ? 'Draw' : 'Defeat'}</h1>
            <p>
              {state.outcome.reason === 'concede' && (state.outcome.winner === YOU ? 'Your opponent conceded.' : 'You conceded.')}
              {state.outcome.reason === 'fame' && (state.outcome.winner === YOU ? 'The Crown is yours — your rival’s Fame has faded to nothing.' : state.outcome.winner === null ? 'Both performers lost all their Fame.' : 'Your Fame has faded. The Crown slips away…')}
              {state.outcome.reason === 'deck-out' && (state.outcome.winner === YOU ? 'Your opponent ran out of cards.' : 'You ran out of cards to draw.')}
            </p>
            <p className="result-stats">Turn {state.turn} · Fame {me.fame} – {opp.fame}</p>
            <div className="bar">
              <button className="gold" onClick={() => { setState(newDuel(you, cpu)); setSel({ kind: 'none' }); }}>Rematch</button>
              <button onClick={onExit}>Main menu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
