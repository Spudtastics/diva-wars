import { useState } from 'react';
import { other } from '../engine';
import { catalog } from '../data/catalog';
import { useOnline } from '../net/useOnline';
import { Board } from './Board';

const NAME_KEY = 'divawars.name';

/** Private online duel: create a room, share the code, the other player joins with it. */
export function Online({ onExit }: { onExit: () => void }) {
  const { status, session, view, room, error, send, leave } = useOnline();
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [deckId, setDeckId] = useState((catalog.decks.find((d) => d.id.startsWith('KIT')) ?? catalog.decks[0]).id);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);

  const exit = () => {
    if (session) leave();
    onExit();
  };
  const remember = () => localStorage.setItem(NAME_KEY, name.trim());

  if (session && view) {
    const opp = room?.players[other(session.seat)];
    let banner = '';
    if (status !== 'open') banner = 'Connection lost — reconnecting…';
    else if (opp && !opp.connected)
      banner = view.outcome
        ? `${opp.name} has left the room.`
        : `${opp.name} disconnected. They have ${Math.round((room?.graceMs ?? 0) / 1000)} seconds to return before forfeiting.`;
    const iAsked = room?.rematch.includes(session.seat);
    const theyAsked = room?.rematch.includes(other(session.seat));
    return (
      <Board
        view={view}
        seat={session.seat}
        onAction={(action) => send({ t: 'action', action, expectedRevision: view.revision })}
        error={error}
        banner={banner}
        onRematch={() => send({ t: 'rematch' })}
        rematchLabel={iAsked ? 'Waiting for opponent…' : theyAsked ? 'Accept rematch' : 'Rematch'}
        rematchDisabled={iAsked || !opp?.connected}
        onExit={exit}
      />
    );
  }

  return (
    <div className="page">
      <article className="doc lobby">
        <button className="ghost back" onClick={exit}>‹ Back</button>
        <h1>Online Duel</h1>
        <p className="badge">Private room · Alpha 0.3</p>
        <p className={`conn conn-${status}`} role="status">
          {status === 'open' ? '● Connected to the game server' : status === 'connecting' ? '○ Connecting to the game server…' : '○ Server unreachable — retrying…'}
        </p>
        {error && <p className="error" role="alert">{error}</p>}

        {session ? (
          <section className="waiting">
            <h2>Your room code</h2>
            <p className="room-code" aria-label={`Room code ${session.code.split('').join(' ')}`}>{session.code}</p>
            <div className="bar">
              <button
                onClick={() => navigator.clipboard?.writeText(session.code).then(() => setCopied(true))}
              >{copied ? 'Copied ✓' : 'Copy code'}</button>
              <button onClick={leave}>Cancel room</button>
            </div>
            <p>Send this code to your opponent. They open this same website, choose <b>Online Duel</b>, and enter it under <b>Join a room</b>.</p>
            <p className="pulse-text">Waiting for your opponent to join…</p>
          </section>
        ) : (
          <>
            <section>
              <h2>Your performer</h2>
              <label className="field">
                Name
                <input value={name} maxLength={20} placeholder="Player" onChange={(e) => setName(e.target.value)} autoComplete="nickname" />
              </label>
              <fieldset className="decks">
                <legend>Deck</legend>
                {catalog.decks.map((d) => (
                  <label key={d.id} className={deckId === d.id ? 'chosen' : ''}>
                    <input type="radio" name="deck" value={d.id} checked={deckId === d.id} onChange={() => setDeckId(d.id)} />
                    {d.name} <small>{d.id.startsWith('KIT') ? 'starter kit deck' : 'sandbox test deck'}</small>
                  </label>
                ))}
              </fieldset>
            </section>
            <section className="lobby-actions">
              <div>
                <h2>Start a room</h2>
                <button className="gold big" disabled={status !== 'open'} onClick={() => { remember(); send({ t: 'create', name, deckId }); }}>
                  Create room
                </button>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); remember(); send({ t: 'join', code, name, deckId }); }}>
                <h2>Join a room</h2>
                <input
                  className="code-input" value={code} maxLength={6} placeholder="CODE" aria-label="Room code"
                  autoCapitalize="characters" autoComplete="off" spellCheck={false}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                />
                <button className="blue big" type="submit" disabled={status !== 'open' || code.length !== 6}>Join</button>
              </form>
            </section>
          </>
        )}
      </article>
    </div>
  );
}
