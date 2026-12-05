import { useMemo, useState } from 'react';
import {
  actorOf, getLegalActions, other, stats, tributesRequired,
  type Action, type CardDef, type GameState, type PlayerId,
} from '../engine';
import { CardBack, CardFace, FieldCard, SupportCard, typeLabel } from './Card';
import { Modal } from './Modal';

const PHASE_LABEL = { draw: 'Draw', standby: 'Standby', main1: 'Main 1', battle: 'Battle', main2: 'Main 2', end: 'End' } as const;
const ROMAN = ['', 'I', 'II', 'III'];

type Selection =
  | { kind: 'none' }
  | { kind: 'hand'; card: string }
  | { kind: 'field'; card: string }
  | { kind: 'support'; card: string }
  | { kind: 'tribute'; card: string; position: 'attack' | 'set'; chosen: string[] }
  | { kind: 'attack'; attacker: string };

type Activate = Extract<Action, { type: 'activate' }>;
type BarButton = { label: string; onClick: () => void; primary?: boolean; action?: Action };

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

export interface BoardProps {
  /** The viewer's own projection; the board never sees hidden information. */
  view: GameState;
  seat: PlayerId;
  onAction: (a: Action) => void;
  error: string;
  /** Extra status line, e.g. "Opponent disconnected". */
  banner?: string;
  onRematch: () => void;
  rematchLabel?: string;
  rematchDisabled?: boolean;
  onExit: () => void;
}

