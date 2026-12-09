const KEY = 'gameshelf_settings';
const FILAMENT_TRACKER_KEY = 'filament_tracker_settings';

export interface Settings {
  geminiKey: string;
  geminiModel: string;
  googleClientId: string;
  theme: 'dark' | 'light';
  /** Last change to the library and last backup, to show when a backup is due. */
  changedAt: number;
  backedUpAt: number;
}

const DEFAULTS: Settings = {
  geminiKey: '',
  geminiModel: 'gemini-3.8-flash',
  googleClientId: '',
  theme: 'dark',
  changedAt: 0,
  backedUpAt: 0,
};

const readJSON = (key: string): Record<string, unknown> => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') ?? {};
  } catch {
    return {};
  }
};

export const getSettings = (): Settings => {
  const own = readJSON(KEY);
  // Same owner, same origin: reuse the keys already entered in FilamentTracker.
  const shared = readJSON(FILAMENT_TRACKER_KEY);
  return {
    ...DEFAULTS,
    geminiKey: String(shared.geminiKey ?? ''),
    googleClientId: String(shared.googleClientId ?? ''),
    ...own,
  };
};

export const saveSettings = (changes: Partial<Settings>): Settings => {
  localStorage.setItem(KEY, JSON.stringify({ ...readJSON(KEY), ...changes }));
  return getSettings();
};
