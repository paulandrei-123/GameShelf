import type { Status } from './catalog.ts';

export interface Loan {
  to: string;
  since: number;
}

export interface Game {
  id: string;
  title: string;
  platform: string;
  genres: string[];
  /** Missing on games saved before descriptions existed. */
  description?: string;
  status: Status;
  loan: Loan | null;
  /** Key in the covers store. A new image always gets a new key. */
  coverId: string | null;
  createdAt: number;
  updatedAt: number;
}
