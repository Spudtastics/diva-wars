import { ELEMENTS, type CardDef } from './types.ts';
import { EFFECT_IDS } from './support.ts';
import type { RulesConfig } from './rules.ts';

export interface DeckList {
  id: string;
  name: string;
  label: string;
  cards: Record<string, number>;
}

export interface Catalog {
  cards: Record<string, CardDef>;
  decks: DeckList[];
}

/** Validates a card catalog file (CARDS.json shape). Throws on anything malformed: fail closed. */
export function loadCatalog(json: unknown): Catalog {
  const data = json as { kind?: string; cards?: unknown[]; decks?: DeckList[] };
  if (data?.kind !== 'sandbox' && data?.kind !== 'alpha') throw new Error('Unknown catalog kind');
  if (!Array.isArray(data.cards)) throw new Error('Catalog has no cards array');
  const cards: Record<string, CardDef> = {};
  for (const raw of data.cards) {
    const c = raw as CardDef;
    const problems: string[] = [];
    if (typeof c.id !== 'string' || !c.id) problems.push('id');
    if (typeof c.name !== 'string' || !c.name) problems.push('name');
    const support = c.type === 'song' || c.type === 'trap' || c.type === 'album' || c.type === 'stage';
    if (c.type !== 'diva' && !support) problems.push('type');
    if (c.type === 'diva') {
      if (!Number.isInteger(c.level) || c.level < 1 || c.level > 12) problems.push('level');
      if (!Number.isInteger(c.atk) || c.atk < 0) problems.push('atk');
      if (!Number.isInteger(c.def) || c.def < 0) problems.push('def');
      if (!Array.isArray(c.elements) || c.elements.length < 1) problems.push('elements');
      if (c.effect !== undefined) problems.push('effect (Diva abilities are not supported)');
    } else if (support) {
      // Support runs only through registered handlers; unknown or missing ids fail closed.
      if (!(EFFECT_IDS as readonly string[]).includes(c.effect ?? '')) problems.push(`effect handler "${c.effect}"`);
      if ((c.type === 'song' || c.type === 'trap') && c.subtype !== 'standard' && c.subtype !== 'quick') problems.push('subtype');
      if (c.type === 'trap' && c.subtype !== 'standard') problems.push('subtype (only Standard Traps exist)');
      if (!Array.isArray(c.elements)) problems.push('elements');
    }
    if (Array.isArray(c.elements) && (c.elements.length > 2 || c.elements.some((e) => !ELEMENTS.includes(e)))) problems.push('elements');
    if (!Array.isArray(c.effects) || c.effects.length > 0) problems.push('effects (Diva abilities are disabled)');
    if (problems.length) throw new Error(`Card ${c.id ?? '?'} invalid: ${problems.join(', ')}`);
    if (cards[c.id]) throw new Error(`Duplicate card id ${c.id}`);
    cards[c.id] = c;
  }
  return { cards, decks: data.decks ?? [] };
}

export function expandDeck(deck: DeckList): string[] {
  return Object.entries(deck.cards).flatMap(([id, n]) => Array<string>(n).fill(id));
}

/** Returns a list of problems; empty means legal under the given (proposed) rules. */
export function validateDeck(ids: string[], cards: Record<string, CardDef>, config: RulesConfig): string[] {
  const errors: string[] = [];
  if (ids.length < config.deckMin || ids.length > config.deckMax)
    errors.push(`Deck must have ${config.deckMin}–${config.deckMax} cards (has ${ids.length})`);
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const [id, n] of counts) {
    const def = cards[id];
    if (!def) errors.push(`Unknown card ${id}`);
    else if (!def.enabled) errors.push(`Card ${id} is not enabled`);
    if (n > config.maxCopies) errors.push(`Too many copies of ${id} (${n} > ${config.maxCopies})`);
  }
  return errors;
}
