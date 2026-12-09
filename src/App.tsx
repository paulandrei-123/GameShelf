import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Backup } from './backup.ts';
import { GENRES, getPlatform, PLATFORMS, STATUSES } from './catalog.ts';
import { DescribeSheet } from './components/DescribeSheet.tsx';
import { GameCard } from './components/GameCard.tsx';
import { GameDetail } from './components/GameDetail.tsx';
import { GameForm, type FormDefaults } from './components/GameForm.tsx';
import { Icon } from './components/Icon.tsx';
import { MissingSheet } from './components/MissingSheet.tsx';
import { Overview } from './components/Overview.tsx';
import { ScanSheet } from './components/ScanSheet.tsx';
import { SettingsPanel } from './components/SettingsPanel.tsx';
import { deleteGame, getAllGames, patchGame, replaceLibrary, saveGame } from './db.ts';
import { NO_FILTERS, passes, type Filters } from './filters.ts';
import { findBestMatch, getDescription } from './lookup.ts';
import { getSettings, saveSettings, type Settings } from './settings.ts';
import { compareTitles, matchesQuery } from './text.ts';
import type { Game } from './types.ts';

type OpenSheet =
  | { kind: 'detail'; id: string }
  | { kind: 'edit'; id: string }
  | { kind: 'add'; key: number }
  | { kind: 'describe'; id: string }
  | { kind: 'missing' }
  | { kind: 'scan' }
  | { kind: 'settings' };

const sorted = (games: Game[]) =>
  [...games].sort((a, b) => compareTitles(a.title, b.title) || a.platform.localeCompare(b.platform));

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

