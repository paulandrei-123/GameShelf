import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { GENRES, getPlatform, PLATFORMS, STATUSES, type Status } from '../catalog.ts';
import { prepareCover } from '../images.ts';
import {
  coverSources,
  downloadCover,
  findBestMatch,
  getDescription,
  getFacts,
  preferredTitle,
  searchGames,
  type Candidate,
} from '../lookup.ts';
import { similarTitles, titleKey } from '../text.ts';
import type { Game } from '../types.ts';
import { useCover } from '../useCover.ts';
import { Cover } from './Cover.tsx';
import { Icon } from './Icon.tsx';
import { Sheet } from './Sheet.tsx';

export interface FormDefaults {
  title: string;
  platform: string;
  status: Status;
}

interface GameFormProps {
  game?: Game;
  defaults: FormDefaults;
  games: Game[];
  onSave: (game: Game, newCover: Blob | undefined, addAnother: boolean) => Promise<void>;
  onScan: () => void;
  onClose: () => void;
}

type Search =
  | { state: 'idle' }
  | { state: 'done'; title: string; results: Candidate[] }
  | { state: 'failed'; title: string };

const NO_BOX_ART = 'No box art found for this one. Use “Find on the web”, then “Paste image”.';

export const GameForm = ({ game, defaults, games, onSave, onScan, onClose }: GameFormProps) => {
  const [title, setTitle] = useState(game?.title ?? defaults.title);
  const [platform, setPlatform] = useState(game?.platform ?? defaults.platform);
  const [platformChosen, setPlatformChosen] = useState(!!game);
  const [genres, setGenres] = useState<string[]>(game?.genres ?? []);
  const [status, setStatus] = useState<Status>(game?.status ?? defaults.status);
  const [description, setDescription] = useState(game?.description ?? '');
  const descriptionTyped = useRef(false);

  const savedCover = useCover(game?.coverId ?? null);
  const [cover, setCover] = useState<{ blob: Blob; url: string } | 'removed' | null>(null);
  const coverUrl = cover === 'removed' ? null : (cover?.url ?? savedCover);

  // The title last searched for or picked: typing something else starts a new search.
  const [settledTitle, setSettledTitle] = useState(game?.title ?? '');
  const [search, setSearch] = useState<Search>({ state: 'idle' });
  const [busy, setBusy] = useState<'cover' | 'description' | 'save' | null>(null);
  const [message, setMessage] = useState('');
  const pick = useRef(0);

  const query = title.trim();
  const searching = query.length >= 3 && query !== settledTitle;

  useEffect(() => {
    if (query.length < 3 || query === settledTitle) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const results = await searchGames(query, controller.signal);
        setSearch({ state: 'done', title: query, results });
        setSettledTitle(query);
      } catch {
        if (controller.signal.aborted) return;
        setSearch({ state: 'failed', title: query });
        setSettledTitle(query);
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, settledTitle]);

  const others = query.length >= 3 ? games.filter((g) => g.id !== game?.id && similarTitles(g.title, query)) : [];
  const sameTitle = others.filter((g) => titleKey(g.title) === titleKey(query));
  const duplicate = sameTitle.find((g) => g.platform === platform);
  const owned = sameTitle.length > 0 ? sameTitle : others.slice(0, 3);

  const showCover = (blob: Blob) => setCover({ blob, url: URL.createObjectURL(blob) });

  const choose = async (candidate: Candidate) => {
    const current = ++pick.current;
    const name = preferredTitle(query, candidate.title);
    setTitle(name);
    setSettledTitle(name);
    setMessage('');
    setBusy('cover');
    const [facts, text] = await Promise.all([
      candidate.wikidataId ? getFacts(candidate.wikidataId).catch(() => null) : null,
      getDescription(candidate.page).catch(() => ''),
    ]);
    if (current !== pick.current) return; // another one was picked meanwhile
    if (!descriptionTyped.current) setDescription(text);
    let target = platform;
    if (facts) {
      if (facts.genres.length > 0) setGenres(facts.genres);
      if (!platformChosen && facts.platforms.length === 1) {
        target = facts.platforms[0];
        setPlatform(target);
      }
    }
    await loadCover(coverSources(candidate.image, facts?.steamId ?? null, target), current);
  };

  const loadCover = async (sources: string[], current: number) => {
    let problem = NO_BOX_ART;
    const blob = await downloadCover(sources).catch(() => {
      problem = 'The cover could not be downloaded. Check your connection and try again.';
      return null;
    });
    if (current !== pick.current) return;
    if (blob) showCover(blob);
    else {
      setCover(null); // not the cover of a game picked before this one
      setMessage(problem);
    }
    setBusy(null);
  };

  const findAutomatically = async () => {
    const current = ++pick.current;
    setMessage('');
    setBusy('cover');
    try {
      const match = await findBestMatch(query, platform);
      if (current === pick.current) await loadCover(match?.covers ?? [], current);
    } catch {
      if (current !== pick.current) return;
      setMessage('Covers could not be searched. Check your connection and try again.');
      setBusy(null);
    }
  };

  const findDescription = async () => {
    const current = ++pick.current;
    setMessage('');
    setBusy('description');
    let problem = 'No description found for this one.';
    const text = await findBestMatch(query, platform)
      .then((match) => (match ? getDescription(match.page) : ''))
      .catch(() => {
        problem = 'Descriptions could not be searched. Check your connection and try again.';
        return '';
      });
    if (current !== pick.current) return;
    if (text) setDescription((typed) => typed || text);
    else setMessage(problem);
    setBusy(null);
  };

  const applyImage = async (image: Blob) => {
    pick.current++;
    setBusy(null);
    try {
      showCover(await prepareCover(image));
      setMessage('');
    } catch {
      setMessage('That image could not be read.');
    }
  };

  const fromPhone = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void applyImage(file);
  };

  const paste = async () => {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'));
        if (type) return await applyImage(await item.getType(type));
      }
      setMessage('There is no image on the clipboard. In the browser, hold a picture and choose “Copy image”.');
    } catch {
      setMessage('The clipboard could not be read. Save the picture and use “From phone”.');
    }
  };

  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (!query || !platform) {
      setMessage(query ? 'Choose a platform.' : 'Enter the name of the game.');
      return;
    }
    if (
      duplicate &&
      !window.confirm(`You already have “${duplicate.title}” on ${getPlatform(platform).label}. Save a second copy?`)
    )
      return;
    setBusy('save');
    const now = Date.now();
    const newCover = cover && cover !== 'removed' ? cover.blob : undefined;
    try {
      await onSave(
        {
          id: game?.id ?? crypto.randomUUID(),
          title: query,
          platform,
          genres: GENRES.filter((g) => genres.includes(g)),
          description: description.trim(),
          status,
          loan: game?.loan ?? null,
          coverId: newCover ? crypto.randomUUID() : cover === 'removed' ? null : (game?.coverId ?? null),
          createdAt: game?.createdAt ?? now,
          updatedAt: now,
        },
        newCover,
        submitter?.value === 'another',
      );
    } catch (err) {
      setMessage(`Not saved: ${err instanceof Error ? err.message : String(err)}`);
      setBusy(null);
    }
  };

  const imageSearch = `https://www.google.com/search?udm=2&q=${encodeURIComponent(
    `${query} ${platform ? getPlatform(platform).label : ''} front cover`,
  )}`;

  return (
    <Sheet
      title={game ? 'Edit game' : 'Add a game'}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
          <div className="button-row">
            {!game && (
              <button type="submit" form="game-form" value="another" className="button" disabled={busy !== null}>
                Save, add another
              </button>
            )}
            <button type="submit" form="game-form" value="done" className="button primary" disabled={busy !== null}>
              Save
            </button>
          </div>
        </>
      }
    >
      <form id="game-form" onSubmit={save}>
        {!game && (
          <button type="button" className="button wide" onClick={onScan}>
            <Icon name="camera" size={18} /> Scan a shelf or a cover
          </button>
        )}

        <section className="block">
          <label htmlFor="title">Name</label>
          <input
            id="title"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoComplete="off"
            enterKeyHint="search"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
          />

          {owned.length > 0 && (
            <div className={sameTitle.length > 0 ? 'owned strong' : 'owned'} role="status">
              <strong>{sameTitle.length > 0 ? 'You already have this' : 'Similar games you have'}</strong>
              {owned.map((g) => (
                <span key={g.id}>
                  {g.title} · {getPlatform(g.platform).label}
                </span>
              ))}
            </div>
          )}

          {searching && <p className="hint">Looking for covers…</p>}
          {!searching && search.state === 'failed' && (
            <p className="hint">Covers could not be loaded. You can save now and add one later.</p>
          )}
          {!searching && search.state === 'done' && search.results.length === 0 && (
            <p className="hint">No game found with this name. You can still save it.</p>
          )}
          {!searching && search.state === 'done' && search.results.length > 0 && (
            <div className="candidates" aria-label="Matching games">
              {search.results.map((c) => (
                <button key={`${c.wikidataId}-${c.title}`} type="button" onClick={() => choose(c)}>
                  {c.image ? <img src={c.image.url} alt="" /> : <span className="no-image">No cover</span>}
                  <span>{c.title}</span>
                  <small>{c.description}</small>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="block">
          <h3>Platform</h3>
          <div className="chips" role="group" aria-label="Platform">
            {PLATFORMS.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={platform === p.id}
                onClick={() => {
                  setPlatform(p.id);
                  setPlatformChosen(true);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h3>Status</h3>
          <div className="segmented" role="group" aria-label="Status">
            {STATUSES.map((s) => (
              <button key={s.id} type="button" aria-pressed={status === s.id} onClick={() => setStatus(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <h3>Genre</h3>
          <div className="chips" role="group" aria-label="Genre">
            {GENRES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={genres.includes(g)}
                onClick={() => setGenres(genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g])}
              >
                {g}
              </button>
            ))}
          </div>
        </section>

        <section className="block">
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            className="input"
            rows={5}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              descriptionTyped.current = e.target.value !== '';
            }}
          />
          {!description && (
            <button
              type="button"
              className="button"
              onClick={findDescription}
              disabled={query.length < 2 || !platform || busy !== null}
            >
              {busy === 'description' ? 'Searching…' : 'Find a description'}
            </button>
          )}
        </section>

        <section className="block">
          <h3>Cover</h3>
          <div className="cover-editor">
            <div className={busy === 'cover' ? 'detail-cover loading' : 'detail-cover'}>
              <Cover url={coverUrl} title={query || 'No cover'} platform={platform || '—'} />
            </div>
            <div className="cover-actions">
              <button
                type="button"
                className="button"
                onClick={findAutomatically}
                disabled={query.length < 2 || !platform || busy !== null}
              >
                Find automatically
              </button>
              <a className="button" href={imageSearch} target="_blank" rel="noreferrer">
                Find on the web
              </a>
              <button type="button" className="button" onClick={paste}>
                Paste image
              </button>
              <label className="button">
                From phone
                <input type="file" accept="image/*" onChange={fromPhone} hidden />
              </label>
              {coverUrl && (
                <button type="button" className="button quiet" onClick={() => setCover('removed')}>
                  Remove
                </button>
              )}
            </div>
          </div>
        </section>
      </form>
    </Sheet>
  );
};
