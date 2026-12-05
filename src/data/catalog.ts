import raw from '../../CARDS.json';
import { loadCatalog } from '../engine';

/** The sandbox catalog. The design archive (design-archive/) is intentionally never imported. */
export const catalog = loadCatalog(raw);
