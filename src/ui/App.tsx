import { useEffect, useState } from 'react';
import { DEFAULT_RULES, tributesRequired, type CardDef, type DeckList } from '../engine';
import { catalog } from '../data/catalog';
import { CardFace, typeLabel } from './Card';
import { Duel } from './Duel';
import { Modal } from './Modal';
import { Online } from './Online';

type Screen = { name: 'menu' } | { name: 'duel'; you: DeckList; cpu: DeckList } | { name: 'online' } | { name: 'howto' } | { name: 'gallery' } | { name: 'about' };

export function App() {
  const [screen, setScreen] = useState<Screen>(() => (sessionStorage.getItem('divawars.session') ? { name: 'online' } : { name: 'menu' }));
  const menu = () => setScreen({ name: 'menu' });
  const [muted, setMuted] = useMenuMusic(screen.name !== 'duel' && screen.name !== 'online');
  if (screen.name === 'duel') return <Duel you={screen.you} cpu={screen.cpu} onExit={menu} />;
  if (screen.name === 'online') return <Online onExit={menu} />;
  return (
    <div className="page">
      <button className="ghost music-toggle" onClick={() => setMuted(!muted)} aria-pressed={!muted} aria-label={muted ? 'Play theme music' : 'Mute theme music'}>
        {muted ? '🔇 Music off' : '🔊 Music on'}
      </button>
      {screen.name === 'menu' && <Menu go={setScreen} />}
      {screen.name === 'howto' && <HowTo back={menu} />}
      {screen.name === 'gallery' && <Gallery back={menu} />}
      {screen.name === 'about' && <About back={menu} />}
    </div>
  );
}

// One shared player so the theme keeps its place while moving between menu screens.
const theme = typeof Audio === 'undefined' ? null : Object.assign(new Audio('/theme.mp3'), { loop: true, volume: 0.5, preload: 'none' });
const MUTE_KEY = 'divawars.musicMuted';

/** Plays the theme on menu screens. Browsers block sound until the first click or key press, so it starts then. */
function useMenuMusic(onMenu: boolean) {
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');
  useEffect(() => {
    if (!theme) return;
    if (!onMenu || muted) {
      theme.pause();
      return;
    }
    const start = () => void theme.play().catch(() => {});
    start();
    window.addEventListener('pointerdown', start, { once: true });
    window.addEventListener('keydown', start, { once: true });
    return () => {
      window.removeEventListener('pointerdown', start);
      window.removeEventListener('keydown', start);
    };
  }, [onMenu, muted]);
  useEffect(() => localStorage.setItem(MUTE_KEY, muted ? '1' : '0'), [muted]);
  return [muted, setMuted] as const;
}

function Menu({ go }: { go: (s: Screen) => void }) {
  const deck = (id: string) => catalog.decks.find((d) => d.id === id)!;
  const pairs = [
    [deck('KIT-A'), deck('KIT-B'), 'starter kit deck'],
    [deck('KIT-B'), deck('KIT-A'), 'starter kit deck'],
    [deck('SBX-DECK-A'), deck('SBX-DECK-B'), 'sandbox test deck · no support cards'],
  ] as const;
  return (
    <div className="menu">
      <div className="logo">
        <span className="logo-crown">♛</span>
        <h1>DIVA WARS</h1>
        <p className="logo-sub">Battle for the Crown</p>
        <p className="badge">Alpha 0.3 · Starter kit test edition</p>
      </div>
      <nav className="menu-buttons" aria-label="Main menu">
        <h2>Duel vs Computer</h2>
        {pairs.map(([you, cpu, note]) => (
          <button key={you.id} className="gold big" onClick={() => go({ name: 'duel', you, cpu })}>
            Play “{you.name}”
            <small>vs “{cpu.name}” · {note}</small>
          </button>
        ))}
        <h2>Duel a friend</h2>
        <button className="blue big" onClick={() => go({ name: 'online' })}>
          Online Duel <small>Private room with a code</small>
        </button>
        <div className="menu-row">
          <button onClick={() => go({ name: 'howto' })}>How to Play</button>
          <button onClick={() => go({ name: 'gallery' })}>Card Gallery</button>
          <button onClick={() => go({ name: 'about' })}>About</button>
        </div>
      </nav>
      <p className="fineprint">Private test build. Starter kit cards use placeholder art and are alpha proxies; Diva abilities are off. Rules are prototype proposals, not final.</p>
    </div>
  );
}

function Back({ back }: { back: () => void }) {
  return <button className="ghost back" onClick={back}>‹ Back</button>;
}

