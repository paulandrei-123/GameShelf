import { STATUSES } from './catalog.ts';
import { getAllGames, getCover } from './db.ts';
import { blobToDataURL, dataURLToBlob } from './images.ts';
import type { Game } from './types.ts';

const DRIVE_FILE = 'gameshelf_backup.json';

export interface Backup {
  games: Game[];
  covers: Map<string, Blob>;
  exportedAt: number;
}

export const createBackup = async (): Promise<{ blob: Blob; count: number }> => {
  const games = await getAllGames();
  const covers: Record<string, string> = {};
  for (const { coverId } of games) {
    const cover = coverId ? await getCover(coverId) : undefined;
    if (coverId && cover) covers[coverId] = await blobToDataURL(cover);
  }
  const json = JSON.stringify({ app: 'gameshelf', version: 1, exportedAt: Date.now(), games, covers });
  return { blob: new Blob([json], { type: 'application/json' }), count: games.length };
};

const isGame = (g: Partial<Game> | null): g is Game =>
  !!g &&
  typeof g.id === 'string' &&
  typeof g.title === 'string' &&
  typeof g.platform === 'string' &&
  Array.isArray(g.genres) &&
  (g.description === undefined || typeof g.description === 'string') &&
  STATUSES.some((s) => s.id === g.status) &&
  (g.loan === null || typeof g.loan?.to === 'string');

/** Reads and checks the whole file before anything on the phone is touched. */
export const parseBackup = (text: string): Backup => {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is damaged or is not a backup');
  }
  if (data?.app !== 'gameshelf' || !Array.isArray(data.games)) throw new Error('This is not a GameShelf backup');
  if (!data.games.every(isGame)) throw new Error('Some games in this backup are damaged');
  const covers = new Map<string, Blob>();
  for (const [id, url] of Object.entries(data.covers ?? {})) covers.set(id, dataURLToBlob(String(url)));
  return { games: data.games, covers, exportedAt: Number(data.exportedAt) || 0 };
};

// --- Google Drive ---------------------------------------------------------------------------

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  error?: string;
}
interface GoogleIdentity {
  accounts: {
    oauth2: {
      initTokenClient(config: {
        client_id: string;
        scope: string;
        callback: (r: TokenResponse) => void;
        error_callback: (e: { type?: string }) => void;
      }): { requestAccessToken(): void };
    };
  };
}

const google = () => (window as unknown as { google?: GoogleIdentity }).google;

export const loadGoogle = (): void => {
  const src = 'https://accounts.google.com/gsi/client';
  if (google() || document.querySelector(`script[src="${src}"]`)) return;
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.onerror = () => script.remove(); // offline: try again next time
  document.head.appendChild(script);
};

let token: { value: string; expiresAt: number } | null = null;

export const connectDrive = (clientId: string): Promise<string> => {
  if (token && token.expiresAt > Date.now()) return Promise.resolve(token.value);
  return new Promise((resolve, reject) => {
    const identity = google();
    if (!identity) {
      loadGoogle();
      reject(new Error('Google sign-in is not loaded. Check your connection and try again.'));
      return;
    }
    identity.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: 'https://www.googleapis.com/auth/drive.file',
        callback: (r) => {
          if (!r.access_token) {
            reject(new Error(`Google sign-in failed: ${r.error ?? 'no access'}`));
            return;
          }
          token = { value: r.access_token, expiresAt: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60_000 };
          resolve(token.value);
        },
        error_callback: (e) =>
          reject(new Error(e.type === 'popup_closed' ? 'Google sign-in was closed' : 'Google sign-in did not open')),
      })
      .requestAccessToken();
  });
};

const drive = async (accessToken: string, url: string, init?: RequestInit): Promise<Response> => {
  const response = await fetch(url, { ...init, headers: { Authorization: `Bearer ${accessToken}` } });
  if (response.status === 401) token = null;
  if (!response.ok) throw new Error(`Google Drive answered ${response.status}`);
  return response;
};

export interface DriveBackup {
  id: string;
  count: number | null;
  savedAt: number;
}

export const findDriveBackup = async (accessToken: string): Promise<DriveBackup | null> => {
  const query = new URLSearchParams({
    q: `name = '${DRIVE_FILE}' and trashed = false`,
    orderBy: 'modifiedTime desc',
    fields: 'files(id,modifiedTime,appProperties)',
  });
  const { files } = await (await drive(accessToken, `https://www.googleapis.com/drive/v3/files?${query}`)).json();
  const file = files?.[0];
  if (!file) return null;
  const count = file.appProperties?.count;
  return { id: file.id, count: count === undefined ? null : Number(count), savedAt: Date.parse(file.modifiedTime) };
};

export const uploadToDrive = async (accessToken: string, existingId: string | null): Promise<number> => {
  const { blob, count } = await createBackup();
  const metadata = { name: DRIVE_FILE, mimeType: 'application/json', appProperties: { count: String(count) } };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', blob);
  const path = existingId ? `/${existingId}` : '';
  await drive(accessToken, `https://www.googleapis.com/upload/drive/v3/files${path}?uploadType=multipart`, {
    method: existingId ? 'PATCH' : 'POST',
    body: form,
  });
  return count;
};

export const downloadFromDrive = async (accessToken: string, id: string): Promise<Backup> =>
  parseBackup(await (await drive(accessToken, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`)).text());
