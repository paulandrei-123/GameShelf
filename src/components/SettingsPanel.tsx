import { useEffect, useState, type ChangeEvent } from 'react';
import {
  connectDrive,
  createBackup,
  downloadFromDrive,
  findDriveBackup,
  loadGoogle,
  parseBackup,
  uploadToDrive,
  type Backup,
} from '../backup.ts';
import type { Settings } from '../settings.ts';
import { Sheet } from './Sheet.tsx';

interface SettingsPanelProps {
  settings: Settings;
  gameCount: number;
  withoutDescription: number;
  /** Set while descriptions are being looked up. */
  describing: { done: number; total: number } | null;
  onDescribe: () => void;
  onChange: (changes: Partial<Settings>) => void;
  onRestore: (backup: Backup) => Promise<void>;
  onClose: () => void;
}

const when = (time: number) =>
  new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const games = (n: number) => `${n} ${n === 1 ? 'game' : 'games'}`;

export const SettingsPanel = ({
  settings,
  gameCount,
  withoutDescription,
  describing,
  onDescribe,
  onChange,
  onRestore,
  onClose,
}: SettingsPanelProps) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [showKey, setShowKey] = useState(false);

  useEffect(loadGoogle, []);

  const run = async (label: string, task: () => Promise<string>) => {
    setBusy(true);
    setMessage(label);
    try {
      setMessage(await task());
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = async (backup: Backup): Promise<string> => {
    const ok = window.confirm(
      `This backup has ${games(backup.games.length)}${backup.exportedAt ? `, saved ${when(backup.exportedAt)}` : ''}.\n\n` +
        `It replaces the ${games(gameCount)} on this phone. Continue?`,
    );
    if (!ok) return 'Nothing was changed.';
    await onRestore(backup);
    return `${games(backup.games.length)} restored.`;
  };

  const backUpToDrive = () =>
    run('Backing up…', async () => {
      // Taken before the upload, so a change made meanwhile still counts as not backed up.
      const startedAt = Date.now();
      const token = await connectDrive(settings.googleClientId.trim());
      const existing = await findDriveBackup(token);
      if (existing?.count != null && existing.count > gameCount) {
        const ok = window.confirm(
          `The backup in Drive has ${games(existing.count)}, this phone has ${gameCount}.\n\nReplace the bigger backup?`,
        );
        if (!ok) return 'The backup in Drive was not changed.';
      }
      const count = await uploadToDrive(token, existing?.id ?? null);
      onChange({ backedUpAt: startedAt });
      return `${games(count)} backed up to Drive.`;
    });

  const restoreFromDrive = () =>
    run('Looking for the backup…', async () => {
      const token = await connectDrive(settings.googleClientId.trim());
      const existing = await findDriveBackup(token);
      if (!existing) return 'There is no GameShelf backup in this Drive yet.';
      setMessage('Downloading…');
      return restore(await downloadFromDrive(token, existing.id));
    });

  const exportFile = () =>
    run('Preparing the file…', async () => {
      const startedAt = Date.now();
      const { blob, count } = await createBackup();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `gameshelf_backup_${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      onChange({ backedUpAt: startedAt });
      return `${games(count)} exported.`;
    });

  const importFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void run('Reading the file…', async () => restore(parseBackup(await file.text())));
  };

  const noClientId = !settings.googleClientId.trim();

  return (
    <Sheet title="Settings" onClose={onClose}>
      <section className="block">
        <h3>Backup</h3>
        <p className="hint">
          {!settings.backedUpAt
            ? 'No backup yet. Your games exist only on this phone.'
            : `Last backup: ${when(settings.backedUpAt)}.${
                settings.changedAt > settings.backedUpAt ? ' Changes made since then exist only on this phone.' : ''
              }`}
        </p>
        <div className="button-row">
          <button type="button" className="button primary" onClick={backUpToDrive} disabled={busy || noClientId}>
            Back up to Drive
          </button>
          <button type="button" className="button" onClick={restoreFromDrive} disabled={busy || noClientId}>
            Restore
          </button>
        </div>
        <div className="button-row">
          <button type="button" className="button" onClick={exportFile} disabled={busy}>
            Export file
          </button>
          <label className={busy ? 'button disabled' : 'button'}>
            Import file
            <input type="file" accept=".json,application/json" onChange={importFile} disabled={busy} hidden />
          </label>
        </div>
        {message && (
          <p className="form-message" role="status">
            {message}
          </p>
        )}
        <label htmlFor="client-id">Google OAuth client ID</label>
        <input
          id="client-id"
          className="input"
          value={settings.googleClientId}
          onChange={(e) => onChange({ googleClientId: e.target.value })}
          autoComplete="off"
        />
        <p className="hint">The one from FilamentTracker works here too.</p>
      </section>

      {(withoutDescription > 0 || describing) && (
        <section className="block">
          <h3>Descriptions</h3>
          <p className="hint">
            {games(withoutDescription)} without a description. You can keep using the app while they are looked up.
          </p>
          <button type="button" className="button" onClick={onDescribe} disabled={describing !== null}>
            {describing ? `Looking up ${describing.done + 1} of ${describing.total}…` : 'Find missing descriptions'}
          </button>
        </section>
      )}

      <section className="block">
        <h3>Photo scanning</h3>
        <label htmlFor="gemini-key">Gemini API key</label>
        <div className="input-with-button">
          <input
            id="gemini-key"
            className="input"
            type={showKey ? 'text' : 'password'}
            value={settings.geminiKey}
            onChange={(e) => onChange({ geminiKey: e.target.value.trim() })}
            autoComplete="off"
          />
          <button type="button" className="button" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'Hide' : 'Show'}
          </button>
        </div>
        <label htmlFor="gemini-model">Model</label>
        <input
          id="gemini-model"
          className="input"
          value={settings.geminiModel}
          onChange={(e) => onChange({ geminiModel: e.target.value.trim() })}
          autoComplete="off"
          autoCapitalize="none"
        />
        <p className="hint">Both stay on this phone and are not part of the backup.</p>
      </section>

      <section className="block">
        <h3>Theme</h3>
        <div className="segmented" role="group" aria-label="Theme">
          {(['dark', 'light'] as const).map((theme) => (
            <button key={theme} type="button" aria-pressed={settings.theme === theme} onClick={() => onChange({ theme })}>
              {theme === 'dark' ? 'Dark' : 'Light'}
            </button>
          ))}
        </div>
      </section>

      <p className="hint">Game details come from Wikipedia and Wikidata, covers from Wikipedia and Steam.</p>
    </Sheet>
  );
};
