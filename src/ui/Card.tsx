import type { CSSProperties } from 'react';
import type { CardDef, Element } from '../engine';

// Placeholder element marks until the designer's official element icons are supplied as assets.
export const ELEMENT_STYLE: Record<Element, { color: string; glyph: string; label: string }> = {
  fire: { color: '#ff5a3c', glyph: '🔥', label: 'Fire' },
  water: { color: '#3ca8ff', glyph: '🌊', label: 'Water' },
  earth: { color: '#d99a3c', glyph: '⛰', label: 'Earth' },
  wind: { color: '#3cdcc8', glyph: '🌪', label: 'Wind' },
  light: { color: '#ffd86b', glyph: '✦', label: 'Light' },
  shadow: { color: '#9b5cff', glyph: '☾', label: 'Shadow' },
  lightning: { color: '#b47cff', glyph: '⚡', label: 'Lightning' },
  spirit: { color: '#6fb8ff', glyph: '👻', label: 'Spirit' },
  time: { color: '#5d8cff', glyph: '⌛', label: 'Time' },
  chaos: { color: '#ff3cc8', glyph: '🌌', label: 'Chaos' },
};

// Frame colours from Rulebook v1.0 §16: Song emerald, Trap purple, Album royal blue, Stage teal.
const SUPPORT_LABEL = { song: 'Song', trap: 'Trap', album: 'Album', stage: 'Stage' } as const;

function artStyle(def: CardDef): CSSProperties {
  const [a = '#7a6a9a', b = a] = def.elements.map((e) => ELEMENT_STYLE[e].color);
  return { '--el-a': a, '--el-b': b } as CSSProperties;
}

/** "Quick Song", "Standard Trap", "Album", "Diva"… */
export function typeLabel(def: CardDef): string {
  if (def.type === 'diva') return 'Diva';
  const sub = def.subtype ? `${def.subtype[0].toUpperCase()}${def.subtype.slice(1)} ` : '';
  return `${sub}${SUPPORT_LABEL[def.type]}`;
}

const footer = (def: CardDef) =>
  def.sandbox ? `${def.id} · SANDBOX · NOT A GENERATION I CARD` : `${def.id} · STARTER KIT ALPHA-0.1${def.provisional ? ' · PROVISIONAL' : ''}`;

const initials = (name: string) => name.split(' ').map((w) => w[0]).join('').slice(0, 2);

export function ElementBadges({ def }: { def: CardDef }) {
  return (
    <span className="elements">
      {def.elements.map((e) => (
        <span key={e} className="element" style={{ background: ELEMENT_STYLE[e].color }} title={ELEMENT_STYLE[e].label} aria-label={ELEMENT_STYLE[e].label}>
          {ELEMENT_STYLE[e].glyph}
        </span>
      ))}
    </span>
  );
}

/** Full card face rendered entirely from card data (no text baked into art). */
export function CardFace({ def, size = 'md' }: { def: CardDef; size?: 'sm' | 'md' | 'lg' }) {
  if (def.type !== 'diva') return <SupportFace def={def} size={size} />;
  return (
    <div className={`card card-${size}`} style={artStyle(def)}>
      <div className="card-body">
      <div className="card-head">
        <span className="card-name">{def.name}</span>
        <ElementBadges def={def} />
      </div>
      <div className="card-stars" aria-label={`Level ${def.level}`}>{'★'.repeat(def.level)}</div>
      <div className="card-art" aria-hidden="true">
        <span className="monogram">{initials(def.name)}</span>
        <span className="placeholder-tag">placeholder art</span>
      </div>
      <div className="card-title">{def.title}</div>
      {size !== 'sm' && (
        <div className="card-text">
          <b>[Diva{def.sandbox ? ' · Sandbox' : ''}]</b>
          <br />
          {def.text ?? 'No abilities. Fictional test card for the Alpha 0.1 rules engine.'}
        </div>
      )}
      <div className="card-stats">
        <span>ATK {def.atk}</span>
        <span>DEF {def.def}</span>
      </div>
      {size === 'lg' && <div className="card-foot">{footer(def)}</div>}
      </div>
    </div>
  );
}

