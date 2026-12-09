import { useState, type ChangeEvent } from 'react';
import { getPlatform, PLATFORMS, STATUSES, type Status } from '../catalog.ts';
import { downloadCover, findBestMatch, getDescription } from '../lookup.ts';
import { scanPhoto } from '../scan.ts';
import { titleKey } from '../text.ts';
import type { Game } from '../types.ts';
import { Icon } from './Icon.tsx';
import { Sheet } from './Sheet.tsx';

interface ScanSheetProps {
  games: Game[];
  geminiKey: string;
  geminiModel: string;
  onAdd: (game: Game, cover?: Blob) => Promise<void>;
  onOpenSettings: () => void;
  onDone: (message: string) => void;
  onClose: () => void;
}

interface Row {
  key: number;
  title: string;
  platform: string;
  selected: boolean;
}

const owns = (games: Game[], row: { title: string; platform: string }) =>
  games.find((g) => titleKey(g.title) === titleKey(row.title) && (!row.platform || g.platform === row.platform));

export const ScanSheet = ({ games, geminiKey, geminiModel, onAdd, onOpenSettings, onDone, onClose }: ScanSheetProps) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<Status>('unplayed');
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState('');

  const scan = async (e: ChangeEvent<HTMLInputElement>) => {
    const photo = e.target.files?.[0];
    e.target.value = '';
    if (!photo) return;
    setScanning(true);
    setError('');
    try {
      const found = await scanPhoto(photo, geminiKey, geminiModel);
      if (found.length === 0) {
        setError('No games could be read in this photo. Try closer, with more light.');
      } else {
        setRows(
          found.map((g, key) => {
            const row = { key, title: g.title, platform: g.platform ?? '' };
            return { ...row, selected: !owns(games, row) };
          }),
        );
      }
    } catch (err) {
      setError(`Scan failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setScanning(false);
    }
  };

  const change = (key: number, changes: Partial<Row>) =>
    setRows((all) => all && all.map((r) => (r.key === key ? { ...r, ...changes } : r)));

  const selected = rows?.filter((r) => r.selected && r.title.trim()) ?? [];
  const missingPlatform = selected.filter((r) => !r.platform).length;

  const add = async () => {
    setError('');
    let withoutCover = 0;
    let done = 0;
    for (const row of selected) {
      setProgress({ done, total: selected.length });
      const title = row.title.trim();
      const match = await findBestMatch(title, row.platform).catch(() => null);
      const cover = (await downloadCover(match?.covers ?? []).catch(() => null)) ?? undefined;
      const description = match ? await getDescription(match.page).catch(() => '') : '';
      if (!cover) withoutCover++;
      const now = Date.now();
      try {
        await onAdd(
          {
            id: crypto.randomUUID(),
            title: match?.title ?? title,
            platform: row.platform,
            genres: match?.genres ?? [],
            description,
            status,
            loan: null,
            coverId: cover ? crypto.randomUUID() : null,
            createdAt: now,
            updatedAt: now,
          },
          cover,
        );
      } catch (err) {
        // What was saved stays saved; the rest remains in the list to try again.
        setError(`Stopped at “${title}”: ${err instanceof Error ? err.message : String(err)}`);
        setProgress(null);
        return;
      }
      setRows((all) => all && all.filter((r) => r.key !== row.key));
      done++;
    }
    onDone(`${done} added${withoutCover > 0 ? `, ${withoutCover} without a cover` : ''}`);
  };

  const footer = rows && (
    <>
      {missingPlatform > 0 && <p className="form-message">Choose a platform for {missingPlatform} more.</p>}
      <button
        type="button"
        className="button primary wide"
        disabled={selected.length === 0 || missingPlatform > 0 || progress !== null}
        onClick={add}
      >
        {progress ? `Adding ${progress.done + 1} of ${progress.total}…` : `Add ${selected.length}`}
      </button>
    </>
  );

  return (
    <Sheet title="Scan games" onClose={onClose} closeOnBackdrop={false} footer={footer}>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!geminiKey ? (
        <div className="block">
          <p>Reading photos needs a Gemini API key, the same kind FilamentTracker uses.</p>
          <button type="button" className="button primary" onClick={onOpenSettings}>
            Add the key
          </button>
        </div>
      ) : !rows ? (
        <div className="block">
          <p>
            Photograph the spines on a shelf, about 15 games at a time, or a single cover. You check the list before
            anything is added.
          </p>
          <label className={scanning ? 'button primary wide disabled' : 'button primary wide'}>
            <Icon name="camera" size={18} /> {scanning ? 'Reading the photo…' : 'Take a photo'}
            {/* capture: opens the back camera directly; without it Android only offers the gallery. */}
            <input type="file" accept="image/*" capture="environment" onChange={scan} disabled={scanning} hidden />
          </label>
        </div>
      ) : (
        <fieldset className="scan-list" disabled={progress !== null}>
          <div className="scan-all">
            <label>
              Status for all
              <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Platform for all
              <select
                value=""
                onChange={(e) => setRows(rows.map((r) => ({ ...r, platform: e.target.value })))}
              >
                <option value="">Choose…</option>
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {rows.map((row) => {
            const existing = owns(games, row);
            return (
              <div key={row.key} className="scan-row">
                <input
                  type="checkbox"
                  checked={row.selected}
                  onChange={(e) => change(row.key, { selected: e.target.checked })}
                  aria-label={`Add ${row.title}`}
                />
                <input
                  className="input"
                  value={row.title}
                  onChange={(e) => change(row.key, { title: e.target.value })}
                  aria-label="Name"
                />
                <select
                  value={row.platform}
                  onChange={(e) => change(row.key, { platform: e.target.value })}
                  aria-label={`Platform of ${row.title}`}
                >
                  <option value="">Platform?</option>
                  {PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {existing && <small>Already on your shelf ({getPlatform(existing.platform).label})</small>}
              </div>
            );
          })}
        </fieldset>
      )}
    </Sheet>
  );
};
