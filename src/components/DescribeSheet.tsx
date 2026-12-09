import { useEffect, useRef, useState } from 'react';
import { getPlatform } from '../catalog.ts';
import { getDescription, searchGames, type Candidate } from '../lookup.ts';
import type { Game } from '../types.ts';
import { Candidates } from './Candidates.tsx';
import { Sheet } from './Sheet.tsx';

interface DescribeSheetProps {
  game: Game;
  onSave: (description: string) => Promise<void>;
  onClose: () => void;
}

/** For a game that could not be matched automatically: pick the right page, or write the text. */
export const DescribeSheet = ({ game, onSave, onClose }: DescribeSheetProps) => {
  const [name, setName] = useState(game.title);
  const [search, setSearch] = useState<{ name: string; results: Candidate[] | null } | null>(null);
  const [chosen, setChosen] = useState('');
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = useRef(0);
  const query = name.trim();

  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchGames(query, controller.signal)
        .then((results) => setSearch({ name: query, results }))
        .catch(() => !controller.signal.aborted && setSearch({ name: query, results: null }));
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const choose = async (candidate: Candidate) => {
    const current = ++pick.current;
    setChosen(candidate.page);
    setMessage('');
    try {
      const found = await getDescription(candidate.page);
      if (current !== pick.current) return;
      setText(found);
      if (!found) setMessage('That page has no introduction. Choose another one or write your own.');
    } catch {
      if (current === pick.current) setMessage('The text could not be loaded. Check your connection and try again.');
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      await onSave(text.trim());
    } catch (e) {
      setMessage(`Not saved: ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  };

  const results = search?.name === query ? search.results : undefined;

  return (
    <Sheet
      title={game.title}
      onClose={onClose}
      closeOnBackdrop={false}
      footer={
        <>
          {message && (
            <p className="form-message" role="status">
              {message}
            </p>
          )}
          <button type="button" className="button primary wide" onClick={save} disabled={busy || !text.trim()}>
            Save description
          </button>
        </>
      }
    >
      <p className="hint">{getPlatform(game.platform).label}. Only the description changes, not the name or the cover.</p>
      <section className="block">
        <label htmlFor="lookup">Which game is it?</label>
        <input
          id="lookup"
          className="input"
          type="search"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="off"
        />
        {query.length >= 2 && results === undefined && <p className="hint">Searching…</p>}
        {results === null && <p className="hint">The search did not work. Check your connection.</p>}
        {results?.length === 0 && <p className="hint">Nothing similar. Try a shorter name, or write your own text below.</p>}
        {results && results.length > 0 && <Candidates results={results} chosen={chosen} onChoose={choose} />}
      </section>
      <section className="block">
        <label htmlFor="text">Description</label>
        <textarea id="text" className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} />
      </section>
    </Sheet>
  );
};