function SupportFace({ def, size }: { def: CardDef; size: 'sm' | 'md' | 'lg' }) {
  return (
    <div className={`card card-${size} support-${def.type}`} style={artStyle(def)}>
      <div className="card-body">
        <div className="card-head">
          <span className="card-name">{def.name}</span>
          <ElementBadges def={def} />
        </div>
        <div className="card-type">{typeLabel(def)}{def.provisional ? ' · provisional' : ''}</div>
        <div className="card-art" aria-hidden="true">
          <span className="monogram">{SUPPORT_GLYPH[def.type as keyof typeof SUPPORT_GLYPH]}</span>
          <span className="placeholder-tag">placeholder art</span>
        </div>
        {size !== 'sm' && <div className="card-text support-text">{def.text}</div>}
        {size === 'lg' && <div className="card-foot">{footer(def)}</div>}
      </div>
    </div>
  );
}

const SUPPORT_GLYPH = { song: '♪', trap: '⛓', album: '💿', stage: '🏛' } as const;

const ROMAN = ['', 'I', 'II', 'III'];

/** Support zone / Stage card on the board. `track`: Album track or 0. */
export function SupportCard({ def, faceUp, track }: { def?: CardDef; faceUp: boolean; track?: number }) {
  if (!faceUp || !def)
    return (
      <div className="card card-back card-support" aria-hidden="true">
        <div className="card-body">
          <span className="back-crest">♛</span>
          {def && <span className="fc-peek">{def.name}</span>}
        </div>
      </div>
    );
  return (
    <div className={`card card-support support-${def.type}`} style={artStyle(def)}>
      <div className="card-body">
        <div className="fc-name">{def.name}</div>
        <div className="card-art" aria-hidden="true"><span className="monogram">{SUPPORT_GLYPH[def.type as keyof typeof SUPPORT_GLYPH]}</span></div>
        {def.type === 'album' && <div className="fc-track">{track ? `Track ${ROMAN[track]}` : 'Starting…'}</div>}
      </div>
    </div>
  );
}

export function CardBack({ small }: { small?: boolean }) {
  return (
    <div className={`card card-back ${small ? 'card-sm' : 'card-md'}`} aria-label="Face-down card">
      <div className="card-body">
        <span className="back-crest">♛</span>
        <span className="back-clef">𝄞</span>
      </div>
    </div>
  );
}

/** Compact field card. */
export function FieldCard({ def, faceUp, position, atk, defense }: {
  def?: CardDef; faceUp: boolean; position: 'attack' | 'defense';
  /** Current stats (with Stage/Album/Song changes); default printed. */
  atk?: number; defense?: number;
}) {
  const a = atk ?? def?.atk ?? 0;
  const d = defense ?? def?.def ?? 0;
  const tone = (now: number, printed: number) => (now > printed ? 'up' : now < printed ? 'down' : '');
  return (
    <div className={`field-card ${position}`}>
      {faceUp && def ? (
        <div className="card card-field" style={artStyle(def)}>
          <div className="card-body">
            <div className="fc-name">{def.name}</div>
            <div className="card-art" aria-hidden="true"><span className="monogram">{initials(def.name)}</span></div>
            <div className="fc-stats">
              <span className={`${position === 'attack' ? 'hot' : ''} ${tone(a, def.atk)}`}>{a}</span>
              <span className={`${position === 'defense' ? 'hot' : ''} ${tone(d, def.def)}`}>{d}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="card card-back card-field">
          <div className="card-body">
            <span className="back-crest">♛</span>
            {def && <span className="fc-peek">{def.name}</span>}
          </div>
        </div>
      )}
    </div>
  );
}
