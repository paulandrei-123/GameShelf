import type { Game } from './types.ts';

// GitHub Pages serves every project of an account from one origin, so this name must not
// clash with FilamentTracker's database.
const DB_NAME = 'GameShelfDB';
const DB_VERSION = 1;
const GAMES = 'games';
const COVERS = 'covers';

let opening: Promise<IDBDatabase> | null = null;

const openDB = (): Promise<IDBDatabase> => {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(GAMES, { keyPath: 'id' });
      request.result.createObjectStore(COVERS);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
};

const read = async <T>(store: string, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(store).objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

/** Everything inside `run` is saved together or not at all. */
const write = async (run: (games: IDBObjectStore, covers: IDBObjectStore) => void): Promise<void> => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([GAMES, COVERS], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Not enough storage space on this device'));
    run(tx.objectStore(GAMES), tx.objectStore(COVERS));
  });
};

export const getAllGames = (): Promise<Game[]> => read(GAMES, (s) => s.getAll() as IDBRequest<Game[]>);

export const getCover = (coverId: string): Promise<Blob | undefined> =>
  read(COVERS, (s) => s.get(coverId) as IDBRequest<Blob | undefined>);

/** `newCover` is stored under game.coverId; `oldCoverId` is removed when it is no longer used. */
export const saveGame = (game: Game, newCover?: Blob, oldCoverId?: string | null): Promise<void> =>
  write((games, covers) => {
    games.put(game);
    if (newCover && game.coverId) covers.put(newCover, game.coverId);
    if (oldCoverId && oldCoverId !== game.coverId) covers.delete(oldCoverId);
  });

/**
 * Changes a game as it is now, for work that runs while the app is in use: an edit made meanwhile is
 * kept. `change` returns null to leave the game alone. Resolves to the saved game, if any.
 */
export const patchGame = async (id: string, change: (game: Game) => Game | null): Promise<Game | null> => {
  let saved: Game | null = null;
  await write((games) => {
    const request = games.get(id) as IDBRequest<Game | undefined>;
    request.onsuccess = () => {
      saved = request.result ? change(request.result) : null;
      if (saved) games.put(saved);
    };
  });
  return saved;
};

export const deleteGame = (game: Game): Promise<void> =>
  write((games, covers) => {
    games.delete(game.id);
    if (game.coverId) covers.delete(game.coverId);
  });

export const replaceLibrary = (newGames: Game[], newCovers: Map<string, Blob>): Promise<void> =>
  write((games, covers) => {
    games.clear();
    covers.clear();
    newGames.forEach((game) => games.put(game));
    newCovers.forEach((blob, id) => covers.put(blob, id));
  });