/** The battlefield. Shared by the local (vs computer) and online duels. */
export function Board({ view, seat, onAction, error, banner, onRematch, rematchLabel = 'Rematch', rematchDisabled, onExit }: BoardProps) {
  const [sel, setSel] = useState<Selection>({ kind: 'none' });
  const [inspect, setInspect] = useState<CardDef | null>(null);
  const [gyOf, setGyOf] = useState<PlayerId | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const oppSeat = other(seat);
  // Legal actions computed from the projection equal the server's for this seat (only own cards matter).
  const legal = useMemo(() => getLegalActions(view, seat), [view, seat]);
  const waiting = !view.outcome && actorOf(view) !== seat;

  const act = (action: Action) => {
    onAction(action);
    setSel({ kind: 'none' });
  };

  const defOf = (iid: string): CardDef | undefined => view.defs[view.cards[iid]?.defId];
  const nameOf = (iid: string) => defOf(iid)?.name ?? 'a face-down card';
  const mine = view.players[seat];
  const theirs = view.players[oppSeat];
  const who = (p: PlayerId) => (p === seat ? 'You' : view.players[p].name);
  const has = (pred: (a: Action) => boolean) => legal.find(pred);

  /** Button label for an activation; same-named targets get their zone number. */
  const activateLabel = (a: Activate) => {
    const d = defOf(a.card)!;
    const base = a.part === 'II' ? `${d.name}: track II (pay 500)` : a.part === 'ability' ? `${d.name}: ability (pay 500)` : `Activate ${d.name}`;
    if (!a.targets.length) return base;
    const t = a.targets[0];
    const c = view.cards[t];
    const pl = view.players[c.owner];
    const slot = c.zone === 'field' ? pl.field.indexOf(t) : pl.support.indexOf(t);
    const dupes = Object.values(view.cards).filter((x) => x.zone === c.zone && x.owner === c.owner && x.defId === c.defId).length > 1;
    return `${base} → ${c.owner === seat ? '' : `${who(c.owner)}'s `}${nameOf(t)}${dupes && slot >= 0 ? ` (zone ${slot + 1})` : ''}`;
  };
  const activations = (pred: (a: Activate) => boolean): BarButton[] =>
    legal.filter((a): a is Activate => a.type === 'activate' && pred(a)).map((a) => ({ label: activateLabel(a), onClick: () => act(a), primary: true, action: a }));

  // ----- click handlers -----
  const bar: BarButton[] = [];
  const clickHand = (card: string) => setSel(sel.kind === 'hand' && sel.card === card ? { kind: 'none' } : { kind: 'hand', card });

  /** Clicking a highlighted target runs the one offered action that targets it. */
  const tryTarget = (card: string) => {
    const hits = bar.filter((b) => b.action?.type === 'activate' && b.action.targets.includes(card));
    if (hits.length === 1) {
      hits[0].onClick();
      return true;
    }
    return false;
  };

  const clickOwnField = (card: string) => {
    if (tryTarget(card)) return;
    if (sel.kind === 'tribute') {
      const chosen = sel.chosen.includes(card) ? sel.chosen.filter((c) => c !== card) : [...sel.chosen, card];
      setSel({ ...sel, chosen });
      return;
    }
    setSel(sel.kind === 'field' && sel.card === card ? { kind: 'none' } : { kind: 'field', card });
  };

  const clickOppField = (card: string) => {
    if (tryTarget(card)) return;
    if (sel.kind === 'attack') {
      const a = has((x) => x.type === 'declareAttack' && x.attacker === sel.attacker && x.target === card);
      if (a) return act(a);
    }
    const d = defOf(card);
    if (d) setInspect(d);
  };

  const clickSupport = (card: string, p: PlayerId) => {
    if (tryTarget(card)) return;
    if (p === seat) setSel(sel.kind === 'support' && sel.card === card ? { kind: 'none' } : { kind: 'support', card });
    else if (view.cards[card].faceUp && defOf(card)) setInspect(defOf(card)!);
  };

  // ----- prompt and action bar -----
  const last = view.chain[view.chain.length - 1];
  const ev = view.window?.event;
  const situation = last
    ? `${who(last.player)} activated ${nameOf(last.source)}${last.targets.length ? ` targeting ${last.targets.map(nameOf).join(', ')}` : ''}.`
    : ev?.kind === 'summon' ? `${who(ev.player)} summoned ${nameOf(ev.card)}.`
    : ev?.kind === 'attack' ? `${nameOf(ev.attacker)} attacks ${ev.target ? nameOf(ev.target) : 'directly'}.`
    : ev?.kind === 'destroyed' ? 'A Diva was destroyed in battle.'
    : '';

  let prompt = '';
  const pend = view.pending;
  if (view.outcome) prompt = '';
  else if (waiting) prompt = view.window ? `${situation} Waiting for ${theirs.name} to respond…` : `${theirs.name} is taking their turn…`;
  else if (pend?.type === 'discard') prompt = `Hand limit: choose a card to discard (keep ${view.config.handLimit}).`;
  else if (pend?.type === 'standby') {
    prompt = 'Standby — you may advance each Album one track.';
    for (const a of legal) {
      if (a.type === 'advanceAlbum') bar.push({ label: `Advance ${nameOf(a.card)} to track ${ROMAN[(view.cards[a.card].track ?? 1) + 1]}`, onClick: () => act(a), primary: true });
      if (a.type === 'endStandby') bar.push({ label: 'Continue to Main 1', onClick: () => act(a) });
    }
  } else if (pend?.type === 'choose') {
    prompt = pend.kind === 'special-summon' ? 'You may Special Summon a Level 4 or lower Diva from your hand in defense position.' : 'You may return a Level 4 or lower Water/Spirit Diva from your Hall of Fame to your hand.';
    for (const a of legal) {
      if (a.type !== 'choose') continue;
      bar.push(a.card ? { label: nameOf(a.card), onClick: () => act(a), primary: true } : { label: 'Skip', onClick: () => act(a) });
    }
  } else if (view.window) {
    prompt = `${situation} Respond?`;
    bar.push(...activations(() => true));
    const pass = has((a) => a.type === 'pass');
    if (pass) bar.push({ label: bar.length ? 'Pass' : 'OK', onClick: () => act(pass) });
  } else if (view.phase === 'battle') prompt = 'Battle Phase — select one of your attack-position Divas to attack.';
  else prompt = `${PHASE_LABEL[view.phase]} — select a card in your hand or on your stage.`;

  const inOpenTurn = !waiting && !pend && !view.window && !view.outcome;
  if (inOpenTurn && sel.kind === 'hand') {
    const d = defOf(sel.card)!;
    if (d.type === 'diva') {
      const need = tributesRequired(d.level, view.config);
      for (const position of ['attack', 'set'] as const) {
        const opts = legal.filter((a): a is Extract<Action, { type: 'normalSummon' }> => a.type === 'normalSummon' && a.card === sel.card && a.position === position);
        if (!opts.length) continue;
        const label = position === 'attack' ? 'Summon' : 'Set';
        if (need === 0) bar.push({ label: `${label} ${d.name}`, onClick: () => act(opts[0]), primary: position === 'attack' });
        else bar.push({ label: `${label} (tribute ${need})`, onClick: () => setSel({ kind: 'tribute', card: sel.card, position, chosen: [] }), primary: position === 'attack' });
      }
      if (!bar.length) prompt = need > 0 && view.phase.startsWith('main') ? `${d.name} needs ${need} tribute${need > 1 ? 's' : ''} to summon.` : `${d.name} cannot be summoned right now.`;
    } else {
      bar.push(...activations((a) => a.card === sel.card));
      const set = has((a) => a.type === 'setSupport' && a.card === sel.card);
      if (set) bar.push({ label: `Set ${d.name} face-down`, onClick: () => act(set) });
      if (!bar.length) prompt = `${d.name} (${typeLabel(d)}) cannot be used right now.`;
      else if (bar.some((b) => b.action?.type === 'activate' && b.action.targets.length)) prompt = `${d.name}: choose a target (tap a glowing card or a button).`;
    }
    bar.push({ label: 'Inspect', onClick: () => setInspect(d) });
  }
  if (pend?.type === 'discard' && sel.kind === 'hand') {
    const discard = has((a) => a.type === 'discard' && a.card === sel.card);
    if (discard) bar.push({ label: `Discard ${nameOf(sel.card)}`, onClick: () => act(discard), primary: true });
    bar.push({ label: 'Inspect', onClick: () => setInspect(defOf(sel.card)!) });
  }
  if (inOpenTurn && sel.kind === 'support') {
    const d = defOf(sel.card)!;
    bar.push(...activations((a) => a.card === sel.card));
    if (bar.length === 0) prompt = view.cards[sel.card].faceUp ? `${d.name} has nothing to activate right now.` : `${d.name} is Set. Traps and Quick Songs are used when your opponent acts.`;
    bar.push({ label: 'Inspect', onClick: () => setInspect(d) });
  }
  if (inOpenTurn && sel.kind === 'tribute') {
    const d = defOf(sel.card)!;
    const need = tributesRequired(d.level, view.config);
    prompt = `Choose ${need} Diva${need > 1 ? 's' : ''} on your stage to tribute for ${d.name} (${sel.chosen.length}/${need}).`;
    const match = legal.find((a) => a.type === 'normalSummon' && a.card === sel.card && a.position === sel.position && sameSet(a.tributes, sel.chosen));
    if (match) bar.push({ label: 'Confirm tribute summon', onClick: () => act(match), primary: true });
  }
  if (inOpenTurn && sel.kind === 'field') {
    const c = view.cards[sel.card];
    const d = defOf(sel.card)!;
    const attacks = legal.filter((a) => a.type === 'declareAttack' && a.attacker === sel.card);
    const direct = attacks.find((a) => a.type === 'declareAttack' && a.target === null);
    if (direct) bar.push({ label: `Direct attack (${stats(view, sel.card).atk})`, onClick: () => act(direct), primary: true });
    else if (attacks.length) bar.push({ label: 'Attack…', onClick: () => setSel({ kind: 'attack', attacker: sel.card }), primary: true });
    const pos = has((a) => a.type === 'changePosition' && a.card === sel.card);
    if (pos) bar.push({ label: c.position === 'attack' ? 'Switch to defense' : 'Switch to attack', onClick: () => act(pos) });
    const flip = has((a) => a.type === 'flipSummon' && a.card === sel.card);
    if (flip) bar.push({ label: 'Flip summon', onClick: () => act(flip), primary: true });
    bar.push({ label: 'Inspect', onClick: () => setInspect(d) });
  }
  if (inOpenTurn && sel.kind === 'attack') prompt = `Choose a target for ${nameOf(sel.attacker)}.`;
  if (sel.kind !== 'none' && (inOpenTurn || pend?.type === 'discard')) bar.push({ label: 'Cancel', onClick: () => setSel({ kind: 'none' }) });

  const nextPhase = has((a) => a.type === 'nextPhase');
  const endTurn = has((a) => a.type === 'endTurn');

  const targetable = new Set<string>([
    ...(sel.kind === 'attack' ? legal.flatMap((a) => (a.type === 'declareAttack' && a.attacker === sel.attacker && a.target ? [a.target] : [])) : []),
    ...(sel.kind === 'tribute' ? legal.flatMap((a) => (a.type === 'normalSummon' && a.card === sel.card ? a.tributes : [])) : []),
    ...bar.flatMap((b) => (b.action?.type === 'activate' ? b.action.targets : [])),
  ]);
  const playableHand = new Set(legal.flatMap((a) => ((a.type === 'normalSummon' || a.type === 'discard' || a.type === 'setSupport' || a.type === 'activate') && 'card' in a ? [a.card] : [])));

  const zones = (p: PlayerId) => (
    <div className="zones" role="group" aria-label={p === seat ? 'Your Diva zones' : 'Opponent Diva zones'}>
      {view.players[p].field.map((iid, i) => {
        if (!iid) return <div key={i} className="zone empty" aria-label="Empty zone" />;
        const c = view.cards[iid];
        const classes = ['zone',
          sel.kind === 'field' && sel.card === iid && 'selected',
          targetable.has(iid) && 'targetable',
          sel.kind === 'tribute' && sel.chosen.includes(iid) && 'selected',
          sel.kind === 'attack' && sel.attacker === iid && 'selected',
          c.attacksThisTurn > 0 && 'spent',
        ].filter(Boolean).join(' ');
        const d = defOf(iid);
        const st = d && c.faceUp ? stats(view, iid) : undefined;
        return (
          <button key={iid} className={classes}
            onClick={() => (p === seat ? clickOwnField(iid) : clickOppField(iid))}
            aria-label={d && (c.faceUp || p === seat) ? `${d.name}, ${c.faceUp ? '' : 'face-down '}${c.position} position, ${st?.atk ?? d.atk} ATK ${st?.def ?? d.def} DEF` : 'Face-down Diva'}>
            <FieldCard def={d} faceUp={c.faceUp} position={c.position} atk={st?.atk} defense={st?.def} />
          </button>
        );
      })}
    </div>
  );

  const supportRow = (p: PlayerId) => {
    const pl = view.players[p];
    const slot = (iid: string | null, key: string, cls: string, label: string) => {
      if (!iid) return <div key={key} className={`${cls} empty`} aria-label={`Empty ${label}`} />;
      const c = view.cards[iid];
      const d = defOf(iid);
      const classes = [cls, sel.kind === 'support' && sel.card === iid && 'selected', targetable.has(iid) && 'targetable'].filter(Boolean).join(' ');
      const aria = c.faceUp && d ? `${d.name}${d.type === 'album' ? `, track ${ROMAN[c.track ?? 0] || 'starting'}` : ''}` : p === seat && d ? `${d.name}, Set face-down` : 'Set support card';
      return (
        <button key={key} className={classes} onClick={() => clickSupport(iid, p)} aria-label={aria}>
          <SupportCard def={d} faceUp={c.faceUp} track={c.track} />
        </button>
      );
    };
    return (
      <div className="support-row" role="group" aria-label={p === seat ? 'Your support zones and Stage' : 'Opponent support zones and Stage'}>
        {slot(pl.stage, 'stage', 'stage-zone', 'Stage')}
        <div className="supports">{pl.support.map((iid, i) => slot(iid, `s${i}`, 'szone', 'support zone'))}</div>
      </div>
    );
  };

  const piles = (p: PlayerId) => (
    <div className="piles">
      <div className="pile" aria-label={`Deck: ${view.players[p].deck.length} cards`}>
        <CardBack small />
        <span className="pile-count">{view.players[p].deck.length}</span>
        <span className="pile-label">Deck</span>
      </div>
      <button className="pile" onClick={() => setGyOf(p)} aria-label={`Hall of Fame: ${view.players[p].gy.length} cards`}>
        {view.players[p].gy.length ? <CardFace def={defOf(view.players[p].gy.at(-1)!)!} size="sm" /> : <div className="card card-sm pile-empty"><div className="card-body" /></div>}
        <span className="pile-count">{view.players[p].gy.length}</span>
        <span className="pile-label">HOF</span>
      </button>
    </div>
  );

  const fameBar = (p: PlayerId) => {
    const pl = view.players[p];
    const pct = Math.max(0, Math.min(100, (pl.fame / view.config.startingFame) * 100));
    return (
      <div className={`fame ${view.activePlayer === p ? 'active' : ''}`}>
        <span className="fame-name">{p === seat ? 'You' : pl.name}</span>
        <span className="fame-value" aria-label={`${pl.name} Fame ${pl.fame}`}>{pl.fame}</span>
        <span className="fame-track"><span style={{ width: `${pct}%` }} /></span>
        <span className="fame-label">Fame</span>
      </div>
    );
  };

  const inspectRows = (d: CardDef) =>
    d.type === 'diva' ? (
      <>
        <dt>Level</dt><dd>{d.level} — tributes required: {tributesRequired(d.level, view.config)}</dd>
        <dt>Elements</dt><dd>{d.elements.join(' / ')}</dd>
        <dt>Status</dt><dd>{d.sandbox ? 'Fictional sandbox card. Not part of Generation I.' : 'Starter kit alpha-0.1 proxy. Diva abilities are switched off in this test edition.'}</dd>
      </>
    ) : (
      <>
        <dt>Type</dt><dd>{typeLabel(d)}</dd>
        <dt>Elements</dt><dd>{d.elements.join(' / ') || '—'}</dd>
        <dt>Status</dt><dd>Starter kit alpha-0.1{d.provisional ? ' · provisional card' : ''}. Clauses that name Divas not in the kit are not active.</dd>
      </>
    );

  return (
    <div className="duel">
      <header className="hud">
        <button className="ghost" onClick={() => (view.outcome ? onExit() : setConfirmLeave(true))}>☰ Menu</button>
        <ol className="phases" aria-label="Turn phases">
          {(Object.keys(PHASE_LABEL) as (keyof typeof PHASE_LABEL)[]).map((ph) => (
            <li key={ph} className={view.phase === ph ? 'now' : ''} aria-current={view.phase === ph ? 'step' : undefined}>{PHASE_LABEL[ph]}</li>
          ))}
        </ol>
        <span className="turn">Turn {view.turn} · {view.activePlayer === seat ? 'Your turn' : theirs.name}</span>
        <button className="ghost log-toggle" onClick={() => setLogOpen(!logOpen)} aria-expanded={logOpen}>📜 Log</button>
      </header>

      <main className="arena">
        <section className="side opp">
          {fameBar(oppSeat)}
          <div className="opp-hand" aria-label={`Opponent hand: ${theirs.hand.length} cards`}>
            {theirs.hand.map((iid) => <CardBack key={iid} small />)}
          </div>
          {supportRow(oppSeat)}
          <div className="stage-row">{piles(oppSeat)}{zones(oppSeat)}</div>
        </section>

        <section className="centerline">
          {banner && <p className="banner" role="alert">{banner}</p>}
          {view.chain.length > 0 && (
            <ol className="chain" aria-label="Chain">
              {view.chain.map((l, i) => (
                <li key={i} className={l.negated ? 'negated' : ''}>{i + 1}. {nameOf(l.source)}{l.part === 'II' ? ' II' : l.part === 'ability' ? ' ability' : ''} · {who(l.player)}</li>
              ))}
            </ol>
          )}
          <p className="prompt" role="status">{error ? <span className="error">{error}</span> : prompt}</p>
          <div className="bar">
            {bar.map((b, i) => <button key={`${i}-${b.label}`} className={b.primary ? 'gold' : ''} onClick={b.onClick}>{b.label}</button>)}
            {sel.kind === 'none' && inOpenTurn && nextPhase && (
              <button className="blue" onClick={() => act(nextPhase)}>{view.phase === 'main1' ? 'Battle Phase ▸' : 'Main Phase 2 ▸'}</button>
            )}
            {sel.kind === 'none' && inOpenTurn && endTurn && <button className="blue" onClick={() => act(endTurn)}>End Turn ⏭</button>}
          </div>
        </section>

        <section className="side you">
          <div className="stage-row">{zones(seat)}{piles(seat)}</div>
          {supportRow(seat)}
          {fameBar(seat)}
        </section>
      </main>

      <footer className="hand" aria-label="Your hand">
        {mine.hand.map((iid) => (
          <button key={iid} className={`hand-card ${sel.kind === 'hand' && sel.card === iid ? 'selected' : ''} ${playableHand.has(iid) ? 'playable' : ''}`}
            onClick={() => clickHand(iid)} aria-label={`${nameOf(iid)}, ${defOf(iid)!.type === 'diva' ? `level ${defOf(iid)!.level}` : typeLabel(defOf(iid)!)}`}>
            <CardFace def={defOf(iid)!} size="sm" />
          </button>
        ))}
      </footer>

      <aside className={`log ${logOpen ? 'open' : ''}`} aria-label="Duel log">
        <h2>Duel Log <button className="ghost log-close" onClick={() => setLogOpen(false)} aria-label="Close log">✕</button></h2>
        <ol>
          {[...view.log].reverse().map((e) => <li key={e.id}><span className="log-turn">T{e.turn}</span> {e.text}</li>)}
        </ol>
        <p className="log-seed">Match {view.matchId} · ruleset {view.rulesetVersion}</p>
      </aside>

      {inspect && (
        <Modal onClose={() => setInspect(null)} label={`Inspect ${inspect.name}`}>
          <div className="inspect">
            <CardFace def={inspect} size="lg" />
            <dl>{inspectRows(inspect)}</dl>
          </div>
        </Modal>
      )}

      {gyOf !== null && (
        <Modal onClose={() => setGyOf(null)} label={`${view.players[gyOf].name} Hall of Fame`}>
          <h2>{view.players[gyOf].name} — Hall of Fame</h2>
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

      {view.outcome && (
        <div className={`result ${view.outcome.winner === seat ? 'win' : view.outcome.winner === null ? 'draw' : 'lose'}`} role="dialog" aria-modal="true" aria-label="Duel result">
          <div className="result-card">
            <div className="crown">♛</div>
            <h1>{view.outcome.winner === seat ? 'Victory' : view.outcome.winner === null ? 'Draw' : 'Defeat'}</h1>
            <p>
              {view.outcome.reason === 'concede' && (view.outcome.winner === seat ? 'Your opponent conceded.' : 'You conceded.')}
              {view.outcome.reason === 'fame' && (view.outcome.winner === seat ? 'The Crown is yours — your rival’s Fame has faded to nothing.' : view.outcome.winner === null ? 'Both performers lost all their Fame.' : 'Your Fame has faded. The Crown slips away…')}
              {view.outcome.reason === 'deck-out' && (view.outcome.winner === seat ? 'Your opponent ran out of cards.' : 'You ran out of cards to draw.')}
            </p>
            <p className="result-stats">Turn {view.turn} · Fame {mine.fame} – {theirs.fame}</p>
            <div className="bar">
              <button className="gold" disabled={rematchDisabled} onClick={() => { onRematch(); setSel({ kind: 'none' }); }}>{rematchLabel}</button>
              <button onClick={onExit}>Main menu</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
