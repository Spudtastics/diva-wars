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

function artStyle(def: CardDef): CSSProperties {
  const [a, b = a] = def.elements.map((e) => ELEMENT_STYLE[e].color);
  return { '--el-a': a, '--el-b': b } as CSSProperties;
}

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
          <b>[Diva · Sandbox]</b>
          <br />
          No abilities. Fictional test card for the Alpha 0.1 rules engine.
        </div>
      )}
      <div className="card-stats">
        <span>ATK {def.atk}</span>
        <span>DEF {def.def}</span>
      </div>
      {size === 'lg' && <div className="card-foot">{def.id} · SANDBOX · NOT A GENERATION I CARD</div>}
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
export function FieldCard({ def, faceUp, position }: { def?: CardDef; faceUp: boolean; position: 'attack' | 'defense' }) {
  return (
    <div className={`field-card ${position}`}>
      {faceUp && def ? (
        <div className="card card-field" style={artStyle(def)}>
          <div className="card-body">
            <div className="fc-name">{def.name}</div>
            <div className="card-art" aria-hidden="true"><span className="monogram">{initials(def.name)}</span></div>
            <div className="fc-stats">
              <span className={position === 'attack' ? 'hot' : ''}>{def.atk}</span>
              <span className={position === 'defense' ? 'hot' : ''}>{def.def}</span>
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
