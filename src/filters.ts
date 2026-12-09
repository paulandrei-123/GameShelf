import { matchesQuery } from './text.ts';
import type { Game } from './types.ts';

export interface Filters {
  query: string;
  platform: string;
  genre: string;
  /** A status id, or "lent". */
  status: string;
}

export const NO_FILTERS: Filters = { query: '', platform: '', genre: '', status: '' };

export const passes = (game: Game, f: Filters): boolean =>
  (!f.platform || game.platform === f.platform) &&
  (!f.genre || game.genres.includes(f.genre)) &&
  (!f.status || (f.status === 'lent' ? game.loan !== null : game.status === f.status)) &&
  matchesQuery(game.title, f.query);