function HowTo({ back }: { back: () => void }) {
  const r = DEFAULT_RULES;
  return (
    <article className="doc">
      <Back back={back} />
      <h1>How to Play</h1>
      <p className="badge">Prototype rules — subject to designer approval</p>
      <h2>Goal</h2>
      <p>Each performer starts with <b>{r.startingFame} Fame</b>. Reduce your rival’s Fame to 0 to claim the Crown. A player who must draw from an empty deck loses.</p>
      <h2>Your turn</h2>
      <ol>
        <li><b>Draw</b> one card (the first player skips this on turn 1).</li>
        <li><b>Main Phase 1</b> — Normal Summon or Set one Diva, change positions, flip summon.</li>
        <li><b>Battle Phase</b> — each attack-position Diva may attack once (not on the very first turn of the duel).</li>
        <li><b>Main Phase 2</b> — same as Main 1, sharing the one summon per turn.</li>
        <li><b>End</b> — discard down to {r.handLimit} cards, then pass.</li>
      </ol>
      <h2>Summoning</h2>
      <ul>
        {r.tributeTable.map((row, i) => (
          <li key={i}>Level {i === 0 ? 1 : r.tributeTable[i - 1].maxLevel + 1}–{row.maxLevel}: {row.tributes === 0 ? 'no tribute' : `tribute ${row.tributes} of your Divas`}</li>
        ))}
        <li>Level {r.tributeTable[r.tributeTable.length - 1].maxLevel + 1}+: special summoning only.</li>
        <li><b>Summon</b> places a Diva face-up in attack position. <b>Set</b> places it face-down in defense position.</li>
        <li>From the next turn, change a Diva’s position once per turn (not after it attacked), or flip summon a set Diva.</li>
      </ul>
      <h2>Combat</h2>
      <ul>
        <li><b>Attack vs attack:</b> higher ATK wins; the loser is destroyed and its controller loses the difference in Fame. Equal ATK destroys both (unless both are 0 ATK: both survive).</li>
        <li><b>Attack vs defense:</b> if ATK beats DEF the defender is destroyed (no Fame lost). If ATK is lower, the attacker’s controller loses the difference.</li>
        <li><b>Direct attack</b> is only possible when your rival controls no Divas.</li>
        <li>Face-down Divas are revealed when attacked.</li>
      </ul>
      <h2>Support cards (starter kit decks)</h2>
      <ul>
        <li><b>Songs</b> are played from your hand in your Main Phase and go to the Hall of Fame after resolving. <b>Quick Songs</b> can also answer your rival, from a Set position, from the turn after you Set them.</li>
        <li><b>Traps</b> are Set face-down first and spring from your rival’s next turn when their trigger happens (a summon, an attack, a destruction).</li>
        <li><b>Albums</b> stay on the field and advance one track at each of your Standby Phases, unlocking stronger effects.</li>
        <li><b>Stages</b> sit in their own zone; one per player. Playing a new one replaces the old.</li>
        <li>You have {r.supportZones} support zones. When a card is played, the other player may respond; responses resolve last-in, first-out. If you have no possible response, the game passes for you.</li>
        <li>Costs are paid in Fame, and you can only pay when you have more Fame than the cost.</li>
      </ul>
      <h2>Controls</h2>
      <p>Tap a card to select it; available actions appear in the gold bar in the middle. Tap Inspect to view any visible card. The 📜 Log button shows every event.</p>
      <h2>Not in this build</h2>
      <p>Diva abilities, support-card clauses that name Divas outside the starter kit, Fusion, Ascension, Divine Goddesses and the Forbidden victory are switched off.</p>
    </article>
  );
}

function Gallery({ back }: { back: () => void }) {
  const [inspect, setInspect] = useState<CardDef | null>(null);
  const cards = Object.values(catalog.cards);
  return (
    <article className="doc wide">
      <Back back={back} />
      <h1>Card Gallery</h1>
      <p className="badge">{cards.length} cards · starter kit alpha-0.1 and sandbox · rendered from CARDS.json</p>
      <div className="gallery">
        {cards.map((c) => (
          <button key={c.id} className="plain" onClick={() => setInspect(c)} aria-label={`Inspect ${c.name}`}>
            <CardFace def={c} />
          </button>
        ))}
      </div>
      {inspect && (
        <Modal onClose={() => setInspect(null)} label={`Inspect ${inspect.name}`}>
          <div className="inspect">
            <CardFace def={inspect} size="lg" />
            <dl>
              {inspect.type === 'diva'
                ? <><dt>Level</dt><dd>{inspect.level} — tributes required: {tributesRequired(inspect.level, DEFAULT_RULES)}</dd></>
                : <><dt>Type</dt><dd>{typeLabel(inspect)}</dd></>}
              <dt>Elements</dt><dd>{inspect.elements.join(' / ') || '—'}</dd>
              <dt>In decks</dt><dd>{catalog.decks.map((d) => `${d.name}: ${d.cards[inspect.id] ?? 0}`).join(' · ')}</dd>
            </dl>
          </div>
        </Modal>
      )}
    </article>
  );
}

function About({ back }: { back: () => void }) {
  return (
    <article className="doc">
      <Back back={back} />
      <h1>About this build</h1>
      <p><b>DIVA WARS: Battle for the Crown</b> — Alpha 0.3 test build: local duels vs the computer and private online duels by room code, with the Two-Player Starter Kit (alpha-0.1).</p>
      <ul>
        <li>The starter kit decks use <b>alpha proxy cards</b> from the designer’s kit, with placeholder art. The SBX cards are fictional sandbox test cards.</li>
        <li>Diva abilities are off; support cards use only the kit’s printed text.</li>
        <li>All rules are <b>prototype proposals</b> and can change after the designer’s review.</li>
        <li>Artwork is placeholder until approved assets are supplied.</li>
        <li>The Generation I design archive is kept unchanged in the repository and is not loaded by the game.</li>
        <li>Private prototype — not for public distribution. Real artist names, likenesses, lyrics and music need permission first.</li>
      </ul>
    </article>
  );
}
