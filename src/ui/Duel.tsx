import { useEffect, useMemo, useState } from 'react';
import {
  applyAction, chooseAction, createGame, expandDeck, projectState,
  type Action, type DeckList, type GameState, type PlayerId,
} from '../engine';
import { catalog } from '../data/catalog';
import { Board } from './Board';

const YOU: PlayerId = 0;
const CPU: PlayerId = 1;

function newDuel(you: DeckList, cpu: DeckList): GameState {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return createGame({ seed, decks: [expandDeck(you), expandDeck(cpu)], names: ['Player', 'Computer'], catalog: catalog.cards, matchId: `local-${seed.toString(16)}` });
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Player vs computer. Holds the full state locally; the board only sees the player's projection. */
export function Duel({ you, cpu, onExit }: { you: DeckList; cpu: DeckList; onExit: () => void }) {
  const [state, setState] = useState(() => newDuel(you, cpu));
  const [error, setError] = useState('');
  const view = useMemo(() => projectState(state, YOU), [state]);
  const cpuToAct = !state.outcome && (state.pending ? state.pending.player === CPU : state.activePlayer === CPU);

  const act = (action: Action) => {
    const r = applyAction(state, { actor: YOU, action, expectedRevision: state.revision });
    if (r.ok) setState(r.state);
    setError(r.ok ? '' : r.error);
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

  return <Board view={view} seat={YOU} onAction={act} error={error} onRematch={() => setState(newDuel(you, cpu))} onExit={onExit} />;
}