function App() {
  const [games, setGames] = useState<Game[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [settings, setSettings] = useState(getSettings);
  const [tab, setTab] = useState<'games' | 'overview'>('games');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [toast, setToast] = useState('');
  const [describing, setDescribing] = useState<{ done: number; total: number } | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [defaults, setDefaults] = useState<FormDefaults>({ title: '', platform: '', status: 'unplayed' });

  useEffect(() => {
    getAllGames()
      .then((list) => setGames(sorted(list)))
      .catch((e) => setLoadError(errorText(e)));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // The phone's back button closes the open sheet instead of leaving the app.
  useEffect(() => {
    const onBack = () => setSheet(null);
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, []);

  // Asks the history itself, not `sheet`: a save can finish after the back button closed its form.
  const open = useCallback((next: OpenSheet) => {
    if (!history.state?.sheet) history.pushState({ sheet: true }, '');
    setSheet(next);
  }, []);
  const close = () => history.back();
  const openDetail = useCallback((id: string) => open({ kind: 'detail', id }), [open]);

  const changeSettings = (changes: Partial<Settings>) => setSettings(saveSettings(changes));

  const store = async (game: Game, cover?: Blob) => {
    const previous = games?.find((g) => g.id === game.id);
    await saveGame(game, cover, previous?.coverId);
    setGames((all) => sorted([...(all ?? []).filter((g) => g.id !== game.id), game]));
    changeSettings({ changedAt: Date.now() });
    // Ask the browser not to clear the library when the phone runs low on space.
    void navigator.storage?.persist?.();
  };

  const update = (game: Game) =>
    store({ ...game, updatedAt: Date.now() }).catch((e) => setToast(`Not saved: ${errorText(e)}`));

  const remove = async (game: Game) => {
    if (!window.confirm(`Delete “${game.title}” (${getPlatform(game.platform).label})?`)) return;
    try {
      await deleteGame(game);
      setGames((all) => (all ?? []).filter((g) => g.id !== game.id));
      changeSettings({ changedAt: Date.now() });
      close();
      setToast(`${game.title} deleted`);
    } catch (e) {
      setToast(`Not deleted: ${errorText(e)}`);
    }
  };

  /** With `onlyIf`, a game that was renamed or described meanwhile is left alone. */
  const describe = async (id: string, description: string, onlyIf?: string) => {
    const saved = await patchGame(id, (g) =>
      onlyIf !== undefined && (g.description || g.title !== onlyIf)
        ? null
        : { ...g, description, updatedAt: Date.now() },
    );
    if (!saved) return false;
    setGames((all) => (all ?? []).map((g) => (g.id === id ? saved : g)));
    changeSettings({ changedAt: Date.now() });
    return true;
  };

  const describeGames = async () => {
    const missing = (games ?? []).filter((g) => !g.description);
    let found = 0;
    let stopped = '';
    for (const [done, { id, title, platform }] of missing.entries()) {
      setDescribing({ done, total: missing.length });
      try {
        const match = await findBestMatch(title, platform);
        const description = match ? await getDescription(match.page) : '';
        if (!description) {
          const reason = match ? 'Its Wikipedia page has no introduction' : 'No game with exactly this name';
          setReasons((all) => ({ ...all, [id]: reason }));
          continue;
        }
        if (await describe(id, description, title)) found++;
      } catch {
        stopped = 'Stopped, check your connection. ';
        break;
      }
    }
    setDescribing(null);
    const notFound = missing.length - found;
    setToast(`${stopped}${found} added${notFound > 0 ? `, ${notFound} still without. See Settings, Descriptions` : ''}`);
  };

  const restore = async (backup: Backup) => {
    await replaceLibrary(backup.games, backup.covers);
    setGames(sorted(backup.games));
    setFilters(NO_FILTERS);
    const now = Date.now();
    changeSettings({ changedAt: now, backedUpAt: now });
  };

  const addGame = (title = '') => {
    setDefaults((d) => ({ ...d, title, platform: filters.platform || d.platform }));
    open({ kind: 'add', key: Date.now() });
  };

  const list = useMemo(() => games ?? [], [games]);
  const visible = useMemo(() => list.filter((g) => passes(g, filters)), [list, filters]);

  // With a filter on, a search could wrongly say "you don't have it". Show what the filter hides.
  const query = filters.query.trim();
  const hiddenMatches = useMemo(
    () => (query ? list.filter((g) => matchesQuery(g.title, query) && !passes(g, filters)) : []),
    [list, query, filters],
  );

  // Each menu counts what choosing the option would show, given the other filters.
  const options = useMemo(() => {
    const count = (changes: Partial<Filters>) => list.filter((g) => passes(g, { ...filters, ...changes })).length;
    const build = (name: 'platform' | 'genre' | 'status', all: Array<{ id: string; label: string }>) =>
      all
        .map(({ id, label }) => ({ id, label, count: count({ [name]: id }) }))
        .filter((o) => o.count > 0 || filters[name] === o.id);
    return {
      platform: build('platform', PLATFORMS),
      genre: build('genre', GENRES.map((g) => ({ id: g, label: g }))),
      status: build('status', [...STATUSES, { id: 'lent', label: 'Lent out' }]),
    };
  }, [list, filters]);

  const undescribed = useMemo(() => list.filter((g) => !g.description), [list]);
  const borrowers = useMemo(() => [...new Set(list.flatMap((g) => g.loan?.to ?? []))].sort(), [list]);
  const active = sheet && 'id' in sheet ? list.find((g) => g.id === sheet.id) : undefined;
  const filtering = !!(filters.platform || filters.genre || filters.status);
  const backupDue = list.length > 0 && settings.changedAt > settings.backedUpAt;

  const menu = (name: 'platform' | 'genre' | 'status', all: string) => (
    <select
      className={filters[name] ? 'filter on' : 'filter'}
      value={filters[name]}
      onChange={(e) => setFilters({ ...filters, [name]: e.target.value })}
      aria-label={all}
    >
      <option value="">{all}</option>
      {options[name].map((o) => (
        <option key={o.id} value={o.id}>
          {o.label} ({o.count})
        </option>
      ))}
    </select>
  );

  return (
    <div className="app">
      <header className="top">
        <div className="top-row">
          <h1>GameShelf</h1>
          <button
            type="button"
            className="icon-button"
            onClick={() => open({ kind: 'settings' })}
            aria-label={backupDue ? 'Settings, backup due' : 'Settings'}
          >
            <Icon name="settings" />
            {backupDue && <span className="dot" />}
          </button>
        </div>
        {tab === 'games' && list.length > 0 && (
          <>
            <div className="search">
              <Icon name="search" size={20} />
              <input
                type="search"
                value={filters.query}
                onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                placeholder="Do I have…"
                aria-label="Search your games"
                autoComplete="off"
                enterKeyHint="search"
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
              {filters.query && (
                <button type="button" onClick={() => setFilters({ ...filters, query: '' })} aria-label="Clear search">
                  <Icon name="close" size={18} />
                </button>
              )}
            </div>
            <div className="filters">
              {menu('platform', 'Platform')}
              {menu('genre', 'Genre')}
              {menu('status', 'Status')}
            </div>
          </>
        )}
      </header>

      {loadError ? (
        <main className="empty">
          <h2>Your games could not be opened</h2>
          <p>{loadError}</p>
        </main>
      ) : !games ? (
        <main />
      ) : tab === 'overview' ? (
        <Overview
          games={games}
          onOpen={openDetail}
          onFilter={(f) => {
            setFilters({ ...NO_FILTERS, ...f });
            setTab('games');
            window.scrollTo(0, 0);
          }}
        />
      ) : games.length === 0 ? (
        <main className="empty">
          <h2>The shelf is empty</h2>
          <p>Photograph a row of games to add them together, or type them one by one.</p>
          <button type="button" className="button primary" onClick={() => open({ kind: 'scan' })}>
            <Icon name="camera" size={18} /> Scan a shelf
          </button>
          <button type="button" className="button" onClick={() => addGame()}>
            Add by name
          </button>
        </main>
      ) : (
        <main>
          {(query || filtering) && visible.length > 0 && (
            <div className="result-line" role="status">
              <span>
                {visible.length} {visible.length === 1 ? 'game' : 'games'}
              </span>
              {filtering && (
                <button type="button" onClick={() => setFilters({ ...NO_FILTERS, query: filters.query })}>
                  Clear filters
                </button>
              )}
            </div>
          )}

          {visible.length > 0 && (
            <div className="grid">
              {visible.map((g) => (
                <GameCard key={g.id} game={g} onOpen={openDetail} />
              ))}
            </div>
          )}

          {hiddenMatches.length > 0 && (
            <>
              <h2 className="grid-heading">
                {visible.length > 0 ? 'Also yours, outside these filters' : 'You have it, but not with these filters'}
              </h2>
              <div className="grid">
                {hiddenMatches.map((g) => (
                  <GameCard key={g.id} game={g} onOpen={openDetail} />
                ))}
              </div>
            </>
          )}

          {visible.length === 0 && hiddenMatches.length === 0 && (
            <div className="empty" role="status">
              {query ? (
                <>
                  <h2>You don’t have “{query}”</h2>
                  <button type="button" className="button" onClick={() => addGame(query)}>
                    <Icon name="plus" size={18} /> Add it
                  </button>
                </>
              ) : (
                <>
                  <h2>No games with these filters</h2>
                  <button type="button" className="button" onClick={() => setFilters(NO_FILTERS)}>
                    Clear filters
                  </button>
                </>
              )}
            </div>
          )}
        </main>
      )}

      <nav className="tabs" aria-label="Main">
        <button type="button" aria-current={tab === 'games' ? 'page' : undefined} onClick={() => setTab('games')}>
          <Icon name="shelf" /> Games
        </button>
        <button type="button" className="add" onClick={() => addGame()} aria-label="Add a game">
          <Icon name="plus" size={26} />
        </button>
        <button type="button" aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => setTab('overview')}>
          <Icon name="chart" /> Overview
        </button>
      </nav>

      {sheet?.kind === 'detail' && active && (
        <GameDetail
          key={active.id}
          game={active}
          borrowers={borrowers}
          onUpdate={update}
          onEdit={() => open({ kind: 'edit', id: active.id })}
          onDelete={() => remove(active)}
          onClose={close}
        />
      )}

      {(sheet?.kind === 'add' || (sheet?.kind === 'edit' && active)) && (
        <GameForm
          key={sheet.kind === 'add' ? sheet.key : sheet.id}
          game={active}
          defaults={defaults}
          games={list}
          onScan={() => open({ kind: 'scan' })}
          onClose={close}
          onSave={async (game, cover, another) => {
            await store(game, cover);
            if (sheet.kind === 'edit') {
              open({ kind: 'detail', id: game.id });
              return;
            }
            setDefaults({ title: '', platform: game.platform, status: game.status });
            setToast(`${game.title} added`);
            if (another) open({ kind: 'add', key: Date.now() });
            else close();
          }}
        />
      )}

      {sheet?.kind === 'scan' && (
        <ScanSheet
          games={list}
          geminiKey={settings.geminiKey}
          geminiModel={settings.geminiModel}
          onAdd={store}
          onOpenSettings={() => open({ kind: 'settings' })}
          onClose={close}
          onDone={(message) => {
            setToast(message);
            close();
          }}
        />
      )}

      {sheet?.kind === 'missing' && (
        <MissingSheet
          games={undescribed}
          reasons={reasons}
          describing={describing}
          onFindAll={describeGames}
          onChoose={(id) => open({ kind: 'describe', id })}
          onClose={close}
        />
      )}

      {sheet?.kind === 'describe' && active && (
        <DescribeSheet
          key={active.id}
          game={active}
          onSave={async (description) => {
            await describe(active.id, description);
            open({ kind: 'missing' });
          }}
          onClose={() => open({ kind: 'missing' })}
        />
      )}

      {sheet?.kind === 'settings' && (
        <SettingsPanel
          settings={settings}
          gameCount={list.length}
          withoutDescription={undescribed.length}
          onShowMissing={() => open({ kind: 'missing' })}
          onChange={changeSettings}
          onRestore={restore}
          onClose={close}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
